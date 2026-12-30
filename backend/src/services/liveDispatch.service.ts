/**
 * M6 live dispatch: "Ride now" → ranked offers → the first accept books (plan §3 M6 6d, 6d′, 6f).
 *
 * - The eligible set (every driver passing every hard gate, liveEligibility.evaluate) is counted and
 *   stored as `eligibleCount`; each round contacts at most 3 of them, ranked, never the same driver
 *   twice. Counts never carry ids or positions.
 * - Every write is one transaction; socket events are queued and sent only after commit.
 * - Accept claims the request with a compare-and-swap on `dispatchVersion` and the offer's state,
 *   reserves seats with a conditional update (no `departureTime > now` check: N9) and creates the
 *   booking in the same transaction. Any failure rolls the whole thing back.
 */
import mongoose, { ClientSession } from 'mongoose';
import { LIVE_COMMUTE as L, liveCommuteEnabled } from '../config/liveCommute.js';
import { findGate, getCampusConfig, classifyEndpoint, distanceM } from '../config/campus.js';
import { CommuteSession, type ICommuteSession } from '../models/commuteSession.model.js';
import { RideRequest, RequestStatus, type IRideRequest, type ILiveOffer } from '../models/rideRequest.model.js';
import { Ride, type IRide } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { Notification } from '../models/notification.model.js';
import { User, UserRole } from '../models/user.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { isAccountActive, canOfferRides } from './accessPolicy.service.js';
import { AffiliationService, checkGates } from './affiliation.service.js';
import { ApiError } from '../utils/ApiError.util.js';
import { getIO } from '../socket.js';
import { liveNow, liveNowMs } from './liveClock.js';
import { runTransaction, type AfterCommit } from './transaction.js';
import { evaluate, rankCompare, driverPosition, sessionReadiness, LIVE_RIDE_STATUSES, type Metrics } from './liveEligibility.js';
import { haversineM, type LngLat } from './routeGeometry.js';

export interface LiveTrip {
  direction: 'to_campus' | 'from_campus';
  campusId: string;
  gateId: string;
  pickup: LngLat;
  drop: LngLat;
  seats: number;
  pickupLabel: string;
  dropLabel: string;
  pickupRef?: string;
  clientRequestId?: string;
}

interface Candidate {
  session: ICommuteSession;
  ride: IRide;
  metrics: Metrics;
}

const oid = (v: unknown) => new mongoose.Types.ObjectId(String(v));
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function emitToUser(userId: unknown, event: string, payload: unknown): void {
  getIO()?.to(`user:${String(userId)}`).emit(event, payload);
}

export function requireLiveEnabled(): void {
  if (!liveCommuteEnabled()) {
    throw ApiError.withCode(404, 'Live rides are switched off. Use scheduled search instead.', 'LIVE_COMMUTE_DISABLED');
  }
}

/** "Near Iscon Cross Roads": the nearest public place within 1.5 km, never the exact point. */
export function areaLabel(p: LngLat): string {
  const cfg = getCampusConfig();
  const places = [
    ...cfg.campuses.flatMap((c) => c.gates.map((g) => ({ name: g.name, lat: g.lat, lng: g.lng }))),
    ...cfg.meetingPoints.map((m) => ({ name: m.name, lat: m.lat, lng: m.lng })),
  ];
  let best: { name: string; d: number } | null = null;
  for (const place of places) {
    const d = distanceM({ lat: p[1], lng: p[0] }, place);
    if (!best || d < best.d) best = { name: place.name, d };
  }
  if (best && best.d <= 150) return best.name;
  if (best && best.d <= 1500) return `Near ${best.name}`;
  return 'On your route';
}

/** Passenger-facing phase of a live request. */
export function requestPhase(r: Pick<IRideRequest, 'requestStatus' | 'closeReason'>): string {
  switch (r.requestStatus) {
    case RequestStatus.BROADCASTING:
      return 'searching';
    case RequestStatus.ACCEPTED:
      return 'accepted';
    case RequestStatus.CANCELLED:
      return 'cancelled';
    default:
      return r.closeReason === 'no_match' || r.closeReason === 'no_eligible_drivers' ? 'no_match' : 'expired';
  }
}

const istDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

export interface BookingSummary {
  id: string;
  rideId: string;
  status: string;
  seats: number;
  driverFirstName: string;
  vehicleLabel: string;
  pickupEtaMin?: number;
}

/** The passenger's view: counts per round, never driver ids or positions (P9, P10). */
export function requestView(r: any, booking?: BookingSummary | null) {
  const rounds = (r.rounds ?? []).map((x: any) => ({
    round: x.round,
    eligible: x.eligibleCount,
    contacted: x.contactedDriverCount,
    startedAt: x.startedAt,
  }));
  const pickup = r.pickupPoint?.location?.coordinates ?? [];
  const drop = r.dropPoint?.location?.coordinates ?? [];
  return {
    id: String(r._id),
    status: requestPhase(r),
    closeReason: r.closeReason ?? null,
    direction: r.direction,
    pickup: { label: r.pickupPoint?.address ?? 'Pickup' },
    destination: { label: r.dropPoint?.address ?? 'Destination', gateId: r.direction === 'to_campus' ? r.gateId : undefined },
    seats: r.seatsRequested,
    createdAt: r.createdAt ?? r.requestTime,
    expiresAt: r.expiresAt,
    closedAt: r.closedAt ?? null,
    eligibleCount: r.eligibleCount ?? 0,
    currentRound: r.dispatchRound ?? 0,
    totalRounds: L.rounds,
    rounds,
    booking: booking ?? null,
    // Their own trip, for the scheduled-search fallback (IST date).
    fallbackSearch:
      requestPhase(r) === 'accepted'
        ? null
        : {
            sourceLat: pickup[1],
            sourceLng: pickup[0],
            destinationLat: drop[1],
            destinationLng: drop[0],
            departureDate: istDate(r.createdAt ?? new Date()),
          },
    serverNow: liveNow().toISOString(),
  };
}

