/**
 * M6 live dispatch: the hard gates, as one pure function (blueprint §2.6). Preview counts, dispatch
 * rounds and the accept re-check all call evaluate(), so "eligible for this route" means the same
 * thing everywhere. No scores are stored or shown; ranking is pickup ETA, then detour, then who went
 * online first.
 */
import { LIVE_COMMUTE as L } from '../config/liveCommute.js';
import { haversineM, projectOntoRoute, type LngLat } from './routeGeometry.js';

/** Ride statuses a live booking may attach to (N9: en-route and ongoing trips included). */
export const LIVE_RIDE_STATUSES = ['upcoming', 'scheduled', 'driver_en_route', 'driver_arrived', 'ongoing'] as const;

export interface SessionLike {
  _id: unknown;
  driverId: unknown;
  status: string;
  phase: string;
  direction: string;
  campusId: string;
  gateId: string;
  origin: { kind: string; location: { coordinates: number[] } };
  destination: { kind: string; location: { coordinates: number[] } };
  route: number[][];
  departAt: Date;
  startedAt: Date;
  lastHeartbeatAt: Date;
  lastGps?: { location: { coordinates: number[] }; capturedAt: Date } | null;
  seatsOffered: number;
  seatsBooked?: number;
  openOfferId?: unknown;
}

export interface RideLike {
  availableSeats: number;
  bookedSeats: number;
  departureTime: Date;
  rideStatus: string;
  rideVisibility?: string;
  allowWomenOnly?: boolean;
  isDeleted?: boolean;
}

export interface TripLike {
  direction: string;
  campusId: string;
  pickup: LngLat;
  drop: LngLat;
  seats: number;
}

export interface EvalContext {
  nowMs: number;
  /** Active account, verified driver profile, approved vehicle. */
  driverOk: boolean;
  /** M5: the driver is verified for the session's campus. */
  affiliationOk: boolean;
  /** M5: the passenger passes PASSENGER_INSTITUTE_POLICY for this ride. */
  passengerPolicyOk: boolean;
  /** The passenger already has a booking row on this ride (a cancelled one blocks rebooking too). */
  passengerBookedOnRide: boolean;
  /** The driver was already contacted for this request. */
  alreadyContacted: boolean;
  /** The passenger is the driver. */
  ownRequest: boolean;
  /** At accept: this offer is the session's open offer, so "busy" does not apply. */
  allowOpenOfferId?: string;
}

export type IneligibleReason =
  | 'session_ended'
  | 'app_inactive'
  | 'gps_required'
  | 'gps_stale'
  | 'driver_inactive'
  | 'affiliation_pending'
  | 'passenger_policy'
  | 'own_request'
  | 'direction'
  | 'ride_closed'
  | 'ride_not_public'
  | 'seats_full'
  | 'pickup_off_route'
  | 'drop_off_route'
  | 'wrong_order'
  | 'pickup_behind'
  | 'detour'
  | 'pickup_eta'
  | 'boarding_window'
  | 'already_booked'
  | 'already_contacted'
  | 'busy';

export interface Metrics {
  pickupOffsetM: number;
  dropOffsetM: number;
  detourM: number;
  detourMin: number;
  pickupEtaMin: number;
  /** How far ahead of the driver the pickup is, along the route (m). */
  pickupAheadM: number;
}

export type Evaluation = { ok: true; metrics: Metrics } | { ok: false; reason: IneligibleReason; metrics?: Metrics };

/** Whole minutes to drive `km` (25 km/h city floor, as applyCityTrafficEta); 0 km → 0 min. */
export function driveMinutes(km: number): number {
  if (!(km > 0)) return 0;
  return Math.max(1, Math.ceil((km / 25) * 60 - 1e-9));
}

const asLngLat = (c: number[]): LngLat => [Number(c[0]), Number(c[1])];

/** Where the driver is for dispatch: the origin while waiting, the last GPS fix while moving. */
export function driverPosition(s: SessionLike): LngLat | null {
  if (s.phase === 'waiting_at_origin') return asLngLat(s.origin.location.coordinates);
  return s.lastGps ? asLngLat(s.lastGps.location.coordinates) : null;
}

/** Freshness and seats only: the session-level part of the gates (what the driver's card shows). */
export function sessionReadiness(s: SessionLike, ride: RideLike | null, nowMs: number): { eligible: boolean; reason?: IneligibleReason } {
  if (s.status !== 'online') return { eligible: false, reason: 'session_ended' };
  if (nowMs - new Date(s.lastHeartbeatAt).getTime() > L.staleSec * 1000) return { eligible: false, reason: 'app_inactive' };
  if (s.phase !== 'waiting_at_origin') {
    if (!s.lastGps) return { eligible: false, reason: 'gps_required' };
    if (nowMs - new Date(s.lastGps.capturedAt).getTime() > L.staleSec * 1000) return { eligible: false, reason: 'gps_stale' };
  }
  if (ride && freeSeats(s, ride) <= 0) return { eligible: false, reason: 'seats_full' };
  return { eligible: true };
}

export function freeSeats(s: SessionLike, ride: RideLike): number {
  const sessionFree = s.seatsOffered - (s.seatsBooked ?? 0);
  const rideFree = ride.availableSeats - ride.bookedSeats;
  return Math.max(0, Math.min(sessionFree, rideFree));
}

