import { z } from 'zod';

export const MATCHING = Object.freeze({
  earthRadiusMeters: 6371008.8,
  defaultRadiusMeters: 2000,
  maxRadiusMeters: 10000,
  timeToleranceMinutes: 60,
  maxTimeToleranceMinutes: 180,
  /** A "today" search with no preferred time also shows rides leaving within this window, even past midnight. */
  lateNightLookaheadMs: 3 * 60 * 60 * 1000,
  minimumScore: 40,
  weights: { route: 35, pickup: 25, time: 20, destination: 10, preferences: 10 },
});
const numeric = (min: number, max: number) => z.string().trim().min(1).refine(v => Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max, `Enter a number between ${min} and ${max}`);
export const geoSearchFields = {
  sourceLng: numeric(-180, 180).optional(), sourceLat: numeric(-90, 90).optional(),
  destinationLng: numeric(-180, 180).optional(), destinationLat: numeric(-90, 90).optional(),
  pickupRadius: numeric(100, MATCHING.maxRadiusMeters).optional(),
  destinationRadius: numeric(100, MATCHING.maxRadiusMeters).optional(),
  preferredTime: z.string().datetime({ offset: true }).optional(),
  timeTolerance: numeric(5, MATCHING.maxTimeToleranceMinutes).optional(),
  allowLuggage: z.enum(['true', 'false']).optional(),
  helmetAvailable: z.enum(['true', 'false']).optional(),
};
/** Spherical distance in MongoDB, used only after the indexed geographic filter. */
export function distanceExpression(field: string | Record<string, unknown>, lng: number, lat: number): Record<string, unknown> {
  const radians = Math.PI / 180;
  const latitude = { $arrayElemAt: [field, 1] }, longitude = { $arrayElemAt: [field, 0] };
  const a = { $add: [
    { $pow: [{ $sin: { $multiply: [{ $subtract: [latitude, lat] }, radians / 2] } }, 2] },
    { $multiply: [Math.cos(lat * radians), { $cos: { $multiply: [latitude, radians] } }, { $pow: [{ $sin: { $multiply: [{ $subtract: [longitude, lng] }, radians / 2] } }, 2] }] },
  ] };
  return { $multiply: [2 * MATCHING.earthRadiusMeters, { $asin: { $sqrt: { $min: [1, { $max: [0, a] }] } } }] };
}
