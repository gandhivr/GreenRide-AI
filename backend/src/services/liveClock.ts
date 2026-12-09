/**
 * The live commute clock. Every live expiry (offers, requests, heartbeats, sessions) reads time from
 * here, so tests can move time forward without real waiting. Outside tests it is just Date.now().
 */
let offsetMs = 0;

export const liveNowMs = (): number => Date.now() + offsetMs;
export const liveNow = (): Date => new Date(liveNowMs());

function testsOnly(): void {
  if (process.env.NODE_ENV !== 'test') throw new Error('The live clock can only be moved in tests');
}

export function __advanceLiveClockForTests(ms: number): void {
  testsOnly();
  offsetMs += ms;
}

export function __resetLiveClockForTests(): void {
  testsOnly();
  offsetMs = 0;
}