export function evaluate(s: SessionLike, ride: RideLike | null, trip: TripLike, ctx: EvalContext): Evaluation {
  const ready = sessionReadiness(s, null, ctx.nowMs);
  if (!ready.eligible) return { ok: false, reason: ready.reason! };
  if (ctx.ownRequest) return { ok: false, reason: 'own_request' };
  if (!ctx.driverOk) return { ok: false, reason: 'driver_inactive' };
  if (!ctx.affiliationOk) return { ok: false, reason: 'affiliation_pending' };
  if (!ctx.passengerPolicyOk) return { ok: false, reason: 'passenger_policy' };
  if (s.direction !== trip.direction || s.campusId !== trip.campusId) return { ok: false, reason: 'direction' };
  if (!ride || ride.isDeleted || !(LIVE_RIDE_STATUSES as readonly string[]).includes(ride.rideStatus)) {
    return { ok: false, reason: 'ride_closed' };
  }
  if ((ride.rideVisibility && ride.rideVisibility !== 'public') || ride.allowWomenOnly) return { ok: false, reason: 'ride_not_public' };
  if (freeSeats(s, ride) < trip.seats) return { ok: false, reason: 'seats_full' };
  if (ctx.passengerBookedOnRide) return { ok: false, reason: 'already_booked' };
  if (ctx.alreadyContacted) return { ok: false, reason: 'already_contacted' };
  if (s.openOfferId && String(s.openOfferId) !== ctx.allowOpenOfferId) return { ok: false, reason: 'busy' };

  const route = s.route.map(asLngLat);
  const pos = driverPosition(s);
  if (!pos || route.length < 2) return { ok: false, reason: 'gps_required' };
  const pp = projectOntoRoute(route, trip.pickup)!;
  const dp = projectOntoRoute(route, trip.drop)!;
  const here = projectOntoRoute(route, pos)!;
  const progress = s.phase === 'waiting_at_origin' ? 0 : here.alongM;

  // Straight-line excursions off the route, both ways, scaled to road distance.
  const detourM = Math.round(2 * (pp.offsetM + dp.offsetM) * L.detourFactor);
  const toPickupM = (s.phase === 'waiting_at_origin' ? 0 : here.offsetM) + Math.max(0, pp.alongM - progress) + pp.offsetM;
  const waitMin = Math.max(0, Math.ceil((new Date(s.departAt).getTime() - ctx.nowMs) / 60_000));
  const metrics: Metrics = {
    pickupOffsetM: Math.round(pp.offsetM),
    dropOffsetM: Math.round(dp.offsetM),
    detourM,
    detourMin: driveMinutes(detourM / 1000),
    pickupEtaMin: waitMin + driveMinutes((toPickupM * L.detourFactor) / 1000),
    pickupAheadM: Math.round(pp.alongM - progress),
  };

  if (pp.offsetM > L.pickupOffsetM) return { ok: false, reason: 'pickup_off_route', metrics };
  if (dp.offsetM > L.dropOffsetM) return { ok: false, reason: 'drop_off_route', metrics };
  if (pp.alongM >= dp.alongM) return { ok: false, reason: 'wrong_order', metrics };

  // 6b: a pickup at the driver's own origin gate is fine while waiting there or just leaving it.
  const atOriginGate =
    s.origin.kind === 'gate' && haversineM(trip.pickup, asLngLat(s.origin.location.coordinates)) <= L.originSameM;
  const leavingOrigin = s.phase === 'waiting_at_origin' || progress < L.sameGateProgressM;
  if (!(atOriginGate && leavingOrigin) && pp.alongM - progress < L.pickupAheadM) {
    return { ok: false, reason: 'pickup_behind', metrics };
  }
  if (metrics.detourM > L.detourM || metrics.detourMin > L.detourMin) return { ok: false, reason: 'detour', metrics };
  if (metrics.pickupEtaMin > L.pickupEtaMin) return { ok: false, reason: 'pickup_eta', metrics };
  const boardingEnds = new Date(ride.departureTime).getTime() + 120 * 60_000;
  if (boardingEnds < ctx.nowMs + (metrics.pickupEtaMin + L.boardingTailMin) * 60_000) {
    return { ok: false, reason: 'boarding_window', metrics };
  }
  return { ok: true, metrics };
}

/** Ranking: pickup ETA, then detour minutes, then who went online first. */
export function rankCompare(
  a: { metrics: Metrics; startedAt: Date },
  b: { metrics: Metrics; startedAt: Date },
): number {
  return (
    a.metrics.pickupEtaMin - b.metrics.pickupEtaMin ||
    a.metrics.detourMin - b.metrics.detourMin ||
    new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
  );
}

/** Snap a point to a ~`metres` grid (home areas are never stored exactly). */
export function snapToGrid([lng, lat]: LngLat, metres: number): LngLat {
  const dLat = metres / 111_320;
  const dLng = metres / (111_320 * Math.cos((lat * Math.PI) / 180));
  return [Math.round(lng / dLng) * dLng, Math.round(lat / dLat) * dLat].map((v) => Math.round(v * 1e6) / 1e6) as LngLat;
}
