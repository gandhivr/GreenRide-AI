import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canBoard,
  isEnded,
  isLive,
  pinRanOut,
  positionTime,
  rodeAlong,
  savedPin,
  stateCopy,
  trackState,
} from "./track-state.ts";

const ride = (rideStatus: string) => ({ rideStatus });
const booking = (bookingStatus: string, rideStatus = "scheduled", otpVerified = false) => ({
  bookingStatus,
  otpVerified,
  rideId: ride(rideStatus),
});
const request = (
  requestStatus: string,
  effectiveStatus = requestStatus,
  rideStatus = "upcoming",
) => ({
  requestStatus,
  effectiveStatus,
  rideId: ride(rideStatus),
});
const awaiting = { status: "awaiting_driver", rideStatus: "scheduled" };

test("nothing is claimed before the first answers are in", () => {
  assert.equal(trackState({ loaded: false }), "loading");
  assert.equal(trackState({ loaded: true }), "none");
});

test("each booking status gives its state", () => {
  assert.equal(trackState({ loaded: true, booking: booking("confirmed") }), "confirmed");
  assert.equal(trackState({ loaded: true, booking: booking("ongoing", "ongoing") }), "ongoing");
  assert.equal(
    trackState({ loaded: true, booking: booking("completed", "completed") }),
    "completed",
  );
  assert.equal(
    trackState({ loaded: true, booking: booking("no_show", "completed") }),
    "not_boarded",
  );
  assert.equal(trackState({ loaded: true, booking: booking("cancelled") }), "cancelled");
});

test("each request status gives its state when there is no booking", () => {
  const of = (...args: Parameters<typeof request>) =>
    trackState({ loaded: true, request: request(...args) });
  assert.equal(of("pending"), "waiting");
  assert.equal(of("broadcasting"), "waiting");
  assert.equal(of("rejected"), "declined");
  assert.equal(of("cancelled"), "cancelled");
  assert.equal(of("expired"), "expired");
  assert.equal(of("accepted"), "confirmed");
  assert.equal(of("accepted", "ongoing", "ongoing"), "confirmed");
  assert.equal(of("accepted", "completed", "completed"), "completed");
  assert.equal(of("accepted", "cancelled", "cancelled"), "cancelled");
});

test("a request nobody answered in time is expired although it is stored as pending", () => {
  assert.equal(trackState({ loaded: true, request: request("pending", "expired") }), "expired");
  assert.equal(
    trackState({ loaded: true, request: request("pending", "cancelled", "cancelled") }),
    "cancelled",
  );
});

test("a declined request is declined although the ride is still upcoming", () => {
  assert.equal(trackState({ loaded: true, request: request("rejected") }), "declined");
  // The last tracking answer can be older than the driver's decision.
  assert.equal(
    trackState({ loaded: true, tracking: awaiting, request: request("rejected") }),
    "declined",
  );
});

test("the tracking answer alone is enough", () => {
  assert.equal(trackState({ loaded: true, tracking: awaiting }), "waiting");
  assert.equal(
    trackState({ loaded: true, tracking: { rideStatus: "completed", bookingStatus: "no_show" } }),
    "not_boarded",
  );
  // An older server sends no bookingStatus; it answers only for a running booking.
  assert.equal(trackState({ loaded: true, tracking: { rideStatus: "scheduled" } }), "confirmed");
  assert.equal(trackState({ loaded: true, tracking: { rideStatus: "completed" } }), "completed");
});

test("the booking decides before the request and before the ride", () => {
  assert.equal(
    trackState({
      loaded: true,
      tracking: { rideStatus: "ongoing", bookingStatus: "cancelled" },
      booking: booking("cancelled", "ongoing"),
      request: request("accepted", "ongoing", "ongoing"),
    }),
    "cancelled",
  );
  assert.equal(
    trackState({ loaded: true, booking: booking("confirmed"), request: request("pending") }),
    "confirmed",
  );
  assert.equal(
    trackState({ loaded: true, tracking: awaiting, booking: booking("confirmed") }),
    "confirmed",
  );
});

