/**
 * Countdowns measured on the server's clock: expiresAt − (serverNow + time since the response arrived).
 * A phone whose clock is minutes off, or a throttled background tab, still shows the real time left.
 */
export function secondsLeft(o: {
  expiresAt: string;
  serverNow: string;
  receivedAtMs: number;
  nowMs: number;
}): number {
  const serverNowMs = Date.parse(o.serverNow) + (o.nowMs - o.receivedAtMs);
  return Math.max(0, Math.round((Date.parse(o.expiresAt) - serverNowMs) / 1000));
}

export type Announcement = "start" | "ten" | null;

/** Screen readers hear the countdown once at the start and once at 10 s, not every second. */
export function shouldAnnounce(seconds: number, last: Announcement): Announcement {
  if (last === null) return "start";
  if (last === "start" && seconds <= 10) return "ten";
  return null;
}