/** The driver's view of one offer: areas and extra distance, no passenger id, name or exact point. */
export function offerView(r: any, o: any) {
  const pickup = r.pickupPoint.location.coordinates as LngLat;
  const drop = r.dropPoint.location.coordinates as LngLat;
  return {
    offerId: String(o._id),
    requestId: String(r._id),
    round: o.round,
    status: o.status,
    expiresAt: o.expiresAt,
    serverNow: liveNow().toISOString(),
    seats: r.seatsRequested,
    direction: r.direction,
    pickupArea: { label: areaLabel(pickup), lat: round3(pickup[1]), lng: round3(pickup[0]), offRouteKm: round1((o.metrics?.pickupOffsetM ?? 0) / 1000) },
    dropArea: { label: areaLabel(drop), lat: round3(drop[1]), lng: round3(drop[0]) },
    extraKm: round1((o.metrics?.detourM ?? 0) / 1000),
    extraMin: o.metrics?.detourMin ?? 0,
    pickupEtaMin: o.metrics?.pickupEtaMin ?? null,
  };
}

function offerClosedError(o: Pick<ILiveOffer, 'status' | 'withdrawReason'>): ApiError {
  if (o.status === 'expired' || o.withdrawReason === 'expired') {
    return ApiError.withCode(409, 'This offer timed out.', 'OFFER_EXPIRED');
  }
  if (o.status === 'declined') return ApiError.withCode(409, 'You declined this ride.', 'OFFER_DECLINED');
  switch (o.withdrawReason) {
    case 'cancelled':
      return ApiError.withCode(409, 'The passenger cancelled this request.', 'REQUEST_CLOSED');
    case 'seat_full':
      return ApiError.withCode(409, 'Your seats are full.', 'SEATS_GONE');
    case 'driver_offline':
      return ApiError.withCode(409, 'You are no longer online.', 'SESSION_INELIGIBLE');
    default:
      return ApiError.withCode(409, 'Another driver took this ride.', 'OFFER_TAKEN');
  }
}

class AffiliationRefusal extends Error {
  constructor(public readonly campusId: string, public readonly gateId: string, public readonly reason: string) {
    super('affiliation refused');
  }
}

export class LiveDispatchService {
  // ------------------------------------------------------------------ input

