import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app imports its files without ".ts"; plain Node needs it.
registerHooks({
  resolve: (name, context, next) =>
    next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context),
});
const { SHARING_RIDE_KEY, clearSessionAndNotify, resumesSharing } = await import("./ride-api.ts");

const NOW = Date.parse("2026-12-29T09:00:00Z");
const ride = (hoursAgo: number, rideStatus = "ongoing", _id = "ride-a") => ({
  _id,
  rideStatus,
  departureTime: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
});

test("GPS starts again by itself only for the shared ride, under way and recent", () => {
  assert.equal(resumesSharing(ride(1), "ride-a", NOW), true);
  assert.equal(resumesSharing(ride(1, "active"), "ride-a", NOW), true);
  assert.equal(resumesSharing(ride(-0.5), "ride-a", NOW), true, "started half an hour early");
  assert.equal(resumesSharing(ride(5.9), "ride-a", NOW), true);
  assert.equal(resumesSharing(ride(6), "ride-a", NOW), false);
  assert.equal(resumesSharing(ride(72), "ride-a", NOW), false, "nobody tapped Complete Ride");
  for (const status of ["scheduled", "completed", "cancelled", "expired"])
    assert.equal(resumesSharing(ride(1, status), "ride-a", NOW), false, status);
  assert.equal(resumesSharing(ride(1), "ride-b", NOW), false, "another ride was shared");
  assert.equal(resumesSharing(ride(1), null, NOW), false, "the driver stopped sharing");
  assert.equal(resumesSharing({ ...ride(1), departureTime: "" }, "ride-a", NOW), false);
});

test("signing out forgets the session and the shared ride, and keeps the display setting", () => {
  const items = new Map([
    ["accessToken", "a"],
    ["refreshToken", "r"],
    [SHARING_RIDE_KEY, "ride-a"],
    ["boarding_otp_1", "123456"],
    ["greenride-theme", "dark"],
  ]);
  const events: string[] = [];
  Object.assign(globalThis, {
    localStorage: {
      get length() {
        return items.size;
      },
      key: (i: number) => [...items.keys()][i] ?? null,
      getItem: (k: string) => items.get(k) ?? null,
      removeItem: (k: string) => void items.delete(k),
    },
    window: { dispatchEvent: (e: Event) => events.push(e.type) },
  });
  clearSessionAndNotify();
  assert.deepEqual([...items.keys()], ["greenride-theme"]);
  assert.deepEqual(events, ["greenride-session-expired"]);
});