test("the tracking answer's booking status wins over the list", () => {
  assert.equal(
    trackState({
      loaded: true,
      tracking: { rideStatus: "ongoing", bookingStatus: "ongoing" },
      booking: booking("confirmed", "scheduled"),
    }),
    "ongoing",
  );
  // The list shows every booking of a finished ride as completed unless it is a no-show.
  assert.equal(
    trackState({
      loaded: true,
      tracking: { rideStatus: "completed", bookingStatus: "no_show" },
      booking: booking("completed", "completed"),
    }),
    "not_boarded",
  );
});

test("a booking that has ended never comes back to life through an older answer", () => {
  assert.equal(
    trackState({
      loaded: true,
      tracking: { rideStatus: "scheduled", bookingStatus: "confirmed" },
      booking: booking("cancelled"),
    }),
    "cancelled",
  );
});

test("a finished ride ends a booking that still says confirmed", () => {
  assert.equal(
    trackState({ loaded: true, booking: booking("confirmed", "completed", false) }),
    "not_boarded",
  );
  assert.equal(
    trackState({ loaded: true, booking: booking("confirmed", "completed", true) }),
    "completed",
  );
  assert.equal(
    trackState({
      loaded: true,
      tracking: { rideStatus: "completed" },
      booking: booking("confirmed", "scheduled", false),
    }),
    "not_boarded",
  );
  assert.equal(
    trackState({ loaded: true, booking: booking("confirmed", "cancelled") }),
    "cancelled",
  );
  assert.equal(trackState({ loaded: true, booking: booking("confirmed", "expired") }), "expired");
});

test("a ride the driver never started has expired; nobody cancelled the booking", () => {
  const cancelled = (rideStatus: string, cancellationReason?: string | null) =>
    trackState({
      loaded: true,
      booking: { ...booking("cancelled", rideStatus), cancellationReason },
    });
  assert.equal(cancelled("expired", "ride_expired"), "expired");
  // The ride in the list can be older than the booking.
  assert.equal(cancelled("scheduled", "ride_expired"), "expired");
  // An older server sends no reason.
  assert.equal(cancelled("expired"), "expired");
  assert.equal(cancelled("expired", null), "expired");
  assert.equal(
    trackState({ loaded: true, tracking: { rideStatus: "expired", bookingStatus: "cancelled" } }),
    "expired",
  );
  // The student gave the seat back before the ride expired.
  assert.equal(cancelled("expired", "Cancelled by passenger from live tracking"), "cancelled");
  assert.equal(cancelled("cancelled", "Cancelled by driver"), "cancelled");
  assert.equal(cancelled("scheduled"), "cancelled");
  // The reason belongs to a cancelled booking only.
  assert.equal(
    trackState({
      loaded: true,
      booking: { ...booking("no_show", "completed"), cancellationReason: "ride_expired" },
    }),
    "not_boarded",
  );
});

test("a student who is not on board yet stays confirmed while the ride moves", () => {
  assert.equal(trackState({ loaded: true, booking: booking("confirmed", "ongoing") }), "confirmed");
  assert.equal(
    trackState({ loaded: true, booking: booking("confirmed", "ongoing", true) }),
    "ongoing",
  );
});

test("states are either live, ended or neither", () => {
  for (const s of ["waiting", "confirmed", "ongoing"] as const) {
    assert.ok(isLive(s) && !isEnded(s), s);
  }
  for (const s of ["declined", "expired", "completed", "not_boarded", "cancelled"] as const) {
    assert.ok(isEnded(s) && !isLive(s), s);
  }
  for (const s of ["loading", "none"] as const) assert.ok(!isEnded(s) && !isLive(s), s);
});

test("points and rating are only for a student known to have been on board", () => {
  assert.equal(rodeAlong({ loaded: true, booking: booking("completed", "completed") }), true);
  assert.equal(rodeAlong({ loaded: true, booking: booking("confirmed", "completed", true) }), true);
  assert.equal(rodeAlong({ loaded: true, booking: booking("no_show", "completed") }), false);
  assert.equal(rodeAlong({ loaded: true, tracking: { rideStatus: "completed" } }), false);
  assert.equal(rodeAlong({ loaded: true, booking: booking("ongoing", "ongoing", true) }), false);
});

