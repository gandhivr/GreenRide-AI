/**
 * M6 live commute: the driver's online session (plan §3 M6 6a, 6e, 6g; sign-off R6, R7).
 *
 * Going online uses the saved commute: home area (stored snapped, ~500 m) ↔ the routine's campus
 * gate, re-checked against M5 affiliation (assertEndpointsPermitted, via 'go_online'). The session
 * either reuses one compatible ride the driver already has, or creates an instant ride for this trip.
 * Ending a session only ever cancels a ride the session itself created that nobody booked.
 */
import mongoose, { ClientSession } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { LIVE_COMMUTE as L, liveCommuteEnabled } from '../config/liveCommute.js';
import { findGate, distanceM } from '../config/campus.js';
import { CommuteSession, type ICommuteSession, type LiveDirection, type SessionEndReason } from '../models/commuteSession.model.js';
import { Ride, RideStatus, RideType, RideVisibility, type IRide } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { RecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { User } from '../models/user.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { canOfferRides } from './accessPolicy.service.js';
import { AffiliationService, checkGates } from './affiliation.service.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { liveNow, liveNowMs } from './liveClock.js';
import { runTransaction, type AfterCommit } from './transaction.js';
import { sessionReadiness, freeSeats, snapToGrid, LIVE_RIDE_STATUSES } from './liveEligibility.js';
import { haversineM, projectOntoRoute, type LngLat } from './routeGeometry.js';
import { LiveDispatchService, emitToUser, offerView, requireLiveEnabled } from './liveDispatch.service.js';

const HOME_AREA_LABEL = 'Home area (approx.)';
const oid = (v: unknown) => new mongoose.Types.ObjectId(String(v));
const istDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** The driver's card: no passenger or other-driver ids; only the session id and its own ride id. */
export function sessionView(s: ICommuteSession | any, ride: IRide | any | null, nowMs = liveNowMs()) {
  const ready = sessionReadiness(s, ride, nowMs);
  const gpsAgeMs = s.lastGps ? nowMs - new Date(s.lastGps.capturedAt).getTime() : null;
  const gpsState =
    s.phase === 'waiting_at_origin' ? 'not_needed' : gpsAgeMs === null ? 'missing' : gpsAgeMs > L.staleSec * 1000 ? 'stale' : 'fresh';
  return {
    id: String(s._id),
    status: s.status,
    phase: s.phase,
    direction: s.direction,
    origin: { kind: s.origin.kind, label: s.origin.label, gateId: s.origin.kind === 'gate' ? s.origin.refId : undefined },
    destination: { kind: s.destination.kind, label: s.destination.label, gateId: s.destination.kind === 'gate' ? s.destination.refId : undefined },
    seatsOffered: s.seatsOffered,
    seatsFree: ride ? freeSeats(s, ride) : 0,
    departAt: s.departAt,
    startedAt: s.startedAt,
    expiresAt: s.expiresAt,
    eligible: s.status === 'online' && ready.eligible,
    ineligibleReason: s.status === 'online' && !ready.eligible ? ready.reason : null,
    gpsState,
    endReason: s.endReason ?? null,
    endedAt: s.endedAt ?? null,
    rideId: s.rideId ? String(s.rideId) : null,
    rideOrigin: s.rideOrigin,
    heartbeatSec: L.heartbeatSec,
    serverNow: new Date(nowMs).toISOString(),
  };
}

interface Prepared {
  template: any;
  vehicle: any;
  profile: any;
  home: LngLat;
  gate: { id: string; name: string; lat: number; lng: number; campusId: string };
}

export class CommuteSessionService {
  /** Everything go-online needs from the saved commute, or the first blocker as an error. */
  private static async prepare(driverId: string, vehicleId?: string): Promise<Prepared> {
    const user = await User.findById(driverId);
    const profile = await DriverProfile.findOne({ userId: driverId });
    if (!user || !profile || !canOfferRides(user, profile.verificationStatus) || profile.revokedAt) {
      throw new ApiError(403, 'Verified driver status is required to go online');
    }
    const template = await RecurringTemplate.findOne({ driverId, status: TemplateStatus.ACTIVE }).sort({ updatedAt: -1 });
    if (!template) {
      throw ApiError.withCode(409, 'Save your regular commute (home area and campus gate) before going online.', 'COMMUTE_PROFILE_REQUIRED');
    }
    const home = template.source?.location?.coordinates as LngLat | undefined;
    const gateId = template.destination?.gateId;
    const hit = gateId ? findGate(gateId) : undefined;
    if (!home || !hit) {
      throw ApiError.withCode(409, 'Save your regular commute again with a campus gate.', 'COMMUTE_PROFILE_REQUIRED');
    }
    const [dlng, dlat] = L.legacyDefaultHome;
    if (distanceM({ lat: home[1], lng: home[0] }, { lat: dlat, lng: dlng }) <= 50) {
      throw ApiError.withCode(
        409,
        'Your saved commute still has the old default home. Choose your home area (or a meeting point) and save it again.',
        'HOME_AREA_REQUIRED',
      );
    }
    const vehicle = await Vehicle.findOne({
      _id: vehicleId && mongoose.isValidObjectId(vehicleId) ? vehicleId : template.vehicleId,
      userId: driverId,
      verificationStatus: 'approved',
      rcVerificationStatus: 'approved',
    });
    if (!vehicle) throw ApiError.withCode(409, 'Your vehicle needs approval before you can go online.', 'VEHICLE_NOT_APPROVED');
    return {
      template,
      vehicle,
      profile,
      home,
      gate: { id: hit.gate.id, name: hit.gate.name, lat: hit.gate.lat, lng: hit.gate.lng, campusId: hit.campus.id },
    };
  }

  /** POST /commute/live/online. */
  static async goOnline(driverId: string, input: any) {
    requireLiveEnabled();
    const direction = input?.direction as LiveDirection;
    if (direction !== 'to_campus' && direction !== 'from_campus') {
      throw ApiError.withCode(400, 'Choose a direction: to campus or from campus.', 'DIRECTION_REQUIRED');
    }
    const departInMin = input?.departInMin === undefined || input?.departInMin === null ? 0 : Number(input.departInMin);
    if (!Number.isFinite(departInMin) || departInMin < 0 || departInMin > L.departAtMaxMin) {
      throw ApiError.withCode(400, `Leave now or within ${L.departAtMaxMin} minutes.`, 'DEPART_AT_OUT_OF_RANGE');
    }
    const prep = await this.prepare(driverId, input?.vehicleId);
    const seats = input?.seats === undefined || input?.seats === null ? prep.template.availableSeats : Number(input.seats);
    if (!Number.isInteger(seats) || seats < 1) throw ApiError.withCode(400, 'Offer at least one seat.', 'SEATS_INVALID');
    if (seats > prep.vehicle.seatCapacity) {
      throw ApiError.withCode(400, `Your vehicle has ${prep.vehicle.seatCapacity} passenger seats.`, 'SEATS_EXCEED_CAPACITY');
    }
    // M5: the gate is re-checked now, not only when the routine was saved.
    await AffiliationService.assertEndpointsPermitted({
      userId: driverId,
      endpoints: [{ coordinates: prep.home }, { coordinates: [prep.gate.lng, prep.gate.lat], gateId: prep.gate.id }],
      via: 'go_online',
    });

    const homeArea = snapToGrid(prep.home, L.homeSnapM);
    const gatePoint: LngLat = [prep.gate.lng, prep.gate.lat];
    const homeEnd = { kind: 'home_area' as const, label: HOME_AREA_LABEL, location: { type: 'Point' as const, coordinates: homeArea } };
    const gateEnd = { kind: 'gate' as const, refId: prep.gate.id, label: prep.gate.name, location: { type: 'Point' as const, coordinates: gatePoint } };
    const origin = direction === 'to_campus' ? homeEnd : gateEnd;
    const destination = direction === 'to_campus' ? gateEnd : homeEnd;
    const stops = [...(prep.template.intermediateStops ?? [])].sort((a: any, b: any) => a.stopOrder - b.stopOrder);
    const orderedStops = direction === 'to_campus' ? stops : stops.reverse();
    const route: LngLat[] = [origin.location.coordinates, ...orderedStops.map((x: any) => x.location.coordinates as LngLat), destination.location.coordinates];

    let result: { sessionId: string; rideId: string; rideOrigin: string };
    // 6e row 2: booked passengers of a reused ride, told once the transaction has committed.
    let toNotify: { ride: IRide; passengerIds: string[] } | null = null;
    try {
      result = await runTransaction(async (s, after) => {
        toNotify = null; // a retried attempt starts clean
        const now = liveNow();
        const departAt = new Date(now.getTime() + departInMin * 60_000);
        if (await CommuteSession.exists({ driverId, status: 'online' }).session(s)) {
          throw ApiError.withCode(409, 'You are already online.', 'ALREADY_ONLINE');
        }
        const reuse = await this.chooseRide(s, driverId, prep, { direction, route, departAt, now, seats, input });
        let ride: IRide;
        let rideOrigin: 'created' | 'reused' | 'reused_moved';
        let rideDepartureBefore: Date | undefined;
        if (reuse) {
          ({ ride, rideOrigin, rideDepartureBefore } = reuse);
          if (rideOrigin === 'reused' && !['driver_en_route', 'driver_arrived', 'ongoing'].includes(ride.rideStatus)) {
            // 6e row 2: passengers already booked on this ride are told their driver is now on the way.
            const booked = await Booking.find({ rideId: ride._id, bookingStatus: BookingStatus.CONFIRMED }).select('passengerId').session(s);
            toNotify = { ride, passengerIds: booked.map((b) => String(b.passengerId)) };
          }
        } else {
          ride = await this.createRide(s, driverId, prep, { direction, origin, destination, stops: orderedStops, departAt, seats });
          rideOrigin = 'created';
        }
        const remaining = ride.availableSeats - ride.bookedSeats;
        const [session] = await CommuteSession.create(
          [
            {
              driverId,
              driverProfileId: prep.profile._id,
              vehicleId: prep.vehicle._id,
              templateId: prep.template._id,
              direction,
              campusId: prep.gate.campusId,
              gateId: prep.gate.id,
              origin,
              destination,
              route,
              departAt: rideOrigin === 'reused' ? ride.departureTime : departAt,
              startedAt: now,
              expiresAt: new Date(now.getTime() + L.sessionMin * 60_000),
              seatsOffered: Math.min(seats, Math.max(1, remaining)),
              seatsBooked: 0,
              rideId: ride._id,
              rideOrigin,
              rideDepartureBefore,
              status: 'online',
              phase: direction === 'from_campus' ? 'waiting_at_origin' : 'moving',
              lastHeartbeatAt: now,
              progressM: 0,
              dispatchPoint: direction === 'from_campus' ? origin.location : undefined,
              radarMarkerId: randomUUID(),
            },
          ],
          { session: s },
        );
        after.push(() => emitToUser(driverId, 'commute_session_updated', sessionView(session, ride)));
        return { sessionId: String(session._id), rideId: String(ride._id), rideOrigin };
      });
    } catch (e: any) {
      if (e?.code === 11000 && /unique_online_session_per_driver/.test(String(e?.message))) {
        throw ApiError.withCode(409, 'You are already online.', 'ALREADY_ONLINE');
      }
      throw e;
    }
    const notify = toNotify as { ride: IRide; passengerIds: string[] } | null;
    if (notify) await this.tellBookedPassengers(notify.ride, notify.passengerIds);
    const session = await CommuteSession.findById(result.sessionId);
    const ride = await Ride.findById(result.rideId);
    return {
      session: sessionView(session!, ride),
      ride: { id: result.rideId, departureTime: ride!.departureTime, remainingSeats: ride!.availableSeats - ride!.bookedSeats },
      rideOrigin: result.rideOrigin,
    };
  }

  /** After commit: an in-app notice to each passenger booked on a reused ride. Never throws. */
  private static async tellBookedPassengers(ride: IRide, passengerIds: string[]): Promise<void> {
    if (!passengerIds.length) return;
    try {
      const { NotificationService } = await import('./notification.service.js');
      const { NotificationCategory } = await import('../models/notification.model.js');
      const at = ride.departureTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      for (const userId of passengerIds) {
        await NotificationService.publishNotification({
          userId,
          title: 'Your driver is on the way',
          message: `Your driver went online for your ${at} ride. Your booking and pickup are unchanged.`,
          category: NotificationCategory.RIDE,
          actionUrl: `/student/track/${String(ride._id)}`,
          dedupKey: `live-reuse:${String(ride._id)}:${userId}:${ride.departureTime.toISOString()}`,
        });
      }
    } catch (err: any) {
      logger.warn(`[CommuteSession] could not tell booked passengers of ride ${String(ride._id)}: ${err?.message || err}`);
    }
  }

  /**
   * 6e (core): reuse one compatible ride the driver already has in [now − 120, now + 180] min.
   * Compatible = same direction (both endpoints ≤ 500 m), public, not women-only, same vehicle.
   * A booked ride is never moved; an unbooked one is moved to now / departAt.
   */
  private static async chooseRide(
    s: ClientSession,
    driverId: string,
    prep: Prepared,
    ctx: { direction: LiveDirection; route: LngLat[]; departAt: Date; now: Date; seats: number; input: any },
  ): Promise<{ ride: IRide; rideOrigin: 'reused' | 'reused_moved'; rideDepartureBefore?: Date } | null> {
    const rides = await Ride.find({
      driverId,
      isDeleted: false,
      rideStatus: { $in: LIVE_RIDE_STATUSES },
      departureTime: {
        $gte: new Date(ctx.now.getTime() - L.reuseWindowBeforeMin * 60_000),
        $lte: new Date(ctx.now.getTime() + L.reuseWindowAfterMin * 60_000),
      },
    }).session(s);
    if (!rides.length) return null;
    // The session's endpoints, compared with the routine's exact home (rides from the generator use it).
    const exactRoute: LngLat[] =
      ctx.direction === 'to_campus' ? [prep.home, [prep.gate.lng, prep.gate.lat]] : [[prep.gate.lng, prep.gate.lat], prep.home];
    const near = (a: number[] | undefined, b: LngLat) => Boolean(a) && haversineM(a as LngLat, b) <= L.reuseEndpointM;
    const rows = await Promise.all(
      rides.map(async (ride) => {
        const booked = await Booking.countDocuments({
          rideId: ride._id,
          bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
        }).session(s);
        const pending = await RideRequest.countDocuments({ rideId: ride._id, requestStatus: RequestStatus.PENDING }).session(s);
        const sameEnds =
          near(ride.source?.location?.coordinates, exactRoute[0]) && near(ride.destination?.location?.coordinates, exactRoute[1]);
        return { ride, booked, pending, sameEnds };
      }),
    );
    const candidates = rows.filter((r) => r.sameEnds);
    const conflicts = rows.filter((r) => !r.sameEnds && (r.booked > 0 || r.pending > 0));
    if (!candidates.length) {
      if (conflicts.length) {
        const c = conflicts[0];
        throw ApiError.withCode(
          409,
          'You have a booked ride within the next 3 hours on another route. Your schedule is unchanged.',
          'SCHEDULED_RIDE_CONFLICT',
        ).withDetails({ rideId: String(c.ride._id), departureTime: c.ride.departureTime });
      }
      return null;
    }
    let pick = candidates[0];
    if (candidates.length > 1) {
      const chosen = ctx.input?.rideId ? candidates.find((r) => String(r.ride._id) === String(ctx.input.rideId)) : undefined;
      if (!chosen) {
        throw ApiError.withCode(409, 'You have more than one ride on this route. Choose which one to go online for.', 'CANDIDATE_CHOICE_REQUIRED').withDetails({
          candidates: candidates.map((r) => ({ rideId: String(r.ride._id), departureTime: r.ride.departureTime, bookedPassengers: r.booked })),
        });
      }
      pick = chosen;
    }
    const { ride, booked, pending } = pick;
    if (ride.rideVisibility !== RideVisibility.PUBLIC || ride.allowWomenOnly) {
      throw ApiError.withCode(409, 'Your ride on this route is not open to everyone, so it cannot take live requests.', 'RIDE_NOT_REUSABLE').withDetails({
        rideId: String(ride._id),
        reason: ride.allowWomenOnly ? 'women_only' : 'not_public',
      });
    }
    if (String(ride.vehicleId) !== String(prep.vehicle._id)) {
      throw ApiError.withCode(409, 'Your ride on this route uses a different vehicle.', 'RIDE_NOT_REUSABLE').withDetails({
        rideId: String(ride._id),
        reason: 'different_vehicle',
      });
    }
    if (ride.availableSeats - ride.bookedSeats < 1) {
      throw ApiError.withCode(409, 'Your ride on this route is already full.', 'RIDE_NOT_REUSABLE').withDetails({ rideId: String(ride._id), reason: 'full' });
    }
    const started = ['driver_en_route', 'driver_arrived', 'ongoing'].includes(ride.rideStatus);
    if (started) return { ride, rideOrigin: 'reused' };
    if (booked > 0 || pending > 0) {
      const later = ride.departureTime.getTime() - ctx.now.getTime() > 15 * 60_000;
      if (later && String(ctx.input?.confirmReuse ?? '') !== String(ride._id)) {
        throw ApiError.withCode(409, `${booked} passenger(s) booked for this ride. Go online for it now?`, 'CONFIRM_REUSE_REQUIRED').withDetails({
          rideId: String(ride._id),
          departureTime: ride.departureTime,
          bookedPassengers: booked,
        });
      }
      return { ride, rideOrigin: 'reused' }; // departure, route, bookings unchanged
    }
    const before = ride.departureTime;
    const moved = await Ride.findOneAndUpdate(
      { _id: ride._id, bookedSeats: 0 },
      { $set: { departureTime: ctx.departAt }, $inc: { __v: 1 } },
      { new: true, session: s },
    );
    if (!moved) return { ride, rideOrigin: 'reused' };
    return { ride: moved, rideOrigin: 'reused_moved', rideDepartureBefore: before };
  }

  private static async createRide(
    s: ClientSession,
    driverId: string,
    prep: Prepared,
    ctx: { direction: LiveDirection; origin: any; destination: any; stops: any[]; departAt: Date; seats: number },
  ): Promise<IRide> {
    const occurrenceDate = istDate(ctx.departAt);
    const commuteType = ctx.direction === 'to_campus' ? 'morning' : 'evening';
    // Template + occurrence fields only when the routine has no occurrence of that commute that day,
    // so the generator never creates a duplicate (and never collides with an existing one).
    const existing = await Ride.exists({
      recurringTemplateId: prep.template._id,
      occurrenceDate,
      commuteType: commuteType === 'morning' ? { $in: ['morning', 'custom'] } : 'evening',
    }).session(s);
    const toLocation = (end: any) => ({
      address: end.label,
      location: end.location,
      ...(end.kind === 'gate' ? { gateId: end.refId } : {}),
    });
    const km = (haversineM(ctx.origin.location.coordinates, ctx.destination.location.coordinates) * L.detourFactor) / 1000;
    const [ride] = await Ride.create(
      [
        {
          driverId,
          driverProfileId: prep.profile._id,
          vehicleId: prep.vehicle._id,
          source: toLocation(ctx.origin),
          destination: toLocation(ctx.destination),
          intermediateStops: ctx.stops.map((x: any, i: number) => ({ name: x.name, location: x.location, stopOrder: i + 1 })),
          departureTime: ctx.departAt,
          availableSeats: ctx.seats,
          bookedSeats: 0,
          pricePerSeat: 0,
          rideType: RideType.INSTANT,
          rideStatus: RideStatus.UPCOMING,
          rideVisibility: RideVisibility.PUBLIC,
          allowWomenOnly: false,
          estimatedDistance: Math.round(km * 10) / 10,
          estimatedDuration: Math.max(1, Math.ceil((km / 25) * 60)),
          ...(existing ? {} : { recurringTemplateId: prep.template._id, occurrenceDate, commuteType }),
        },
      ],
      { session: s },
    );
    return ride;
  }

  /** POST /commute/live/heartbeat: alive, optional GPS fix, phase changes, arrival. */
  static async heartbeat(driverId: string, input: any) {
    requireLiveEnabled();
    const lat = input?.lat === undefined ? undefined : Number(input.lat);
    const lng = input?.lng === undefined ? undefined : Number(input.lng);
    const hasGps = lat !== undefined || lng !== undefined;
    if (hasGps && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat!) > 90 || Math.abs(lng!) > 180)) {
      throw ApiError.withCode(400, 'That location is not valid.', 'INVALID_LOCATION');
    }
    const accuracyM = input?.accuracyM === undefined ? undefined : Number(input.accuracyM);
    const outcome = await runTransaction(async (s, after) => {
      const now = liveNow();
      const session = await CommuteSession.findOne({ driverId, status: 'online' }).session(s);
      if (!session) throw ApiError.withCode(409, 'You are not online.', 'NOT_ONLINE');
      const set: Record<string, unknown> = { lastHeartbeatAt: now };
      let phase = session.phase;
      const route = session.route as LngLat[];
      if (hasGps) {
        let capturedAt = now;
        if (input?.capturedAt) {
          const t = new Date(input.capturedAt);
          if (!Number.isNaN(t.getTime()) && t.getTime() <= now.getTime() + 5_000) capturedAt = t;
        }
        const point: LngLat = [lng!, lat!];
        set.lastGps = { location: { type: 'Point', coordinates: point }, accuracyM: Number.isFinite(accuracyM) ? accuracyM : undefined, capturedAt };
        const proj = projectOntoRoute(route, point);
        const origin = session.origin.location.coordinates as LngLat;
        if (phase === 'waiting_at_origin' && haversineM(point, origin) > L.movingAtM) phase = 'moving';
        if (phase === 'moving') {
          set.dispatchPoint = { type: 'Point', coordinates: point };
          if (proj) set.progressM = Math.round(proj.alongM);
          // Arrival is evaluated only at the destination, never at the origin gate.
          const dest = session.destination.location.coordinates as LngLat;
          const routeLen = route.reduce((sum, p, i) => (i ? sum + haversineM(route[i - 1], p) : 0), 0);
          const arriveM = session.destination.kind === 'gate' ? L.arriveGateM : L.arriveHomeM;
          const remaining = proj ? routeLen - proj.alongM : Infinity;
          if (haversineM(point, dest) <= arriveM || (proj && proj.alongM > L.movingAtM && remaining < L.arriveRemainingM)) {
            phase = 'arrived';
          }
        }
      } else if (phase === 'waiting_at_origin' && now.getTime() >= session.departAt.getTime() + L.movingAfterDepartMin * 60_000) {
        phase = 'moving';
      }
      set.phase = phase;
      await CommuteSession.updateOne({ _id: session._id }, { $set: set, $inc: { version: 1 } }, { session: s });
      if (phase === 'arrived') {
        await this.endInTx(s, after, session._id as mongoose.Types.ObjectId, 'arrived', now);
      }
      return { sessionId: String(session._id), phase };
    });
    const session = await CommuteSession.findById(outcome.sessionId);
    const ride = session ? await Ride.findById(session.rideId) : null;
    const view = sessionView(session!, ride);
    return { phase: outcome.phase, eligible: view.eligible, ineligibleReason: view.ineligibleReason, gpsState: view.gpsState, expiresAt: view.expiresAt, session: view };
  }

  /** POST /commute/live/extend: more time online, never past 120 min from the start. */
  static async extend(driverId: string, input: any) {
    requireLiveEnabled();
    const minutes = Number(input?.minutes ?? 30);
    if (!Number.isFinite(minutes) || minutes <= 0) throw ApiError.withCode(400, 'Choose how many minutes to add.', 'MINUTES_INVALID');
    const session = await CommuteSession.findOne({ driverId, status: 'online' });
    if (!session) throw ApiError.withCode(409, 'You are not online.', 'NOT_ONLINE');
    const cap = session.startedAt.getTime() + L.sessionMaxMin * 60_000;
    const next = new Date(Math.min(cap, session.expiresAt.getTime() + minutes * 60_000));
    const updated = await CommuteSession.findOneAndUpdate(
      { _id: session._id, status: 'online' },
      { $set: { expiresAt: next }, $inc: { version: 1 } },
      { new: true },
    );
    if (!updated) throw ApiError.withCode(409, 'You are not online.', 'NOT_ONLINE');
    return { session: sessionView(updated, await Ride.findById(updated.rideId)) };
  }

  /** POST /commute/live/offline. Booked passengers stay booked. */
  static async goOffline(driverId: string) {
    requireLiveEnabled();
    const session = await CommuteSession.findOne({ driverId, status: 'online' });
    if (!session) throw ApiError.withCode(409, 'You are not online.', 'NOT_ONLINE');
    const res = await this.end(session._id as mongoose.Types.ObjectId, 'driver_offline');
    return res;
  }

  /** End one session (any reason) in its own transaction. Safe to call twice. */
  static async end(sessionId: mongoose.Types.ObjectId, reason: SessionEndReason) {
    const outcome = await runTransaction((s, after) => this.endInTx(s, after, sessionId, reason, liveNow()));
    const session = await CommuteSession.findById(sessionId);
    const ride = session ? await Ride.findById(session.rideId) : null;
    return { session: sessionView(session!, ride), ride: { id: session ? String(session.rideId) : null, kept: !outcome.cancelled, cancelled: outcome.cancelled } };
  }

  /**
   * End a session inside a transaction: withdraw its open offer (the request moves on), and cancel the
   * ride only when this session created it and nobody ever booked it.
   */
  static async endInTx(s: ClientSession, after: AfterCommit, sessionId: mongoose.Types.ObjectId, reason: SessionEndReason, now: Date) {
    const session = await CommuteSession.findOneAndUpdate(
      { _id: sessionId, status: 'online' },
      { $set: { status: 'ended', endedAt: now, endReason: reason, ...(reason === 'arrived' ? { phase: 'arrived' } : {}) }, $inc: { version: 1 } },
      { new: false, session: s },
    );
    if (!session) return { cancelled: false };
    await LiveDispatchService.withdrawSessionOfferInTx(s, after, session, 'driver_offline', now);
    let cancelled = false;
    if (session.rideOrigin === 'created') {
      const anyBooking = await Booking.exists({ rideId: session.rideId }).session(s);
      if (!anyBooking) {
        const res = await Ride.updateOne(
          { _id: session.rideId, bookedSeats: 0, rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] } },
          { $set: { rideStatus: RideStatus.CANCELLED }, $inc: { __v: 1 } },
          { session: s },
        );
        cancelled = res.modifiedCount === 1;
      }
    }
    after.push(() => emitToUser(session.driverId, 'commute_session_ended', { reason, rideKept: !cancelled }));
    return { cancelled };
  }

  /** End the online session of this driver, if any (6g lifecycle hooks). Never throws. */
  static async endForUser(userId: string, reason: SessionEndReason): Promise<void> {
    try {
      const session = await CommuteSession.findOne({ driverId: userId, status: 'online' }).select('_id');
      if (session) await this.end(session._id as mongoose.Types.ObjectId, reason);
    } catch (err: any) {
      logger.warn(`[CommuteSession] could not end the live session of ${userId} (${reason}): ${err?.message || err}`);
    }
  }

  /** End the online session riding on this ride, if any (ride cancelled / completed). Never throws. */
  static async endForRide(rideId: string, reason: SessionEndReason): Promise<void> {
    try {
      const session = await CommuteSession.findOne({ rideId, status: 'online' }).select('_id');
      if (session) await this.end(session._id as mongoose.Types.ObjectId, reason);
    } catch (err: any) {
      logger.warn(`[CommuteSession] could not end the live session on ride ${rideId} (${reason}): ${err?.message || err}`);
    }
  }

  /** GET /commute/live: the driver's state, ready for the Go-online card and a reload. */
  static async state(driverId: string) {
    const enabled = liveCommuteEnabled();
    const nowMs = liveNowMs();
    const base = { enabled, serverNow: new Date(nowMs).toISOString() };
    if (!enabled) return { ...base, session: null, lastSession: null, openOffers: [], ride: null, prepared: null, blockers: [] };
    const session = await CommuteSession.findOne({ driverId, status: 'online' });
    const last = session ? null : await CommuteSession.findOne({ driverId, status: 'ended' }).sort({ endedAt: -1 });
    const ride = session ? await Ride.findById(session.rideId) : null;
    const openOffers = session ? await LiveDispatchService.openOffers(driverId) : [];

    const blockers: { code: string; message: string }[] = [];
    let prepared: Record<string, unknown> | null = null;
    try {
      const prep = await this.prepare(driverId);
      const user = await User.findById(driverId).select('affiliation');
      const hit = findGate(prep.gate.id);
      if (hit && !checkGates(user?.affiliation, [hit]).ok) {
        blockers.push({ code: 'AFFILIATION_PENDING', message: `A reviewer needs to confirm your campus for ${prep.gate.name}.` });
      }
      prepared = {
        gate: { id: prep.gate.id, label: prep.gate.name },
        homeArea: { label: HOME_AREA_LABEL },
        vehicle: {
          id: String(prep.vehicle._id),
          label: [prep.vehicle.color, prep.vehicle.company, prep.vehicle.model].filter(Boolean).join(' '),
          seatCapacity: prep.vehicle.seatCapacity,
        },
        seatsDefault: Math.min(prep.template.availableSeats, prep.vehicle.seatCapacity),
        seatsMax: prep.vehicle.seatCapacity,
        departInMinOptions: [0, 10, 20, 30],
        suggestedDirection: this.suggestDirection(prep.template, nowMs),
      };
    } catch (e: any) {
      if (e instanceof ApiError && e.code) blockers.push({ code: e.code, message: e.message });
      else if (e instanceof ApiError) blockers.push({ code: 'NOT_A_VERIFIED_DRIVER', message: e.message });
      else throw e;
    }
    const recentEnd = last && last.endedAt && nowMs - last.endedAt.getTime() < 30 * 60_000 ? last : null;
    return {
      ...base,
      session: session ? sessionView(session, ride, nowMs) : null,
      lastSession: recentEnd ? sessionView(recentEnd, null, nowMs) : null,
      openOffers,
      ride: ride
        ? { id: String(ride._id), departureTime: ride.departureTime, rideStatus: ride.rideStatus, bookedSeats: ride.bookedSeats, availableSeats: ride.availableSeats }
        : null,
      prepared,
      blockers,
    };
  }

  /** Suggest a direction only when the saved time is within ±90 min (location is not used here). */
  private static suggestDirection(template: any, nowMs: number): LiveDirection | null {
    const ist = new Date(nowMs + 330 * 60_000);
    const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    const parse = (hhmm?: string) => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const near = (t: number | null) => t !== null && Math.min(Math.abs(t - mins), 1440 - Math.abs(t - mins)) <= 90;
    const morning = near(parse(template.departureTime));
    const evening = near(parse(template.returnDepartureTime));
    if (morning && !evening) return 'to_campus';
    if (evening && !morning) return 'from_campus';
    return null;
  }
}

export { offerView };
