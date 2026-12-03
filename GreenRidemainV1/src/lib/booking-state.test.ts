import { test } from "node:test";
import assert from "node:assert/strict";
import { bookingCardState, cancelBlockedReason } from "./booking-state.ts";

test("a cancelled booking on a still-scheduled ride is cancelled, not confirmed", () => {
  assert.equal(bookingCardState("cancelled", "scheduled"), "cancelled");
  assert.equal(bookingCardState("confirmed", "cancelled"), "cancelled");
});

test("a no-show on a completed ride is a no-show, not completed", () => {
  assert.equal(bookingCardState("no_show", "completed"), "no_show");
});

test("confirmed, on the ride and completed", () => {
  assert.equal(bookingCardState("confirmed", "scheduled"), "confirmed");
  assert.equal(bookingCardState("confirmed", "upcoming"), "confirmed");
  assert.equal(bookingCardState("ongoing", "ongoing"), "ongoing");
  assert.equal(bookingCardState("confirmed", "ongoing"), "ongoing");
  assert.equal(bookingCardState("completed", "completed"), "completed");
});

test("cancelling is blocked inside the 15-minute cutoff and explained", () => {
  const now = Date.parse("2026-12-03T15:30:00Z");
  assert.equal(cancelBlockedReason("2026-12-03T16:00:00Z", now), null);
  assert.match(String(cancelBlockedReason("2026-12-03T15:40:00Z", now)), /Too close to departure/);
  assert.match(String(cancelBlockedReason("2026-12-03T15:00:00Z", now)), /15 minutes/);
});