test("the boarding PIN follows the server's rules for boarding", () => {
  const departureTime = "2026-01-10T10:00:00.000Z";
  const at = (iso: string) => new Date(iso).getTime();
  const before = at("2026-01-10T09:50:00.000Z");
  assert.equal(canBoard("confirmed", "scheduled", departureTime, before), true);
  assert.equal(canBoard("confirmed", "driver_arrived", departureTime, before), true);
  assert.equal(canBoard("confirmed", "ongoing", departureTime, at("2026-01-10T11:59:00Z")), true);
  assert.equal(canBoard("confirmed", "ongoing", departureTime, at("2026-01-10T12:00:00Z")), false);
  assert.equal(canBoard("confirmed", "completed", departureTime, before), false);
  assert.equal(canBoard("confirmed", undefined, undefined, before), true);
  for (const s of [
    "loading",
    "waiting",
    "declined",
    "ongoing",
    "cancelled",
    "not_boarded",
  ] as const) {
    assert.equal(canBoard(s, "scheduled", departureTime, before), false, s);
  }
});

test("a kept boarding PIN is used only while it is still valid", () => {
  const now = new Date("2026-01-10T10:00:00.000Z").getTime();
  const pin = (expiresAt: string) => ({ otp: "123456", expiresAt });
  const valid = pin("2026-01-10T10:00:01.000Z");
  assert.deepEqual(savedPin(JSON.stringify(valid), now), valid);
  assert.equal(savedPin(JSON.stringify(pin("2026-01-10T10:00:00.000Z")), now), null);
  assert.equal(savedPin(JSON.stringify(pin("2026-01-10T09:45:00.000Z")), now), null);
  // Copies of earlier versions are only the digits, without an end.
  for (const raw of [null, "", "123456", "012345", '{"otp":"123456"}', "{}", "null", "[]"]) {
    assert.equal(savedPin(raw, now), null, String(raw));
  }
  assert.equal(pinRanOut(valid, now), false);
  assert.equal(pinRanOut(valid, now + 1000), true);
  assert.equal(pinRanOut(pin("not a date"), now), true);
});

test("the newest driver position wins, live or polled", () => {
  const now = new Date("2026-01-10T10:00:00.000Z").getTime();
  // The server's own time counts, also when this phone's clock is wrong or the answer was slow.
  const live = positionTime("2026-01-10T08:00:00.000Z", 0, now);
  assert.ok(positionTime("2026-01-10T07:59:55.000Z", 2, now) < live);
  assert.ok(positionTime("2026-01-10T08:00:12.000Z", 2, now) > live);
  // Without a time from the server, the age counts.
  assert.equal(positionTime(undefined, 5, now), now - 5000);
  assert.equal(positionTime(undefined, undefined, now), now);
  assert.equal(positionTime("not a date", 5, now), now - 5000);
});

test("the texts say what happened", () => {
  const title = (...args: Parameters<typeof stateCopy>) => stateCopy(...args).title;
  assert.equal(title("waiting", { driverName: "Asha" }), "Waiting for Asha");
  assert.equal(title("waiting", {}), "Waiting for the driver");
  assert.equal(title("declined", { driverName: "Asha" }), "Your request was declined");
  assert.equal(title("expired", {}), "Your request expired");
  assert.deepEqual(stateCopy("expired", { hasBooking: true, rideStatus: "expired" }), {
    title: "This ride has expired",
    text: "The driver did not start it in time.",
  });
  assert.equal(title("cancelled", {}), "Your request was cancelled");
  assert.equal(title("cancelled", { hasBooking: true }), "Your booking was cancelled");
  assert.equal(
    title("cancelled", { hasBooking: true, rideStatus: "cancelled" }),
    "This ride was cancelled",
  );
  assert.equal(title("not_boarded", {}), "This ride is over");
  assert.equal(title("completed", { rodeAlong: true }), "Ride completed");
  assert.equal(title("completed", {}), "This ride is over");
});
