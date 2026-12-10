/**
 * M6 live commute limits (plan §3 M6; blueprint docs/release/blueprints/M6-backend.md §2.1).
 * One place for every number the dispatcher uses, so a change is a one-line, reviewable edit.
 *
 * LIVE_COMMUTE_ENABLED=true turns the feature on. Unset (or anything else) means off: every live
 * action returns 404 LIVE_COMMUTE_DISABLED, the sweeper does no live work and the state reads say
 * `enabled: false`, so the app shows scheduled search only (the plan's rollback).
 */
export const LIVE_COMMUTE = Object.freeze({
  /** Session length after going online, and the most an extension may reach. */
  sessionMin: 90,
  sessionMaxMin: 120,
  /** The app sends a heartbeat this often; older than staleSec → not offered rides; endSec → ended. */
  heartbeatSec: 20,
  staleSec: 60,
  endSec: 300,
  /** Evening (from the gate): leave now … +30 min. */
  departAtMaxMin: 30,

  /** Hard gates (metres / minutes). */
  pickupOffsetM: 1000,
  dropOffsetM: 1500,
  detourM: 2000,
  detourMin: 8,
  pickupEtaMin: 15,
  /** A pickup must be at least this far ahead of the driver along the route… */
  pickupAheadM: 300,
  /** …except at the driver's own origin gate (≤ originSameM) while waiting or within sameGateProgressM. */
  originSameM: 150,
  sameGateProgressM: 250,
  /** Waiting at the gate → moving when GPS is this far from it, or at departAt + movingAfterDepartMin. */
  movingAtM: 250,
  movingAfterDepartMin: 10,
  /** Arrival only at the destination: gate (to campus) or home area (from campus), or little route left. */
  arriveGateM: 250,
  arriveHomeM: 300,
  arriveRemainingM: 300,
  /** The boarding window (departure + 120 min) must outlast pickup ETA + this. */
  boardingTailMin: 15,

  /** Offers: 40 s each, at most 3 drivers per round, 2 rounds; the whole request lives 150 s. */
  offerSec: 40,
  perRound: 3,
  rounds: 2,
  requestSec: 150,
  /** A closed request still shows on "current" for this long. */
  recentRequestMin: 10,

  /** Preview counts: drivers online within this scope of the pickup, capped, rate-limited per user. */
  previewScopeKm: 5,
  previewCap: 20,
  previewPerMin: 12,

  /** Home areas are stored snapped to this grid (never the exact home point). */
  homeSnapM: 500,
  /** The legacy silent default home (N19): such a routine must be fixed before going online. */
  legacyDefaultHome: [72.6322, 23.0378] as readonly [number, number],
  /** Rides the driver already has that go-online may reuse: departing now −120 … +180 min. */
  reuseWindowBeforeMin: 120,
  reuseWindowAfterMin: 180,
  reuseEndpointM: 500,

  /** Road distance ≈ straight line × this; minutes from applyCityTrafficEta (25 km/h floor). */
  detourFactor: 1.3,
  /** Background sweeper period. */
  sweepSec: 10,
});

export const liveCommuteEnabled = (): boolean => process.env.LIVE_COMMUTE_ENABLED === 'true';
