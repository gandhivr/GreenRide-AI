import mongoose from 'mongoose';
import { Ride } from '../models/ride.model.js';
import { Booking } from '../models/booking.model.js';
import { SOS } from '../models/sos.model.js';
import { User } from '../models/user.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { ADMIN_CAPABILITIES, hasAdminCapability } from '../config/adminCapabilities.js';
import { coarsenCoordinate } from '../utils/privacy.util.js';

const LIVE_STATUSES = ['active', 'ongoing', 'driver_en_route', 'driver_arrived'];
const TODAY_STATUSES = ['upcoming', 'scheduled'];
const ACTIVE_SOS = ['triggered', 'acknowledged'];
const LIVE_LIMIT = 200;
const IST_OFFSET_MS = 330 * 60000;
const DAY_MS = 86400000;

/** [start, end) of the current IST calendar day, as UTC instants. */
export function istDayBounds(now = new Date()): { start: Date; end: Date } {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const startMs = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
  return { start: new Date(startMs), end: new Date(startMs + DAY_MS) };
}

type Role = string | undefined | null;

function placeCoords(place: any): { lat: number; lng: number } | null {
  const c = place?.location?.coordinates;
  if (!Array.isArray(c) || c.length < 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return null;
  return { lat: c[1], lng: c[0] };
}

function shape(role: Role, p: { lat: number; lng: number } | null) {
  if (!p) return null;
  if (hasAdminCapability(role, ADMIN_CAPABILITIES.ridesExactLocation)) return { lat: p.lat, lng: p.lng, precision: 'exact' as const };
  return { lat: coarsenCoordinate(p.lat), lng: coarsenCoordinate(p.lng), precision: 'coarse' as const };
}

/** Plain coordinates for route endpoints, with the same exact/coarse rule. */
function routePoint(role: Role, place: any) {
  const s = shape(role, placeCoords(place));
  return s ? { lat: s.lat, lng: s.lng } : null;
}

function liveLocation(role: Role, ride: any) {
  const loc = shape(role, placeCoords(ride.currentLocation));
  const at: Date | undefined = ride.locationUpdatedAt ?? ride.locationCapturedAt;
  const lastGpsAt = loc && at ? new Date(at) : null;
  const gpsAgeSec = lastGpsAt ? Math.max(0, Math.round((Date.now() - lastGpsAt.getTime()) / 1000)) : null;
  return { location: loc, lastGpsAt, gpsAgeSec };
}

const idStr = (v: any) => (v == null ? '' : String(v));

export class AdminRidesService {
  static async listLive(role: Role) {
    const { start, end } = istDayBounds();
    const select =
      'driverId vehicleId source destination currentLocation locationUpdatedAt locationCapturedAt departureTime availableSeats bookedSeats rideStatus';
    // Priority set first (live rides + today's rides with an active SOS), so the cap can never hide an emergency.
    const sosRideIds = await SOS.distinct('rideId', { rideId: { $ne: null }, emergencyStatus: { $in: ACTIVE_SOS } });
    const priority: any[] = await Ride.find({
      isDeleted: false,
      $or: [
        { rideStatus: { $in: LIVE_STATUSES } },
        { _id: { $in: sosRideIds }, rideStatus: { $in: TODAY_STATUSES }, departureTime: { $gte: start, $lt: end } },
      ],
    })
      .select(select)
      .sort({ departureTime: 1 })
      .limit(LIVE_LIMIT)
      .lean();

    const remaining = LIVE_LIMIT - priority.length;
    const upcoming: any[] =
      remaining > 0
        ? await Ride.find({
            isDeleted: false,
            _id: { $nin: priority.map((r) => r._id) },
            rideStatus: { $in: TODAY_STATUSES },
            departureTime: { $gte: start, $lt: end },
          })
            .select(select)
            .sort({ departureTime: 1 })
            .limit(remaining)
            .lean()
        : [];
    const rides: any[] = [...priority, ...upcoming];

    const rideIds = rides.map((r) => r._id);
    const driverIds = [...new Set(rides.map((r) => idStr(r.driverId)))];
    const vehicleIds = [...new Set(rides.map((r) => idStr(r.vehicleId)))];

    const [drivers, vehicles, bookingAgg, sosAgg] = await Promise.all([
      User.find({ _id: { $in: driverIds } }).select('fullName').lean(),
      Vehicle.find({ _id: { $in: vehicleIds } }).select('vehicleType model company').lean(),
      Booking.aggregate([
        { $match: { rideId: { $in: rideIds }, bookingStatus: { $in: ['confirmed', 'ongoing'] } } },
        { $group: { _id: '$rideId', count: { $sum: 1 } } },
      ]),
      SOS.aggregate([
        { $match: { rideId: { $in: rideIds }, emergencyStatus: { $in: ACTIVE_SOS } } },
        { $group: { _id: '$rideId', count: { $sum: 1 } } },
      ]),
    ]);
    const driverMap = new Map<string, any>(drivers.map((d: any) => [idStr(d._id), d]));
    const vehicleMap = new Map<string, any>(vehicles.map((v: any) => [idStr(v._id), v]));
    const bookingMap = new Map<string, number>(bookingAgg.map((b: any) => [idStr(b._id), b.count]));
    const sosMap = new Map<string, number>(sosAgg.map((s: any) => [idStr(s._id), s.count]));

    const rows = rides.map((r) => {
      const d = driverMap.get(idStr(r.driverId));
      const v = vehicleMap.get(idStr(r.vehicleId));
      const sosCount = sosMap.get(idStr(r._id)) ?? 0;
      return {
        id: idStr(r._id),
        status: r.rideStatus,
        departureTime: r.departureTime,
        driver: { id: idStr(r.driverId), name: d?.fullName ?? 'Unknown driver' },
        vehicle: { type: v?.vehicleType ?? null, model: v?.model ?? null },
        seats: { booked: r.bookedSeats ?? 0, available: r.availableSeats ?? 0 },
        passengerCount: bookingMap.get(idStr(r._id)) ?? 0,
        route: {
          from: r.source?.address ?? '',
          to: r.destination?.address ?? '',
          fromCoords: routePoint(role, r.source),
          toCoords: routePoint(role, r.destination),
        },
        ...liveLocation(role, r),
        sos: { active: sosCount > 0, count: sosCount },
      };
    });

    const isLive = (s: string) => LIVE_STATUSES.includes(s);
    rows.sort((a, b) => Number(isLive(b.status)) - Number(isLive(a.status)) || +new Date(a.departureTime) - +new Date(b.departureTime));
    return { rides: rows, generatedAt: new Date() };
  }

  static async getDetail(id: string, role: Role, adminId: string, ip?: string) {
    if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Ride not found');
    const ride: any = await Ride.findById(id)
      .select('driverId vehicleId source destination currentLocation locationUpdatedAt locationCapturedAt departureTime arrivalTime estimatedArrival availableSeats bookedSeats rideStatus isArrived arrivedAt createdAt updatedAt isDeleted')
      .lean();
    if (!ride) throw new ApiError(404, 'Ride not found');

    const [driver, vehicle, bookings, sosList] = await Promise.all([
      User.findById(ride.driverId).select('fullName').lean() as Promise<any>,
      Vehicle.findById(ride.vehicleId).select('vehicleType model company color').lean() as Promise<any>,
      Booking.find({ rideId: ride._id })
        .select('passengerId bookingStatus seatsBooked bookingTime boardedAt startTime completedTime')
        .lean() as Promise<any[]>,
      SOS.find({ rideId: ride._id })
        .select('userId actorRole emergencyType emergencyStatus emergencyMessage currentLocation createdAt acknowledgedAt resolvedAt')
        .sort({ createdAt: 1 })
        .lean() as Promise<any[]>,
    ]);
    const passengerIds = [...new Set([...bookings.map((b) => idStr(b.passengerId)), ...sosList.map((s) => idStr(s.userId))])];
    const users: any[] = await User.find({ _id: { $in: passengerIds } }).select('fullName').lean();
    const nameOf = new Map<string, string>(users.map((u) => [idStr(u._id), u.fullName]));

    const passengers = bookings.map((b) => ({
      name: nameOf.get(idStr(b.passengerId)) ?? 'Unknown',
      bookingStatus: b.bookingStatus,
      seats: b.seatsBooked ?? 1,
      boardedAt: b.boardedAt ?? null,
    }));

    const sos = sosList.map((s) => ({
      id: idStr(s._id),
      by: nameOf.get(idStr(s.userId)) ?? 'Unknown',
      actorRole: s.actorRole,
      type: s.emergencyType,
      status: s.emergencyStatus,
      message: s.emergencyMessage,
      location: shape(role, placeCoords(s.currentLocation)),
      createdAt: s.createdAt,
      acknowledgedAt: s.acknowledgedAt ?? null,
      resolvedAt: s.resolvedAt ?? null,
    }));

    const events: Array<{ event: string; at: Date; label: string }> = [];
    const add = (event: string, at: any, label: string) => {
      if (at) events.push({ event, at: new Date(at), label });
    };
    add('ride_created', ride.createdAt, 'Ride created');
    add('scheduled_departure', ride.departureTime, 'Scheduled departure');
    for (const b of bookings) {
      const n = nameOf.get(idStr(b.passengerId)) ?? 'Passenger';
      add('booking_created', b.bookingTime, `${n} booked`);
      add('passenger_boarded', b.boardedAt, `${n} boarded`);
      add('trip_started', b.startTime, `${n} trip started`);
      add('trip_completed', b.completedTime, `${n} trip completed`);
    }
    add('driver_arrived', ride.arrivedAt, 'Driver arrived');
    for (const s of sosList) {
      add('sos_triggered', s.createdAt, 'SOS triggered');
      add('sos_acknowledged', s.acknowledgedAt, 'SOS acknowledged');
      add('sos_resolved', s.resolvedAt, 'SOS resolved');
    }
    events.sort((a, b) => a.at.getTime() - b.at.getTime());

    await AuditLog.create({
      adminId,
      action: 'ADMIN_RIDE_VIEWED',
      targetType: 'RIDE',
      targetId: idStr(ride._id),
      metadata: { rideStatus: ride.rideStatus },
      ipAddress: ip ?? '',
    });

    return {
      ride: {
        id: idStr(ride._id),
        status: ride.rideStatus,
        departureTime: ride.departureTime,
        arrivalTime: ride.arrivalTime ?? null,
        estimatedArrival: ride.estimatedArrival ?? null,
        seats: { booked: ride.bookedSeats ?? 0, available: ride.availableSeats ?? 0 },
        route: {
          from: ride.source?.address ?? '',
          to: ride.destination?.address ?? '',
          fromCoords: routePoint(role, ride.source),
          toCoords: routePoint(role, ride.destination),
        },
        ...liveLocation(role, ride),
      },
      driver: { id: idStr(ride.driverId), name: driver?.fullName ?? 'Unknown driver' },
      vehicle: vehicle
        ? { type: vehicle.vehicleType, model: vehicle.model, company: vehicle.company, color: vehicle.color }
        : null,
      passengers,
      sos,
      timeline: events,
    };
  }
}
