import { test } from "node:test";
import assert from "node:assert/strict";
import { pickCurrentRide, rideOptionLabel, rideWhen, sortDriverRides } from "./driver-ride-pick.ts";

const NOW = Date.parse("2026-12-03T15:00:00Z"); // 20:30 IST
const at = (iso: string) => new Date(iso).toISOString();
const ride = (id: string, status: string, iso: string, bookedSeats = 0) => ({
  _id: id,
  rideStatus: status,
  departureTime: at(iso),
  bookedSeats,
  source: { address: "Iscon Cross Roads, SG Highway, Ahmedabad" },
  destination: { address: "LJ Campus Main Gate, L.J. College Road" },
});

test("a ride in progress is opened first", () => {
  const rides = [ride("routine", "scheduled", "2026-12-04T02:30:00Z"), ride("live", "ongoing", "2026-12-03T14:00:00Z")];
  assert.equal(pickCurrentRide(rides, NOW)?._id, "live");
});

test("the soonest ride with booked passengers beats earlier empty routine rides", () => {
  const rides = [
    ride("routine-tomorrow", "scheduled", "2026-12-04T02:30:00Z"),
    ride("booked-tonight", "scheduled", "2026-12-03T16:00:00Z", 1),
    ride("empty-sooner", "scheduled", "2026-12-03T15:30:00Z"),
  ];
  assert.equal(pickCurrentRide(rides, NOW)?._id, "booked-tonight");
});

test("a booked ride whose departure time just passed is still the current ride", () => {
  const rides = [ride("late", "scheduled", "2026-12-03T14:00:00Z", 2), ride("next", "scheduled", "2026-12-03T16:00:00Z")];
  assert.equal(pickCurrentRide(rides, NOW)?._id, "late");
});

test("without passengers the soonest upcoming ride is chosen; none gives null", () => {
  const rides = [ride("b", "scheduled", "2026-12-05T02:30:00Z"), ride("a", "scheduled", "2026-12-04T02:30:00Z")];
  assert.equal(pickCurrentRide(rides, NOW)?._id, "a");
  assert.equal(pickCurrentRide([], NOW), null);
});

test("rides are listed in progress first, then by departure", () => {
  const ids = sortDriverRides([
    ride("c", "scheduled", "2026-12-05T02:30:00Z"),
    ride("a", "scheduled", "2026-12-03T16:00:00Z"),
    ride("live", "active", "2026-12-06T02:30:00Z"),
  ]).map((r) => r._id);
  assert.deepEqual(ids, ["live", "a", "c"]);
});

test("labels say when (India time), where, who and the status", () => {
  assert.match(rideWhen(at("2026-12-03T16:00:00Z"), NOW), /^Today 9:30\s?pm$/i);
  assert.match(rideWhen(at("2026-12-04T02:30:00Z"), NOW), /^Tomorrow 8:00\s?am$/i);
  const label = rideOptionLabel(ride("x", "scheduled", "2026-12-03T16:00:00Z", 1), NOW);
  assert.match(label, /Today 9:30\s?pm · Iscon Cross Roads → LJ Campus Main Gate · 1 passenger booked · SCHEDULED/i);
});
