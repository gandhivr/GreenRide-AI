/**
 * N52: GET /commute/profile returns the driver's routine with `status` set to "ACTIVE", "PAUSED" or
 * "CANCELLED". The page used to read a `templateStatus` field the API never sends, so a paused routine
 * looked active and could not be resumed.
 */
export function isRoutinePaused(template: { status?: string } | null | undefined): boolean {
  return template?.status === "PAUSED";
}
