/**
 * Wakes the API while the user is still reading or typing.
 *
 * The live API runs on Render's free plan, which stops the server after 15 minutes without traffic.
 * The next request then waits for it to start: 55.8 s measured on 29 Dec 2026, against 0.3-0.6 s when
 * awake. That wait used to land on the "Send OTP" and "Sign in" buttons.
 */
const RECHECK_AFTER_MS = 10 * 60_000;

export function createServerWaker(
  ping: () => Promise<{ ok: boolean }>,
  now: () => number = Date.now,
): () => Promise<void> {
  let awakeAt = Number.NEGATIVE_INFINITY;
  let pending: Promise<void> | null = null;

  return function wakeServer() {
    if (pending) return pending;
    if (now() - awakeAt < RECHECK_AFTER_MS) return Promise.resolve();
    pending = ping()
      .then((res) => {
        if (res.ok) awakeAt = now();
      })
      .catch(() => undefined) // Offline: the real request reports the problem to the user.
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}
