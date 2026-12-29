import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app imports its files without ".ts"; plain Node needs it.
registerHooks({
  resolve: (name, context, next) =>
    next(/^\.\.?\/[\w/-]+$/.test(name) ? `${name}.ts` : name, context),
});
const { driverThreads, passengerThreads } = await import("./chat-threads.ts");

const NOW = Date.parse("2026-12-29T09:00:00+05:30");
const at = (days: number, time = "08:30") =>
  new Date(Date.parse(`2026-12-29T${time}:00+05:30`) + days * 86_400_000).toISOString();
const ride = (_id: string, days: number, extra = {}) => ({
  _id,
  rideStatus: "scheduled",
  departureTime: at(days),
  bookedSeats: 0,
  source: { address: "Iscon Cross Roads, SG Highway, Ahmedabad" },
  destination: { address: "LJ Campus Main Gate, L.J. College Road" },
  ...extra,
});

test("a daily routine: only the booked rides are listed, each with its date, the nearest first", () => {
  const routine = Array.from({ length: 28 }, (_, i) =>
    ride(`r${i}`, i, { bookedSeats: i === 9 || i === 2 ? 1 : 0 }),
  );
  assert.deepEqual(driverThreads(routine.reverse(), undefined, NOW), [
    {
      id: "r2",
      title: "Iscon Cross Roads → LJ Campus Main Gate",
      subtitle: "Your ride · Thu, 31 Dec 8:30 am",
      status: "scheduled",
      role: "driver",
      closed: false,
    },
    {
      id: "r9",
      title: "Iscon Cross Roads → LJ Campus Main Gate",
      subtitle: "Your ride · Thu, 7 Jan 8:30 am",
      status: "scheduled",
      role: "driver",
      closed: false,
    },
  ]);
});

test("the ride whose Chat button was tapped is listed, also without a passenger", () => {
  const rides = [ride("empty", 1), ride("tapped", 2)];
  assert.deepEqual(
    driverThreads(rides, "tapped", NOW).map((t) => t.id),
    ["tapped"],
  );
});

test("open rides come before past ones; past ones stay readable, the latest first", () => {
  const rides = [
    ride("old", -9, { rideStatus: "completed", bookedSeats: 1 }),
    ride("cancelled", 3, { rideStatus: "cancelled" }),
    ride("yesterday", -1, { rideStatus: "completed", bookedSeats: 2 }),
    ride("nobody came", -2, { rideStatus: "expired" }),
    ride("tomorrow", 1, { bookedSeats: 1 }),
    ride("now", 0, { rideStatus: "ongoing", bookedSeats: 1 }),
  ];
  assert.deepEqual(
    driverThreads(rides, undefined, NOW).map((t) => [t.id, t.closed]),
    [
      ["now", false],
      ["tomorrow", false],
      ["cancelled", true],
      ["yesterday", true],
      ["old", true],
    ],
  );
});

test("a student's chat closes with the booking, also when the ride itself goes on", () => {
  const closed = (rideStatus: string, bookingStatus: string) =>
    passengerThreads([{ rideId: ride("r", 0, { rideStatus }), bookingStatus }], NOW)[0].closed;
  assert.equal(closed("scheduled", "confirmed"), false);
  assert.equal(closed("ongoing", "ongoing"), false);
  assert.equal(closed("scheduled", "cancelled"), true);
  assert.equal(closed("ongoing", "no_show"), true);
  assert.equal(closed("completed", "completed"), true);
  assert.equal(closed("expired", "confirmed"), true);
});

test("a student sees who drives and when; one entry for each ride", () => {
  const booking = (r: object | string, bookingStatus: string, driver = "Asha Patel") => ({
    rideId: r as never,
    bookingStatus,
    driverId: { fullName: driver },
  });
  const list = passengerThreads(
    [
      booking(ride("a", -1, { rideStatus: "completed" }), "no_show"),
      booking(ride("b", 1), "confirmed"),
      booking(ride("b", 1), "cancelled"),
      booking("c", "completed"),
      { rideId: null, bookingStatus: "confirmed" },
    ],
    NOW,
  );
  assert.deepEqual(
    list.map((t) => [t.id, t.title, t.subtitle, t.status]),
    [
      [
        "b",
        "Iscon Cross Roads → LJ Campus Main Gate",
        "Asha Patel · Tomorrow 8:30 am",
        "confirmed",
      ],
      [
        "a",
        "Iscon Cross Roads → LJ Campus Main Gate",
        "Asha Patel · Mon, 28 Dec 8:30 am",
        "not boarded",
      ],
      ["c", "Booked ride", "Asha Patel", "completed"],
    ],
  );
});
