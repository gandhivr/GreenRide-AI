/**
 * P6: a pickup is never invented. GPS is used only when the fix is at most 60 s old and accurate to
 * 100 m; otherwise the rider picks a meeting point, a gate or a place they search for.
 */
export const MAX_FIX_AGE_MS = 60_000;
export const MAX_ACCURACY_M = 100;

export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}

export type GpsPickup =
  | { ok: true; point: { lat: number; lng: number }; accuracyM: number }
  | { ok: false; reason: "unavailable" | "stale" }
  | { ok: false; reason: "inaccurate"; accuracyM: number };

export function gpsPickup(fix: Fix | null, nowMs: number): GpsPickup {
  if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return { ok: false, reason: "unavailable" };
  if (nowMs - fix.timestamp > MAX_FIX_AGE_MS) return { ok: false, reason: "stale" };
  if (!(fix.accuracy <= MAX_ACCURACY_M)) return { ok: false, reason: "inaccurate", accuracyM: Math.round(fix.accuracy) };
  return { ok: true, point: { lat: fix.lat, lng: fix.lng }, accuracyM: Math.round(fix.accuracy) };
}