  static parseTrip(input: any, opts: { requireClientId: boolean }): LiveTrip {
    const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN);
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
    const p = input?.pickup;
    const plat = num(p?.lat);
    const plng = num(p?.lng);
    if (!p || !Number.isFinite(plat) || !Number.isFinite(plng) || Math.abs(plat) > 90 || Math.abs(plng) > 180) {
      throw ApiError.withCode(400, 'Choose a pickup: your location, a meeting point or a pin on the map.', 'PICKUP_REQUIRED');
    }
    const seatsRaw = input?.seats ?? 1;
    const seats = Number(seatsRaw);
    if (!Number.isInteger(seats) || seats < 1 || seats > 6) {
      throw ApiError.withCode(400, 'Choose between 1 and 6 seats.', 'SEATS_INVALID');
    }
    const d = input?.destination;
    const dGate = typeof d?.gateId === 'string' && d.gateId.trim() ? d.gateId.trim() : null;
    let drop: LngLat;
    let dropLabel = text(d?.label, 120);
    if (dGate) {
      const hit = findGate(dGate);
      if (!hit) throw ApiError.withCode(400, 'That campus gate does not exist', 'UNKNOWN_GATE');
      drop = [hit.gate.lng, hit.gate.lat];
      dropLabel = hit.gate.name;
    } else {
      const dlat = num(d?.lat);
      const dlng = num(d?.lng);
      if (!Number.isFinite(dlat) || !Number.isFinite(dlng) || Math.abs(dlat) > 90 || Math.abs(dlng) > 180) {
        throw ApiError.withCode(400, 'Choose where you are going.', 'DESTINATION_REQUIRED');
      }
      drop = [dlng, dlat];
    }
    const pGate = typeof p?.gateId === 'string' && p.gateId.trim() ? p.gateId.trim() : null;
    const pickupClass = classifyEndpoint([plng, plat], pGate);
    const dropClass = classifyEndpoint(drop, dGate);
    let direction: LiveTrip['direction'];
    let campusId: string;
    let gateId: string;
    if (pickupClass.kind === 'gate' && dropClass.kind === 'gate') {
      throw ApiError.withCode(400, 'Both ends are on campus. That trip is a short walk, not a ride.', 'TRIP_TOO_SHORT');
    } else if (dropClass.kind === 'gate') {
      direction = 'to_campus';
      campusId = dropClass.campus.id;
      gateId = dropClass.gate.id;
      dropLabel = dropClass.gate.name;
    } else if (pickupClass.kind === 'gate') {
      direction = 'from_campus';
      campusId = pickupClass.campus.id;
      gateId = pickupClass.gate.id;
    } else {
      throw ApiError.withCode(
        400,
        'Live rides go to or from a campus gate. For other trips, use scheduled search.',
        'LIVE_NEEDS_CAMPUS_END',
      );
    }
    const clientRequestId = text(input?.clientRequestId, 80);
    if (opts.requireClientId && !/^[A-Za-z0-9_.:-]{8,80}$/.test(clientRequestId)) {
      throw ApiError.withCode(400, 'clientRequestId (8-80 letters, digits, _ . : -) is required.', 'CLIENT_REQUEST_ID_REQUIRED');
    }
    const pickupLabel =
      pickupClass.kind === 'gate' ? pickupClass.gate.name : text(p.label, 120) || 'My pickup point';
    return {
      direction,
      campusId,
      gateId,
      pickup: pickupClass.kind === 'gate' ? [pickupClass.gate.lng, pickupClass.gate.lat] : [plng, plat],
      drop,
      seats,
      pickupLabel,
      dropLabel: dropLabel || 'My destination',
      pickupRef: text(p?.refId, 64) || (pickupClass.kind === 'gate' ? pickupClass.gate.id : undefined),
      clientRequestId: clientRequestId || undefined,
    };
  }

  static tripOf(r: IRideRequest): LiveTrip {
    return {
      direction: r.direction as LiveTrip['direction'],
      campusId: r.campusId!,
      gateId: r.gateId!,
      pickup: r.pickupPoint.location.coordinates as LngLat,
      drop: r.dropPoint.location.coordinates as LngLat,
      seats: r.seatsRequested,
      pickupLabel: r.pickupPoint.address,
      dropLabel: r.dropPoint.address,
    };
  }

  // ------------------------------------------------------------------ eligibility

  /**
   * Every online session, checked against every hard gate for this trip. Used by preview, the first
   * round, round 2 (with `exclude` = everyone already contacted) and the accept re-check.
   */
  static async computeEligible(
    trip: LiveTrip,
    passengerId: string,
    opts: { session?: ClientSession; exclude?: Set<string>; nowMs: number },
  ): Promise<{ eligible: Candidate[]; nearbyOnline: number; capped: boolean }> {
    const s = opts.session ?? null;
    const online = await CommuteSession.find({ status: 'online' }).session(s);
    if (!online.length) return { eligible: [], nearbyOnline: 0, capped: false };
    const rides = await Ride.find({ _id: { $in: online.map((x) => x.rideId) } }).session(s);
    const rideById = new Map(rides.map((r) => [String(r._id), r]));

    // Nearby: fresh, seats free, inside the labelled scope of the pickup (any direction).
    const scopeM = L.previewScopeKm * 1000;
    const nearby = online.filter((x) => {
      const ride = rideById.get(String(x.rideId)) ?? null;
      if (!ride || !sessionReadiness(x as any, ride as any, opts.nowMs).eligible) return false;
      const pos = driverPosition(x as any);
      return Boolean(pos) && haversineM(pos!, trip.pickup) <= scopeM;
    });

    const same = online.filter((x) => x.campusId === trip.campusId && x.direction === trip.direction);
    const driverIds = same.map((x) => x.driverId);
    const [users, profiles, vehicles, passenger, bookings] = await Promise.all([
      User.find({ _id: { $in: driverIds } }).session(s),
      DriverProfile.find({ userId: { $in: driverIds } }).session(s),
      Vehicle.find({ _id: { $in: same.map((x) => x.vehicleId) } }).session(s),
      User.findById(passengerId).session(s),
      Booking.find({ passengerId, rideId: { $in: same.map((x) => x.rideId) } }).select('rideId').session(s),
    ]);
    const userById = new Map(users.map((u) => [String(u._id), u]));
    const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
    const vehicleById = new Map(vehicles.map((v) => [String(v._id), v]));
    const bookedRides = new Set(bookings.map((b) => String(b.rideId)));

    const eligible: Candidate[] = [];
    for (const x of same) {
      const ride = rideById.get(String(x.rideId)) ?? null;
      const user = userById.get(String(x.driverId));
      const profile = profileByUser.get(String(x.driverId));
      const vehicle = vehicleById.get(String(x.vehicleId));
      const driverOk = Boolean(
        user &&
          user.role === UserRole.DRIVER &&
          profile &&
          canOfferRides(user, profile.verificationStatus) &&
          !profile.revokedAt &&
          vehicle &&
          String(vehicle.userId) === String(x.driverId) &&
          vehicle.verificationStatus === 'approved' &&
          vehicle.rcVerificationStatus === 'approved',
      );
      const gateHit = findGate(x.gateId);
      const affiliationOk = Boolean(user && gateHit && checkGates(user.affiliation, [gateHit]).ok);
      const passengerPolicyOk = AffiliationService.passengerPolicyDecision(passenger?.affiliation, {
        campusId: x.campusId,
        instituteCode: user?.affiliation?.instituteCode,
      }).ok;
      const result = evaluate(x as any, ride as any, trip, {
        nowMs: opts.nowMs,
        driverOk,
        affiliationOk,
        passengerPolicyOk,
        passengerBookedOnRide: bookedRides.has(String(x.rideId)),
        alreadyContacted: opts.exclude?.has(String(x.driverId)) ?? false,
        ownRequest: String(x.driverId) === String(passengerId),
      });
      if (result.ok) eligible.push({ session: x, ride: ride!, metrics: result.metrics });
    }
    eligible.sort((a, b) => rankCompare({ metrics: a.metrics, startedAt: a.session.startedAt }, { metrics: b.metrics, startedAt: b.session.startedAt }));
    return { eligible, nearbyOnline: Math.min(nearby.length, L.previewCap), capped: nearby.length > L.previewCap };
  }

  /** POST /ride-requests/live/preview: counts only (no ids, no positions). */
  static async preview(passengerId: string, input: unknown) {
    requireLiveEnabled();
    const trip = this.parseTrip(input, { requireClientId: false });
    const { eligible, nearbyOnline, capped } = await this.computeEligible(trip, passengerId, { nowMs: liveNowMs() });
    return {
      nearbyOnline,
      eligibleForRoute: eligible.length,
      scopeKm: L.previewScopeKm,
      capped,
      computedAt: liveNow().toISOString(),
    };
  }

  // ------------------------------------------------------------------ offers

  /** Give the next ≤ 3 ranked candidates an offer; a session holds at most one open offer. */
  private static async claimOffers(
    s: ClientSession,
    ranked: Candidate[],
    requestId: mongoose.Types.ObjectId,
    round: number,
    now: Date,
  ): Promise<ILiveOffer[]> {
    const offers: ILiveOffer[] = [];
    for (const c of ranked) {
      if (offers.length >= L.perRound) break;
      const offerId = new mongoose.Types.ObjectId();
      const res = await CommuteSession.updateOne(
        { _id: c.session._id, status: 'online', openOfferId: null },
        { $set: { openOfferId: offerId, openOfferRequestId: requestId }, $inc: { version: 1 } },
        { session: s },
      );
      if (res.modifiedCount !== 1) continue;
      offers.push({
        _id: offerId,
        driverId: c.session.driverId,
        sessionId: c.session._id as mongoose.Types.ObjectId,
        rideId: c.ride._id as mongoose.Types.ObjectId,
        round,
        rank: offers.length + 1,
        status: 'offered',
        offeredAt: now,
        expiresAt: new Date(now.getTime() + L.offerSec * 1000),
        metrics: {
          pickupOffsetM: c.metrics.pickupOffsetM,
          dropOffsetM: c.metrics.dropOffsetM,
          detourM: c.metrics.detourM,
          detourMin: c.metrics.detourMin,
          pickupEtaMin: c.metrics.pickupEtaMin,
        },
      });
    }
    return offers;
  }

  private static async releaseSession(s: ClientSession, offer: Pick<ILiveOffer, '_id' | 'sessionId'>) {
    await CommuteSession.updateOne(
      { _id: offer.sessionId, openOfferId: offer._id },
      { $set: { openOfferId: null, openOfferRequestId: null }, $inc: { version: 1 } },
      { session: s },
    );
  }

  /** Close an open request (cancel / expiry / no match), withdrawing every open offer. */
  static async closeInTx(
    s: ClientSession,
    after: AfterCommit,
    requestId: mongoose.Types.ObjectId,
    status: RequestStatus,
    closeReason: NonNullable<IRideRequest['closeReason']>,
    withdrawReason: NonNullable<ILiveOffer['withdrawReason']>,
    now: Date,
  ) {
    const cur = await RideRequest.findById(requestId).session(s);
    if (!cur || cur.requestStatus !== RequestStatus.BROADCASTING) return cur;
    const open = (cur.offers ?? []).filter((o) => o.status === 'offered');
    await RideRequest.updateOne(
      { _id: requestId, requestStatus: RequestStatus.BROADCASTING },
      {
        $set: {
          requestStatus: status,
          closeReason,
          closedAt: now,
          'offers.$[o].status': withdrawReason === 'expired' ? 'expired' : 'withdrawn',
          'offers.$[o].withdrawReason': withdrawReason,
        },
        $inc: { dispatchVersion: 1 },
      },
      { arrayFilters: [{ 'o.status': 'offered' }], session: s },
    );
    for (const o of open) await this.releaseSession(s, o);
    const done = await RideRequest.findById(requestId).session(s).lean();
    after.push(() => {
      for (const o of open) {
        emitToUser(o.driverId, 'live_offer_withdrawn', { requestId: String(requestId), offerId: String(o._id), reason: withdrawReason });
      }
      emitToUser(cur.passengerId, 'live_request_updated', requestView(done));
    });
    return done;
  }

  /**
   * No offer open in the current round → the next round (recomputed eligibility, excluding everyone
   * already contacted), or close as no_match after the last round. Compare-and-swap on
   * {dispatchRound, dispatchVersion}, so a concurrent accept or cancel wins cleanly.
   */
  static async advanceInTx(s: ClientSession, after: AfterCommit, requestId: mongoose.Types.ObjectId, now: Date) {
    const cur = await RideRequest.findById(requestId).session(s);
    if (!cur || cur.requestStatus !== RequestStatus.BROADCASTING) return;
    if ((cur.offers ?? []).some((o) => o.status === 'offered')) return;
    if (cur.expiresAt && cur.expiresAt.getTime() <= now.getTime()) {
      await this.closeInTx(s, after, requestId, RequestStatus.EXPIRED, 'expired', 'expired', now);
      return;
    }
    const round = cur.dispatchRound ?? 1;
    if (round >= L.rounds) {
      await this.closeInTx(s, after, requestId, RequestStatus.EXPIRED, 'no_match', 'expired', now);
      return;
    }
    const exclude = new Set((cur.offers ?? []).map((o) => String(o.driverId)));
    const { eligible } = await this.computeEligible(this.tripOf(cur), String(cur.passengerId), { session: s, exclude, nowMs: now.getTime() });
    if (!eligible.length) {
      await this.closeInTx(s, after, requestId, RequestStatus.EXPIRED, 'no_match', 'expired', now);
      return;
    }
    const offers = await this.claimOffers(s, eligible, cur._id as mongoose.Types.ObjectId, round + 1, now);
    const updated = await RideRequest.findOneAndUpdate(
      { _id: requestId, requestStatus: RequestStatus.BROADCASTING, dispatchRound: round, dispatchVersion: cur.dispatchVersion ?? 0 },
      {
        $push: {
          offers: { $each: offers },
          rounds: { round: round + 1, eligibleCount: eligible.length, contactedDriverCount: offers.length, offerIds: offers.map((o) => o._id), startedAt: now },
        },
        $set: { dispatchRound: round + 1, eligibleCount: eligible.length, eligibleComputedAt: now },
        $inc: { dispatchVersion: 1 },
      },
      { new: true, session: s },
    ).lean();
    if (!updated) throw ApiError.withCode(409, 'This request changed at the same moment. Please try again.', 'RETRY');
    after.push(() => {
      for (const o of offers) emitToUser(o.driverId, 'live_offer', offerView(updated, o));
      emitToUser(updated.passengerId, 'live_request_updated', requestView(updated));
    });
  }

  // ------------------------------------------------------------------ passenger

  /** POST /ride-requests/live: one tap → eligible set → round 1. */
  static async create(passengerId: string, input: unknown): Promise<{ request: ReturnType<typeof requestView>; created: boolean }> {
    requireLiveEnabled();
    const trip = this.parseTrip(input, { requireClientId: true });
    let result: { id: string; created: boolean };
    try {
      result = await runTransaction(async (s, after) => {
        const now = liveNow();
        const passenger = await User.findById(passengerId).session(s);
        if (!passenger || !isAccountActive(passenger)) throw new ApiError(403, 'An active verified account is required');
        const policy = AffiliationService.passengerPolicyDecision(passenger.affiliation, { campusId: trip.campusId });
        if (!policy.ok && policy.code === 'AFFILIATION_PENDING') {
          throw ApiError.withCode(409, 'Live rides need your campus to be confirmed first.', 'PASSENGER_NOT_ELIGIBLE');
        }
        const dup = await RideRequest.findOne({ passengerId, clientRequestId: trip.clientRequestId }).session(s).select('_id');
        if (dup) return { id: String(dup._id), created: false };
        // An ordinary broadcast nobody answered in time is over: close it, or it would block "Ride now".
        await RideRequest.updateMany(
          { passengerId, requestStatus: RequestStatus.BROADCASTING, mode: { $ne: 'live' }, expiresAt: { $lte: now } },
          { $set: { requestStatus: RequestStatus.EXPIRED } },
          { session: s },
        );
        const active = await RideRequest.findOne({ passengerId, requestStatus: RequestStatus.BROADCASTING }).session(s).select('_id');
        if (active) {
          throw ApiError.withCode(409, 'You already have a ride request open. Cancel it or wait for it to finish.', 'ACTIVE_REQUEST_EXISTS').withDetails({
            requestId: String(active._id),
          });
        }
        const { eligible } = await this.computeEligible(trip, passengerId, { session: s, nowMs: now.getTime() });
        const requestId = new mongoose.Types.ObjectId();
        const base = {
          _id: requestId,
          mode: 'live',
          passengerId,
          pickupPoint: { address: trip.pickupLabel, location: { type: 'Point', coordinates: trip.pickup } },
          dropPoint: { address: trip.dropLabel, location: { type: 'Point', coordinates: trip.drop } },
          seatsRequested: trip.seats,
          direction: trip.direction,
          campusId: trip.campusId,
          gateId: trip.gateId,
          pickupRef: trip.pickupRef,
          clientRequestId: trip.clientRequestId,
          requestTime: now,
          expiresAt: new Date(now.getTime() + L.requestSec * 1000),
          eligibleCount: eligible.length,
          eligibleComputedAt: now,
          dispatchVersion: 0,
        };
        if (!eligible.length) {
          const [closed] = await RideRequest.create(
            [{ ...base, requestStatus: RequestStatus.EXPIRED, closeReason: 'no_eligible_drivers', closedAt: now, dispatchRound: 0, rounds: [], offers: [] }],
            { session: s },
          );
          after.push(() => emitToUser(passengerId, 'live_request_updated', requestView(closed.toObject())));
          return { id: String(requestId), created: true };
        }
        const offers = await this.claimOffers(s, eligible, requestId, 1, now);
        const [doc] = await RideRequest.create(
          [
            {
              ...base,
              requestStatus: RequestStatus.BROADCASTING,
              dispatchRound: 1,
              offers,
              rounds: [{ round: 1, eligibleCount: eligible.length, contactedDriverCount: offers.length, offerIds: offers.map((o) => o._id), startedAt: now }],
            },
          ],
          { session: s },
        );
        const plain = doc.toObject();
        after.push(() => {
          for (const o of offers) emitToUser(o.driverId, 'live_offer', offerView(plain, o));
          emitToUser(passengerId, 'live_request_updated', requestView(plain));
        });
        // Everyone eligible was busy with another offer at this instant: go straight to the next round.
        if (!offers.length) await this.advanceInTx(s, after, requestId, now);
        return { id: String(requestId), created: true };
      });
    } catch (e: any) {
      if (e?.code === 11000) {
        const dup = trip.clientRequestId ? await RideRequest.findOne({ passengerId, clientRequestId: trip.clientRequestId }).select('_id') : null;
        if (dup) return { request: await this.passengerRequestView(String(dup._id)), created: false };
        throw ApiError.withCode(409, 'You already have a ride request open. Cancel it or wait for it to finish.', 'ACTIVE_REQUEST_EXISTS');
      }
      throw e;
    }
    return { request: await this.passengerRequestView(result.id), created: result.created };
  }

  static async bookingSummary(requestId: string, s?: ClientSession): Promise<BookingSummary | null> {
    const booking = await Booking.findOne({ rideRequestId: requestId }).session(s ?? null);
    if (!booking) return null;
    const [driver, ride] = await Promise.all([
      User.findById(booking.driverId).select('fullName').session(s ?? null),
      Ride.findById(booking.rideId).select('vehicleId').session(s ?? null),
    ]);
    const vehicle = ride ? await Vehicle.findById(ride.vehicleId).select('company model color').session(s ?? null) : null;
    return {
      id: String(booking._id),
      rideId: String(booking.rideId),
      status: booking.bookingStatus,
      seats: booking.seatsBooked,
      driverFirstName: (driver?.fullName ?? 'Your driver').split(' ')[0],
      vehicleLabel: vehicle ? [vehicle.color, vehicle.company, vehicle.model].filter(Boolean).join(' ') : 'Vehicle',
    };
  }

  static async passengerRequestView(requestId: string) {
    const r = await RideRequest.findById(requestId).lean();
    if (!r) throw new ApiError(404, 'Request not found');
    return requestView(r, r.requestStatus === RequestStatus.ACCEPTED ? await this.bookingSummary(requestId) : null);
  }

  /** GET /ride-requests/live/current: the open request, or one closed in the last 10 minutes. */
  static async current(passengerId: string) {
    const enabled = liveCommuteEnabled();
    const serverNow = liveNow().toISOString();
    if (!enabled) return { enabled, serverNow, request: null };
    const open = await RideRequest.findOne({ passengerId, mode: 'live', requestStatus: RequestStatus.BROADCASTING }).sort({ createdAt: -1 }).select('_id');
    const since = new Date(liveNowMs() - L.recentRequestMin * 60_000);
    const recent =
      open ??
      (await RideRequest.findOne({ passengerId, mode: 'live', $or: [{ closedAt: { $gte: since } }, { acceptedAt: { $gte: since } }] })
        .sort({ updatedAt: -1 })
        .select('_id'));
    return { enabled, serverNow, request: recent ? await this.passengerRequestView(String(recent._id)) : null };
  }

  /** Passenger cancel (PATCH /ride-requests/:id/cancel hands over here for live requests). */
  static async cancel(passengerId: string, requestId: string) {
    if (!mongoose.isValidObjectId(requestId)) throw new ApiError(400, 'Invalid identifier');
    await runTransaction(async (s, after) => {
      const cur = await RideRequest.findOne({ _id: requestId, passengerId, mode: 'live' }).session(s);
      if (!cur) throw new ApiError(404, 'Request not found');
      if (cur.requestStatus === RequestStatus.ACCEPTED) {
        throw ApiError.withCode(409, 'A driver already accepted. To cancel, cancel the booking instead.', 'REQUEST_ACCEPTED');
      }
      if (cur.requestStatus !== RequestStatus.BROADCASTING) return;
      await this.closeInTx(s, after, cur._id as mongoose.Types.ObjectId, RequestStatus.CANCELLED, 'passenger_cancelled', 'cancelled', liveNow());
    });
    return this.passengerRequestView(requestId);
  }

  // ------------------------------------------------------------------ driver

  /** GET /ride-requests/live/offers: open offers addressed to the caller. */
  static async openOffers(driverId: string) {
    requireLiveEnabled();
    const now = liveNow();
    const rows = await RideRequest.find({
      mode: 'live',
      requestStatus: RequestStatus.BROADCASTING,
      offers: { $elemMatch: { driverId: oid(driverId), status: 'offered', expiresAt: { $gt: now } } },
    }).lean();
    return rows.flatMap((r) =>
      (r.offers ?? [])
        .filter((o: any) => String(o.driverId) === driverId && o.status === 'offered' && new Date(o.expiresAt) > now)
        .map((o: any) => offerView(r, o)),
    );
  }

  private static async loadOffer(s: ClientSession, driverId: string, requestId: string, offerId: string) {
    if (!mongoose.isValidObjectId(requestId) || !mongoose.isValidObjectId(offerId)) {
      throw ApiError.withCode(404, 'Offer not found', 'OFFER_NOT_FOUND');
    }
    const req = await RideRequest.findOne({ _id: requestId, mode: 'live' }).session(s);
    const offer = req?.offers?.find((o) => String(o._id) === offerId && String(o.driverId) === driverId);
    // Someone else's offer looks exactly like a missing one.
    if (!req || !offer) throw ApiError.withCode(404, 'Offer not found', 'OFFER_NOT_FOUND');
    return { req, offer };
  }

  static async decline(driverId: string, requestId: string, offerId: string) {
    requireLiveEnabled();
    await runTransaction(async (s, after) => {
      const now = liveNow();
      const { req, offer } = await this.loadOffer(s, driverId, requestId, offerId);
      if (offer.status === 'declined') return;
      if (offer.status !== 'offered') throw offerClosedError(offer);
      if (req.requestStatus !== RequestStatus.BROADCASTING) throw ApiError.withCode(409, 'This request is closed.', 'REQUEST_CLOSED');
      const res = await RideRequest.updateOne(
        { _id: req._id, requestStatus: RequestStatus.BROADCASTING },
        { $set: { 'offers.$[o].status': 'declined', 'offers.$[o].respondedAt': now }, $inc: { dispatchVersion: 1 } },
        { arrayFilters: [{ 'o._id': offer._id, 'o.status': 'offered' }], session: s },
      );
      if (res.modifiedCount !== 1) throw ApiError.withCode(409, 'This offer just changed. Please refresh.', 'RETRY');
      await this.releaseSession(s, offer);
      after.push(() => emitToUser(driverId, 'live_offer_closed', { requestId, offerId, reason: 'declined' }));
      await this.advanceInTx(s, after, req._id as mongoose.Types.ObjectId, now);
    });
    const r = await RideRequest.findById(requestId).select('requestStatus closeReason').lean();
    return { request: { id: requestId, status: r ? requestPhase(r) : 'expired' } };
  }

  /**
   * PATCH /ride-requests/:id/offers/:offerId/accept. One transaction: re-check the session, driver,
   * vehicle, M5 affiliation (checkGates) and every hard gate; claim the request (CAS); reserve seats;
   * create the booking. A replay of a successful accept returns the same booking.
   */
  static async accept(driverId: string, requestId: string, offerId: string) {
    requireLiveEnabled();
    let bookingId: string;
    try {
      bookingId = await runTransaction(async (s, after) => {
        const now = liveNow();
        const { req, offer } = await this.loadOffer(s, driverId, requestId, offerId);
        if (req.requestStatus === RequestStatus.ACCEPTED && offer.status === 'accepted') {
          const existing = await Booking.findOne({ rideRequestId: req._id }).session(s).select('_id');
          if (existing) return String(existing._id);
        }
        if (offer.status !== 'offered') throw offerClosedError(offer);
        if (req.requestStatus !== RequestStatus.BROADCASTING) {
          throw req.requestStatus === RequestStatus.ACCEPTED
            ? ApiError.withCode(409, 'Another driver took this ride.', 'OFFER_TAKEN')
            : ApiError.withCode(409, 'This request is closed.', 'REQUEST_CLOSED');
        }
        if (offer.expiresAt.getTime() <= now.getTime()) throw ApiError.withCode(409, 'This offer timed out.', 'OFFER_EXPIRED');

        const session = await CommuteSession.findById(offer.sessionId).session(s);
        if (!session || session.status !== 'online') {
          throw ApiError.withCode(409, 'You are no longer online.', 'SESSION_INELIGIBLE').withDetails({ reason: 'session_ended' });
        }
        const user = await User.findById(driverId).session(s);
        const gateHit = findGate(session.gateId);
        if (!user || !gateHit) throw ApiError.withCode(409, 'You can no longer take rides.', 'SESSION_INELIGIBLE');
        // M5 (6c): affiliation re-checked inside the accept transaction.
        const gates = checkGates(user.affiliation, [gateHit]);
        if (!gates.ok) throw new AffiliationRefusal(gateHit.campus.id, gateHit.gate.id, gates.reason);

        const ride = await Ride.findById(offer.rideId).session(s);
        const { eligible } = await this.computeEligibleForAccept(s, session, ride, req, now);
        if (!eligible.ok) {
          const reason = eligible.reason;
          if (reason === 'seats_full') throw ApiError.withCode(409, 'Your seats are full.', 'SEATS_GONE');
          if (reason === 'pickup_behind') throw ApiError.withCode(409, 'You have already passed this pickup.', 'PICKUP_BEHIND');
          throw ApiError.withCode(409, 'You can no longer take this ride.', 'SESSION_INELIGIBLE').withDetails({ reason });
        }

        const claimed = await RideRequest.findOneAndUpdate(
          {
            _id: req._id,
            mode: 'live',
            requestStatus: RequestStatus.BROADCASTING,
            dispatchVersion: req.dispatchVersion ?? 0,
            offers: { $elemMatch: { _id: offer._id, driverId: oid(driverId), status: 'offered', expiresAt: { $gt: now } } },
          },
          {
            $set: {
              requestStatus: RequestStatus.ACCEPTED,
              driverId: oid(driverId),
              rideId: offer.rideId,
              acceptedAt: now,
              closeReason: 'accepted',
              closedAt: now,
              'offers.$[mine].status': 'accepted',
              'offers.$[mine].respondedAt': now,
              'offers.$[other].status': 'withdrawn',
              'offers.$[other].withdrawReason': 'taken',
            },
            $inc: { dispatchVersion: 1 },
          },
          { arrayFilters: [{ 'mine._id': offer._id }, { 'other._id': { $ne: offer._id }, 'other.status': 'offered' }], new: true, session: s },
        );
        if (!claimed) throw ApiError.withCode(409, 'Another driver took this ride.', 'OFFER_TAKEN');

        const reserved = await Ride.findOneAndUpdate(
          {
            _id: offer.rideId,
            driverId: oid(driverId),
            isDeleted: false,
            rideStatus: { $in: LIVE_RIDE_STATUSES },
            $expr: { $gte: [{ $subtract: ['$availableSeats', '$bookedSeats'] }, req.seatsRequested] },
          },
          { $inc: { bookedSeats: req.seatsRequested, __v: 1 } },
          { new: true, session: s },
        );
        if (!reserved) throw ApiError.withCode(409, 'Your seats are full.', 'SEATS_GONE');
        const [booking] = await Booking.create(
          [
            {
              rideId: reserved._id,
              passengerId: req.passengerId,
              driverId: reserved.driverId,
              driverProfileId: reserved.driverProfileId,
              rideRequestId: req._id,
              seatsBooked: req.seatsRequested,
              bookingStatus: BookingStatus.CONFIRMED,
            },
          ],
          { session: s },
        );
        await CommuteSession.updateOne({ _id: session._id }, { $inc: { seatsBooked: req.seatsRequested, version: 1 } }, { session: s });
        await this.releaseSession(s, offer);
        const others = (req.offers ?? []).filter((o) => String(o._id) !== offerId && o.status === 'offered');
        for (const o of others) await this.releaseSession(s, o);

        const summary = await this.bookingSummary(String(req._id), s);
        const view = requestView(claimed.toObject(), summary ? { ...summary, pickupEtaMin: offer.metrics?.pickupEtaMin } : null);
        // The same notification as for a scheduled ride (RideBookingService.notify). In the app this is
        // the one that shows a pop-up; the two events below only refresh what is on screen.
        const notice = {
          type: 'RIDE_REQUEST_ACCEPTED',
          title: 'Booking confirmed',
          message: `${req.seatsRequested} seat(s) confirmed for your ride.`,
          actionUrl: '/student/bookings',
        };
        await Notification.create([{ userId: req.passengerId, ...notice, metadata: { requestId: req._id } }], { session: s });
        after.push(() => emitToUser(req.passengerId, 'new_notification', { ...notice, isRead: false, createdAt: new Date() }));
        after.push(() => {
          emitToUser(req.passengerId, 'live_request_updated', view);
          emitToUser(req.passengerId, 'ride_accepted', {
            requestId: String(req._id),
            bookingId: String(booking._id),
            rideId: String(reserved._id),
            seatsBooked: req.seatsRequested,
          });
          emitToUser(driverId, 'live_offer_closed', { requestId, offerId, reason: 'accepted_by_you', bookingId: String(booking._id), rideId: String(reserved._id) });
          for (const o of others) {
            emitToUser(o.driverId, 'live_offer_withdrawn', { requestId, offerId: String(o._id), reason: 'taken' });
          }
        });
        return String(booking._id);
      });
    } catch (e: any) {
      if (e instanceof AffiliationRefusal) {
        // Written after the abort: a write inside the rolled-back transaction would be lost.
        const status = await AffiliationService.recordRequest(driverId, { campusId: e.campusId, gateId: e.gateId, via: 'offer_accept' });
        const gate = findGate(e.gateId);
        throw ApiError.withCode(
          409,
          `A reviewer needs to confirm your campus before you can take rides at ${gate?.gate.name ?? 'this gate'}. Your request is in their queue.`,
          'AFFILIATION_PENDING',
        ).withDetails({
          role: 'driver',
          affiliationStatus: status,
          reason: e.reason,
          requested: { campusId: e.campusId, gateId: e.gateId, gateName: gate?.gate.name, via: 'offer_accept' },
          queued: true,
        });
      }
      throw e;
    }
    const booking = await Booking.findById(bookingId).lean();
    return {
      request: await this.passengerRequestView(requestId).then((v) => ({ id: v.id, status: v.status })),
      booking: booking
        ? { id: String(booking._id), rideId: String(booking.rideId), status: booking.bookingStatus, seats: booking.seatsBooked }
        : null,
    };
  }

  /** The accept-time re-check: every hard gate except "already contacted" and this offer's own "busy". */
  private static async computeEligibleForAccept(
    s: ClientSession,
    session: ICommuteSession,
    ride: IRide | null,
    req: IRideRequest,
    now: Date,
  ): Promise<{ eligible: { ok: true } | { ok: false; reason: string } }> {
    const [profile, vehicle, passenger, booked] = await Promise.all([
      DriverProfile.findOne({ userId: session.driverId }).session(s),
      Vehicle.findById(session.vehicleId).session(s),
      User.findById(req.passengerId).session(s),
      Booking.exists({ passengerId: req.passengerId, rideId: session.rideId }).session(s),
    ]);
    const user = await User.findById(session.driverId).session(s);
    const driverOk = Boolean(
      user &&
        user.role === UserRole.DRIVER &&
        profile &&
        canOfferRides(user, profile.verificationStatus) &&
        !profile.revokedAt &&
        vehicle &&
        vehicle.verificationStatus === 'approved' &&
        vehicle.rcVerificationStatus === 'approved',
    );
    if (!passenger || !isAccountActive(passenger)) return { eligible: { ok: false, reason: 'passenger_inactive' } };
    const result = evaluate(session as any, ride as any, this.tripOf(req), {
      nowMs: now.getTime(),
      driverOk,
      affiliationOk: true, // checked just before, with its own error
      passengerPolicyOk: AffiliationService.passengerPolicyDecision(passenger.affiliation, {
        campusId: session.campusId,
        instituteCode: user?.affiliation?.instituteCode,
      }).ok,
      passengerBookedOnRide: Boolean(booked),
      alreadyContacted: false,
      ownRequest: String(session.driverId) === String(req.passengerId),
      allowOpenOfferId: session.openOfferId ? String(session.openOfferId) : undefined,
    });
    return { eligible: result.ok ? { ok: true } : { ok: false, reason: result.reason } };
  }

  // ------------------------------------------------------------------ sweeper hooks

  /** Mark this request's offers that are past 40 s as expired, then advance or close it. */
  static async expireOffers(requestId: mongoose.Types.ObjectId) {
    await runTransaction(async (s, after) => {
      const now = liveNow();
      const cur = await RideRequest.findById(requestId).session(s);
      if (!cur || cur.requestStatus !== RequestStatus.BROADCASTING) return;
      const expired = (cur.offers ?? []).filter((o) => o.status === 'offered' && o.expiresAt.getTime() <= now.getTime());
      if (expired.length) {
        await RideRequest.updateOne(
          { _id: requestId, requestStatus: RequestStatus.BROADCASTING },
          { $set: { 'offers.$[o].status': 'expired', 'offers.$[o].withdrawReason': 'expired' }, $inc: { dispatchVersion: 1 } },
          { arrayFilters: [{ 'o.status': 'offered', 'o.expiresAt': { $lte: now } }], session: s },
        );
        for (const o of expired) await this.releaseSession(s, o);
        after.push(() => {
          for (const o of expired) emitToUser(o.driverId, 'live_offer_withdrawn', { requestId: String(requestId), offerId: String(o._id), reason: 'expired' });
        });
      }
      await this.advanceInTx(s, after, requestId, now);
    });
  }

  /** A session's open offer goes away (driver offline, session ended): withdraw it and advance. */
  static async withdrawSessionOfferInTx(
    s: ClientSession,
    after: AfterCommit,
    session: Pick<ICommuteSession, 'openOfferId' | 'openOfferRequestId' | '_id'>,
    reason: NonNullable<ILiveOffer['withdrawReason']>,
    now: Date,
  ) {
    if (!session.openOfferId || !session.openOfferRequestId) return;
    const requestId = session.openOfferRequestId as mongoose.Types.ObjectId;
    const res = await RideRequest.updateOne(
      { _id: requestId, requestStatus: RequestStatus.BROADCASTING },
      { $set: { 'offers.$[o].status': 'withdrawn', 'offers.$[o].withdrawReason': reason }, $inc: { dispatchVersion: 1 } },
      { arrayFilters: [{ 'o._id': session.openOfferId, 'o.status': 'offered' }], session: s },
    );
    await CommuteSession.updateOne(
      { _id: session._id, openOfferId: session.openOfferId },
      { $set: { openOfferId: null, openOfferRequestId: null } },
      { session: s },
    );
    if (res.modifiedCount === 1) await this.advanceInTx(s, after, requestId, now);
  }
}
