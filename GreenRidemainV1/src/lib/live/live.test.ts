/**
 * M6 live commute (web): the pure parts — count wording (P10), countdowns that survive clock skew,
 * the driver's offer queue, and the "never invent a pickup" rules (P6).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  previewLine,
  searchingLine,
  offerSummary,
  ineligibleText,
  endReasonText,
  requestHeadline,
  bookingFinished,
} from "./format.ts";
import { secondsLeft, shouldAnnounce } from "./countdown.ts";
import { upsertOffer, closeOffer, type QueuedOffer } from "./offers.ts";
import { gpsPickup, fixTime, MAX_FIX_AGE_MS, MAX_ACCURACY_M } from "./pickup.ts";

const HEX = /\b[0-9a-f]{24}\b/;

test("preview line: nearby and eligible are separate, never summed; capped and singular wording", () => {
  assert.equal(
    previewLine({ nearbyOnline: 4, eligibleForRoute: 2, scopeKm: 5, capped: false }),
    "4 drivers online within 5 km · 2 can take this route now",
  );
  assert.equal(
    previewLine({ nearbyOnline: 1, eligibleForRoute: 1, scopeKm: 5, capped: false }),
    "1 driver online within 5 km · 1 can take this route now",
  );
  assert.equal(
    previewLine({ nearbyOnline: 20, eligibleForRoute: 3, scopeKm: 5, capped: true }),
    "20 drivers online within 5 km (showing up to 20) · 3 can take this route now",
  );
  assert.equal(
    previewLine({ nearbyOnline: 0, eligibleForRoute: 0, scopeKm: 5, capped: false }),
    "No drivers online within 5 km right now",
  );
  assert.ok(
    !previewLine({ nearbyOnline: 4, eligibleForRoute: 2, scopeKm: 5, capped: false }).includes("6"),
  );
});

test("searching line: eligible vs asked this round, round x of y; no ids even if the input has some", () => {
  const req = {
    id: "64f0c0ffee0000000000abcd",
    status: "searching",
    eligibleCount: 2,
    currentRound: 1,
    totalRounds: 2,
    rounds: [{ round: 1, eligible: 2, contacted: 2 }],
  };
  assert.equal(searchingLine(req), "2 drivers can take this route · asking 2 now · round 1 of 2");
  assert.equal(
    searchingLine({ ...req, eligibleCount: 1, rounds: [{ round: 1, eligible: 1, contacted: 1 }] }),
    "1 driver can take this route · asking 1 now · round 1 of 2",
  );
  assert.ok(!HEX.test(searchingLine(req)));
});

test("request headline for every passenger state", () => {
  assert.match(requestHeadline({ status: "searching" }), /Looking for a driver/);
  assert.match(requestHeadline({ status: "accepted" }), /driver is coming/i);
  assert.match(
    requestHeadline({ status: "no_match", closeReason: "no_eligible_drivers" }),
    /No driver can take this route right now/,
  );
  assert.match(
    requestHeadline({ status: "no_match", closeReason: "no_match" }),
    /No driver accepted/,
  );
  assert.match(requestHeadline({ status: "cancelled" }), /cancelled/i);
  assert.match(requestHeadline({ status: "expired" }), /timed out/i);
});

test("an accepted request follows its booking: on the way, then done (the card offers a new request)", () => {
  assert.match(
    requestHeadline({ status: "accepted", booking: { status: "confirmed" } }),
    /driver is coming/i,
  );
  assert.match(
    requestHeadline({ status: "accepted", booking: { status: "ongoing" } }),
    /on your way/i,
  );
  assert.match(
    requestHeadline({ status: "accepted", booking: { status: "completed" } }),
    /ride is complete/i,
  );
  assert.match(
    requestHeadline({ status: "accepted", booking: { status: "cancelled" } }),
    /booking was cancelled/i,
  );
  assert.equal(bookingFinished({ status: "accepted", booking: { status: "confirmed" } }), false);
  assert.equal(bookingFinished({ status: "accepted", booking: { status: "ongoing" } }), false);
  for (const s of ["completed", "cancelled", "no_show"])
    assert.equal(bookingFinished({ status: "accepted", booking: { status: s } }), true);
  assert.equal(bookingFinished({ status: "searching" }), false);
});

test("offer summary: areas and extra distance, no ids or exact points", () => {
  const text = offerSummary({
    offerId: "64f0c0ffee0000000000abcd",
    requestId: "64f0c0ffee0000000000abce",
    seats: 1,
    pickupArea: { label: "Near Iscon Cross Roads", offRouteKm: 0.2 },
    dropArea: { label: "LJ Campus Main Gate" },
    extraKm: 0.5,
    extraMin: 2,
    pickupEtaMin: 5,
  });
  assert.equal(
    text,
    "Pickup near Iscon Cross Roads (0.2 km off your route) → LJ Campus Main Gate · 1 seat · +0.5 km · +2 min · pickup in ~5 min",
  );
  assert.ok(!HEX.test(text));
});

test("ineligible and end reasons read as plain words", () => {
  assert.match(ineligibleText("gps_required"), /location/i);
  assert.match(ineligibleText("gps_stale"), /location/i);
  assert.match(ineligibleText("app_inactive"), /open/i);
  assert.match(ineligibleText("seats_full"), /full/i);
  assert.match(endReasonText("heartbeat_lost"), /closed|lost/i);
  assert.match(endReasonText("arrived"), /arrived/i);
  assert.match(endReasonText("driver_offline"), /offline/i);
});

test("countdown uses the server clock: a device 90 s fast still shows 40 s, never negative", () => {
  const serverNow = "2026-12-10T08:00:00.000Z";
  const expiresAt = "2026-12-10T08:00:40.000Z";
  const receivedAtMs = Date.parse("2026-12-10T08:01:30.000Z"); // device clock 90 s fast
  assert.equal(secondsLeft({ expiresAt, serverNow, receivedAtMs, nowMs: receivedAtMs }), 40);
  assert.equal(
    secondsLeft({ expiresAt, serverNow, receivedAtMs, nowMs: receivedAtMs + 15_000 }),
    25,
  );
  assert.equal(
    secondsLeft({ expiresAt, serverNow, receivedAtMs, nowMs: receivedAtMs + 60_000 }),
    0,
  );
});

test("announce once at the start and once at 10 s", () => {
  assert.equal(shouldAnnounce(40, null), "start");
  assert.equal(shouldAnnounce(39, "start"), null);
  assert.equal(shouldAnnounce(10, "start"), "ten");
  assert.equal(shouldAnnounce(9, "ten"), null);
});

test("offer queue: dedupes, orders by expiry, a closed offer leaves", () => {
  const a: QueuedOffer = {
    offerId: "a",
    requestId: "r1",
    expiresAt: "2026-12-10T08:00:40.000Z",
  } as QueuedOffer;
  const b: QueuedOffer = {
    offerId: "b",
    requestId: "r2",
    expiresAt: "2026-12-10T08:00:20.000Z",
  } as QueuedOffer;
  let q = upsertOffer([], a);
  q = upsertOffer(q, b);
  q = upsertOffer(q, { ...a });
  assert.deepEqual(
    q.map((o) => o.offerId),
    ["b", "a"],
  );
  q = closeOffer(q, "b");
  assert.deepEqual(
    q.map((o) => o.offerId),
    ["a"],
  );
});

test("pickup from GPS only when fresh and accurate; otherwise the rider must choose", () => {
  const now = Date.parse("2026-12-10T08:00:00.000Z");
  const fix = { lat: 23.02, lng: 72.5, accuracy: 30, timestamp: now - 5_000 };
  assert.deepEqual(gpsPickup(fix, now), {
    ok: true,
    point: { lat: 23.02, lng: 72.5 },
    accuracyM: 30,
  });
  assert.deepEqual(gpsPickup({ ...fix, timestamp: now - MAX_FIX_AGE_MS - 1_000 }, now), {
    ok: false,
    reason: "stale",
  });
  assert.deepEqual(gpsPickup({ ...fix, accuracy: MAX_ACCURACY_M + 50 }, now), {
    ok: false,
    reason: "inaccurate",
    accuracyM: MAX_ACCURACY_M + 50,
  });
  assert.deepEqual(gpsPickup(null, now), { ok: false, reason: "unavailable" });
});

test("fix time: a position asked for with maximumAge is at most that old, whatever stamp it carries", () => {
  const now = 1_700_000_000_000;
  // A browser location override keeps the time it was set (DevTools Sensors, test harnesses).
  assert.equal(fixTime(now - 5 * 60_000, now, 15_000), now - 15_000);
  // A real fresh fix keeps its own time.
  assert.equal(fixTime(now - 2_000, now, 15_000), now - 2_000);
  // No stamp at all: the time it arrived.
  assert.equal(fixTime(0, now, 15_000), now);
  // So an old-stamped override still counts as a usable pickup.
  assert.equal(
    gpsPickup(
      { lat: 23.0, lng: 72.5, accuracy: 20, timestamp: fixTime(now - 5 * 60_000, now, 30_000) },
      now,
    ).ok,
    true,
  );
});
