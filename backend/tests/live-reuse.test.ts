/**
 * M6 6e: going online reuses a ride the driver already has, row by row from the decision table in
 * docs/release/PLAN.md §3 M6 6e. A ride with bookings is never moved; nothing is changed on a refusal.
 * Row 9 (a new live ride carries the template and occurrence fields) is in live-session.test.ts.
 * Not covered here (not built yet): the full route/stop compatibility check (ROUTE_INCOMPATIBLE).
 */
import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { makeLiveDriver, makePassenger, goOnline, GATE, H } from './live-fixtures.js';

process.env.LIVE_COMMUTE_ENABLED = 'true';

let server: TestServer;
const M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.Vehicle = (await import('../src/models/vehicle.model.js')).Vehicle;
  for (const m of Object.values(mongoose.models)) {
    await m.syncIndexes().catch(() => undefined);
  }
});

after(async () => {
  await server.close();
  await disconnectDb();
});

beforeEach(async () => {
  await mongoose.connection.collection('commutesessions').updateMany({ status: 'online' }, { $set: { status: 'ended', endReason: 'driver_offline' } }).catch(() => undefined);
});

type Driver = Awaited<ReturnType<typeof makeLiveDriver>>;
type LngLat = [number, number];
const HOME: LngLat = [H.lng, H.lat];
const GATE_PT: LngLat = [GATE.lng, GATE.lat];
const place = (address: string, c: LngLat) => ({ address, location: { type: 'Point', coordinates: c } });

/** A ride the driver already has (as the scheduler or the Offer form would have made it), with n bookings. */
async function rideFor(
  d: Driver,
  o: { inMin: number; from?: LngLat; to?: LngLat; status?: string; booked?: number; womenOnly?: boolean; vehicleId?: unknown },
) {
  const ride = await M.Ride.create({
    driverProfileId: d.profile._id,
    driverId: d.user._id,
    vehicleId: o.vehicleId ?? d.vehicle._id,
    source: place('Home (synthetic)', o.from ?? HOME),
    destination: place('LJ Campus Main Gate', o.to ?? GATE_PT),
    departureTime: new Date(Date.now() + o.inMin * 60_000),
    availableSeats: 3,
    bookedSeats: o.booked ?? 0,
    rideStatus: o.status ?? 'upcoming',
    allowWomenOnly: o.womenOnly ?? false,
  });
  const passengers = [];
  for (let i = 0; i < (o.booked ?? 0); i++) {
    const p = await makePassenger(server);
    await M.Booking.create({ rideId: ride._id, passengerId: p.user._id, driverId: d.user._id });
    passengers.push(p);
  }
  return { ride, passengers };
}

const reload = (id: unknown) => M.Ride.findById(id).lean();
const minutesBetween = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / 60_000;

test('6e row 1: a booked same-route ride departing within 15 min is reused unchanged; seats offered ≤ remaining', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await rideFor(d, { inMin: 10, booked: 1 });
  const r = await goOnline(server, d.token, { seats: 4 });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.data.rideOrigin, 'reused');
  assert.equal(r.json.data.ride.id, String(ride._id));
  assert.equal(r.json.data.session.seatsOffered, 2, '3 seats on the ride, 1 booked');
  const after = await reload(ride._id);
  assert.equal(after.departureTime.getTime(), ride.departureTime.getTime(), 'departure unchanged');
  assert.equal(await M.Booking.countDocuments({ rideId: ride._id, bookingStatus: 'confirmed' }), 1, 'booking unchanged');
});

test('6e row 2: a booked ride departing later asks first; after the yes, booked passengers are told the driver is on the way', async () => {
  const d = await makeLiveDriver(server);
  const { ride, passengers } = await rideFor(d, { inMin: 60, booked: 1 });
  const ask = await goOnline(server, d.token);
  assert.equal(ask.status, 409);
  assert.equal(ask.json.code, 'CONFIRM_REUSE_REQUIRED');
  assert.equal(ask.json.details.rideId, String(ride._id));
  assert.equal(ask.json.details.bookedPassengers, 1);
  assert.equal(await mongoose.connection.collection('commutesessions').countDocuments({ driverId: d.user._id, status: 'online' }), 0, 'nothing started before the yes');

  const yes = await goOnline(server, d.token, { confirmReuse: String(ride._id) });
  assert.equal(yes.status, 201, JSON.stringify(yes.json));
  assert.equal(yes.json.data.rideOrigin, 'reused');
  assert.equal((await reload(ride._id)).departureTime.getTime(), ride.departureTime.getTime(), 'a booked ride is never moved');
  const notes = await mongoose.connection
    .collection('notifications')
    .find({ userId: passengers[0].user._id })
    .toArray();
  assert.ok(
    notes.some((n) => /on the way/i.test(`${n.title} ${n.message}`)),
    `the booked passenger is told the driver is on the way (got: ${notes.map((n) => n.title).join(' | ') || 'none'})`,
  );
});

