/**
 * Pure route geometry used for request validation (and, later, live dispatch).
 *
 * A route is the ordered waypoint list source → intermediate stops (by stopOrder) → destination,
 * as [lng, lat] pairs. Points are projected onto it with a local equirectangular approximation,
 * which is accurate to well under 1% at city scale (Ahmedabad trips are < 50 km).
 */
export type LngLat = [number, number];

const EARTH_RADIUS_M = 6_371_000;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversineM(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export interface RouteProjection {
  /** Distance travelled along the route (metres from its start) at the closest point. */
  alongM: number;
  /** Straight-line distance from the point to the route (metres). */
  offsetM: number;
}

/** Project `p` onto the polyline `route`; returns null for a route with fewer than two points. */
export function projectOntoRoute(route: LngLat[], p: LngLat): RouteProjection | null {
  if (route.length < 2) return null;
  const cosLat = Math.cos(toRad(p[1]));
  // Local planar coordinates in metres, centred on p.
  const xy = (q: LngLat): [number, number] => [
    toRad(q[0] - p[0]) * cosLat * EARTH_RADIUS_M,
    toRad(q[1] - p[1]) * EARTH_RADIUS_M,
  ];
  let best: RouteProjection | null = null;
  let walked = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const [ax, ay] = xy(route[i]);
    const [bx, by] = xy(route[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const segLen = Math.hypot(dx, dy);
    // p is the origin, so the projection parameter is (-a)·(b-a) / |b-a|².
    const t = segLen === 0 ? 0 : Math.max(0, Math.min(1, (-ax * dx - ay * dy) / (segLen * segLen)));
    const offsetM = Math.hypot(ax + t * dx, ay + t * dy);
    if (!best || offsetM < best.offsetM) best = { alongM: walked + t * segLen, offsetM };
    walked += segLen;
  }
  return best;
}

/** Ordered [lng, lat] waypoints of a ride-like document; invalid coordinates are skipped. */
export function rideRoute(ride: {
  source?: { location?: { coordinates?: number[] } };
  destination?: { location?: { coordinates?: number[] } };
  intermediateStops?: Array<{ stopOrder?: number; location?: { coordinates?: number[] } }>;
}): LngLat[] {
  const ok = (c?: number[]): c is number[] =>
    Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]);
  const stops = [...(ride.intermediateStops || [])].sort((a, b) => (a.stopOrder ?? 0) - (b.stopOrder ?? 0));
  return [ride.source?.location?.coordinates, ...stops.map((s) => s.location?.coordinates), ride.destination?.location?.coordinates]
    .filter(ok)
    .map((c) => [c[0], c[1]] as LngLat);
}
