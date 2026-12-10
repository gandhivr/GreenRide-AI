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
  if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng))
    return { ok: false, reason: "unavailable" };
  if (nowMs - fix.timestamp > MAX_FIX_AGE_MS) return { ok: false, reason: "stale" };
  if (!(fix.accuracy <= MAX_ACCURACY_M))
    return { ok: false, reason: "inaccurate", accuracyM: Math.round(fix.accuracy) };
  return { ok: true, point: { lat: fix.lat, lng: fix.lng }, accuracyM: Math.round(fix.accuracy) };
}

/**
 * The time to use for a fix. A position the browser returns for a request with `maximumAge` is at most that old
 * (Geolocation API), so an older stamp is capped at it. A location override keeps the time it was set
 * (DevTools Sensors in a manual demo, test harnesses); without the cap it would look stale after a minute.
 */
export function fixTime(stampMs: number, receivedAtMs: number, maximumAgeMs: number): number {
  if (!stampMs || !Number.isFinite(stampMs)) return receivedAtMs;
  return Math.max(stampMs, receivedAtMs - maximumAgeMs);
}