test('6e row 3: a ride already en route is reused as the same trip', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await rideFor(d, { inMin: -20, status: 'driver_en_route', booked: 1 });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.data.rideOrigin, 'reused');
  assert.equal(r.json.data.ride.id, String(ride._id));
  assert.equal((await reload(ride._id)).rideStatus, 'driver_en_route');
});

test("6e row 4: today's unbooked occurrence is reused and its departure moved to now", async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await rideFor(d, { inMin: 120 });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.data.ride.id, String(ride._id));
  const s = await mongoose.connection.collection('commutesessions').findOne({ driverId: d.user._id, status: 'online' });
  assert.equal(s?.rideOrigin, 'reused_moved');
  assert.equal(new Date(s?.rideDepartureBefore).getTime(), ride.departureTime.getTime(), 'the old time is kept for the record');
  assert.ok(minutesBetween((await reload(ride._id)).departureTime, new Date()) < 2, 'departure moved to now');
});

test('6e row 5: a women-only ride or a ride with another vehicle is refused with a reason and left untouched', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await rideFor(d, { inMin: 10, womenOnly: true, booked: 1 });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'RIDE_NOT_REUSABLE');
  assert.equal(r.json.details.reason, 'women_only');
  const untouched = await reload(ride._id);
  assert.equal(untouched.departureTime.getTime(), ride.departureTime.getTime());
  assert.equal(untouched.rideStatus, 'upcoming');

  const d2 = await makeLiveDriver(server);
  const other = await M.Vehicle.create({
    driverProfileId: d2.profile._id,
    userId: d2.user._id,
    vehicleType: 'four_wheeler',
    company: 'Maruti',
    model: 'Dzire',
    color: 'Grey',
    registrationNumber: `GJ01RU${Date.now().toString(36).toUpperCase()}`,
    seatCapacity: 4,
    fuelType: 'petrol',
    verificationStatus: 'approved',
    rcVerificationStatus: 'approved',
  });
  await rideFor(d2, { inMin: 10, booked: 1, vehicleId: other._id });
  const r2 = await goOnline(server, d2.token);
  assert.equal(r2.status, 409);
  assert.equal(r2.json.code, 'RIDE_NOT_REUSABLE');
  assert.equal(r2.json.details.reason, 'different_vehicle');
});

test('6e row 6: a booked ride on another route within 3 h refuses go-online and leaves the schedule untouched', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await rideFor(d, { inMin: 90, from: [72.58, 23.05], to: [72.6, 23.1], booked: 1 });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'SCHEDULED_RIDE_CONFLICT');
  assert.equal(r.json.details.rideId, String(ride._id));
  assert.equal((await reload(ride._id)).departureTime.getTime(), ride.departureTime.getTime());
  assert.equal(await mongoose.connection.collection('commutesessions').countDocuments({ driverId: d.user._id }), 0);
});

test('6e row 7: two candidate rides are both returned and the driver picks one', async () => {
  const d = await makeLiveDriver(server);
  const a = await rideFor(d, { inMin: 5, booked: 1 });
  const b = await rideFor(d, { inMin: 100 });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'CANDIDATE_CHOICE_REQUIRED');
  assert.deepEqual(
    r.json.details.candidates.map((c: any) => c.rideId).sort(),
    [String(a.ride._id), String(b.ride._id)].sort(),
  );
  const pick = await goOnline(server, d.token, { rideId: String(a.ride._id) });
  assert.equal(pick.status, 201, JSON.stringify(pick.json));
  assert.equal(pick.json.data.ride.id, String(a.ride._id));
});

test('6e row 8: going offline on a reused ride keeps it as published (booked or not)', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await rideFor(d, { inMin: 10, booked: 1 });
  assert.equal((await goOnline(server, d.token)).status, 201);
  const off = await server.api('/commute/live/offline', { method: 'POST', token: d.token, body: {} });
  assert.equal(off.status, 200, JSON.stringify(off.json));
  assert.equal(off.json.data.ride.cancelled, false);
  assert.equal((await reload(ride._id)).rideStatus, 'upcoming');

  const d2 = await makeLiveDriver(server);
  const moved = await rideFor(d2, { inMin: 120 });
  assert.equal((await goOnline(server, d2.token)).status, 201);
  const off2 = await server.api('/commute/live/offline', { method: 'POST', token: d2.token, body: {} });
  assert.equal(off2.json.data.ride.cancelled, false, 'a reused (moved) occurrence is not the session’s own ride');
  assert.equal((await reload(moved.ride._id)).rideStatus, 'upcoming');
});
