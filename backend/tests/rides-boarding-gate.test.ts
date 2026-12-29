import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide, MAIN_GATE, ISCON } from './rides-fixtures.js';

/**
 * M1 trip integrity (failing-first for N2, the revived-cancellation bug, the repeat-start expiry
 * and N21): only a passenger whose boarding code the driver verified is on board, completes and
 * earns points, and a direct request records the passenger's own pickup/drop on the route.
 */
let server: TestServer;
let driverToken: string;
let studentToken: string;
let vehicleId: string;
const M: Record<string, any> = {};
let driver: any;
let student: any;

const MIDWAY = { address: 'Midway on Main Gate - Iscon', latitude: 23.0124, longitude: 72.49815 };
const MANINAGAR = { address: 'Maninagar (off route)', latitude: 22.9987, longitude: 72.6109 };
const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  vehicleId = await getVehicleId(server, driverToken);
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.GreenPoints = (await import('../src/models/greenPoints.model.js')).GreenPoints;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  M.User = (await import('../src/models/user.model.js')).User;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  driver = await M.User.findOne({ email: TEST_ACCOUNTS.driver.email });
  student = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

/** Publish Main Gate -> Iscon, request one seat as the student, accept as the driver. */
async function bookedRide(departure: Date, requestBody: Record<string, unknown> = { seatsRequested: 1 }) {
  const ride = await publishRide(server, driverToken, vehicleId, departure, 3, ISCON);
  const req = await server.api(`/rides/${ride._id}/requests`, { method: 'POST', token: studentToken, body: requestBody });
  assert.equal(req.status, 201, JSON.stringify(req.json));
  const requestId = req.json.data.request._id;
  const acc = await server.api(`/ride-requests/${requestId}/accept`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  return { ride, requestId, bookingId: acc.json.data.booking._id as string };
}

/** The booking as the passenger's own list shows it. */
async function myBooking(bookingId: string) {
  const r = await server.api('/bookings/my?limit=100', { token: studentToken });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data.bookings.find((b: any) => String(b._id) === String(bookingId));
}

async function boardingCode(bookingId: string): Promise<string> {
  const r = await server.api(`/bookings/${bookingId}/boarding-credential`, { method: 'POST', token: studentToken, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data.otp;
}

test('starting a ride boards nobody; completing marks the un-boarded passenger NO_SHOW with no points', async () => {
  const { ride, bookingId } = await bookedRide(minutesFromNow(10));

  const start = await server.api(`/rides/${ride._id}/start`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(start.status, 200, JSON.stringify(start.json));
  let booking = await M.Booking.findById(bookingId);
  assert.equal(booking.bookingStatus, 'confirmed', 'start must not move an un-boarded passenger on board');
  assert.equal(booking.otpVerified, false);

  const done = await server.api(`/rides/${ride._id}/complete`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(done.status, 200, JSON.stringify(done.json));
  booking = await M.Booking.findById(bookingId);
  assert.equal(booking.bookingStatus, 'no_show');
  assert.equal(await M.GreenPoints.countDocuments({ userId: student._id, rideId: ride._id }), 0, 'no passenger points');
  assert.equal(await M.GreenPoints.countDocuments({ userId: driver._id, rideId: ride._id }), 0, 'no driver points for an empty trip');
  assert.ok(
    await M.Notification.exists({ userId: student._id, title: 'Trip closed: you were not marked on board' }),
    'passenger is told why no points were recorded',
  );

  // The bookings page must say the same: it used to list this booking as completed, with points.
  const mine = await myBooking(bookingId);
  assert.equal(mine.bookingStatus, 'no_show');
  const rate = await server.api(`/bookings/${bookingId}/rating`, { method: 'POST', token: studentToken, body: { rating: 5 } });
  assert.equal(rate.status, 400, 'someone who was not on board cannot rate the driver');
});

test('a ride can be rated once, and the bookings list says when it has been', async () => {
  const { ride, bookingId } = await bookedRide(minutesFromNow(10));
  const otp = await boardingCode(bookingId);
  const ok = async (path: string, method: string, body: unknown = {}) => {
    const r = await server.api(path, { method, token: driverToken, body });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  };
  await ok(`/bookings/${bookingId}/verify-boarding`, 'POST', { otp });
  await ok(`/rides/${ride._id}/start`, 'PATCH');
  await ok(`/rides/${ride._id}/complete`, 'PATCH');

  const before = await myBooking(bookingId);
  assert.equal(before.bookingStatus, 'completed');
  assert.equal(before.rated, false);

  const rate = (rating: number) =>
    server.api(`/bookings/${bookingId}/rating`, { method: 'POST', token: studentToken, body: { rating } });
  assert.equal((await rate(4)).status, 200);
  assert.equal((await myBooking(bookingId)).rated, true);
  assert.equal((await rate(1)).status, 400, 'a second rating is refused');
});

test('a passenger who boards with the code completes and earns points exactly once', async () => {
  const { ride, bookingId } = await bookedRide(minutesFromNow(10));
  const otp = await boardingCode(bookingId);

  const verify = await server.api(`/bookings/${bookingId}/verify-boarding`, { method: 'POST', token: driverToken, body: { otp } });
  assert.equal(verify.status, 200, JSON.stringify(verify.json));
  assert.equal(verify.json.data.bookingStatus, 'ongoing');
  assert.equal(verify.json.data.otpVerified, true);

  // N32: the driver's manifest must show who has boarded (it used to report nobody).
  const manifest = await server.api(`/rides/${ride._id}/bookings`, { token: driverToken });
  assert.equal(manifest.status, 200, JSON.stringify(manifest.json));
  const row = manifest.json.data.bookings.find((b: any) => String(b._id) === String(bookingId));
  assert.equal(row?.OTPVerified, true, 'manifest shows the passenger as boarded');
  // The driver sees the passenger's name and whether the student ID was checked - nothing else
  // from the identity record (no roster id, reviewer or reason).
  assert.deepEqual(Object.keys(row.passengerId).sort(), ['_id', 'fullName', 'studentVerification']);
  assert.deepEqual(Object.keys(row.passengerId.studentVerification), ['status']);
  assert.equal(row?.otpVerified, true);
  // N63: a boarded passenger's pickup is no longer needed, so it is no longer sent.
  assert.equal(row?.pickupLocation, null, 'no pickup once the passenger is on board');

  assert.equal((await server.api(`/rides/${ride._id}/start`, { method: 'PATCH', token: driverToken, body: {} })).status, 200);
  assert.equal((await server.api(`/rides/${ride._id}/complete`, { method: 'PATCH', token: driverToken, body: {} })).status, 200);
  const again = await server.api(`/rides/${ride._id}/complete`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(again.status, 400, 'a completed ride cannot be completed twice');

  assert.equal((await M.Booking.findById(bookingId)).bookingStatus, 'completed');
  assert.equal(await M.GreenPoints.countDocuments({ userId: student._id, rideId: ride._id }), 1);
  assert.equal(await M.GreenPoints.countDocuments({ userId: driver._id, rideId: ride._id }), 1);
});

test('an unexpired boarding code cannot revive a cancelled booking', async () => {
  const { bookingId } = await bookedRide(minutesFromNow(40));
  const otp = await boardingCode(bookingId);

  const cancel = await server.api(`/bookings/${bookingId}/cancel`, { method: 'PATCH', token: studentToken, body: {} });
  assert.equal(cancel.status, 200, JSON.stringify(cancel.json));

  const verify = await server.api(`/bookings/${bookingId}/verify-boarding`, { method: 'POST', token: driverToken, body: { otp } });
  assert.equal(verify.status, 409, JSON.stringify(verify.json));
  const booking = await M.Booking.findById(bookingId);
  assert.equal(booking.bookingStatus, 'cancelled');
  assert.equal(booking.otpVerified, false);
});

test('resuming after a mid-trip arrival never expires a trip that is already under way', async () => {
  const { ride } = await bookedRide(minutesFromNow(10));
  const longAgo = new Date(Date.now() - 150 * 60_000); // past the 120-minute start window
  await M.Ride.updateOne(
    { _id: ride._id },
    { $set: { rideStatus: 'driver_arrived', departureTime: longAgo, startedAt: longAgo } },
  );
  const resume = await server.api(`/rides/${ride._id}/start`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(resume.status, 200, JSON.stringify(resume.json));
  assert.equal((await M.Ride.findById(ride._id)).rideStatus, 'ongoing');
});

test("a direct request records the passenger's own pickup and drop, and rejects off-route or reversed points", async () => {
  // Own segment: the stored pickup/drop are the passenger's, not the ride's endpoints.
  const ride = await publishRide(server, driverToken, vehicleId, minutesFromNow(60), 3, ISCON);
  const ok = await server.api(`/rides/${ride._id}/requests`, {
    method: 'POST',
    token: studentToken,
    body: { seatsRequested: 1, pickupPoint: MIDWAY, dropPoint: ISCON },
  });
  assert.equal(ok.status, 201, JSON.stringify(ok.json));
  assert.equal(ok.json.data.request.pickupPoint.address, MIDWAY.address);
  assert.deepEqual(ok.json.data.request.pickupPoint.location.coordinates, [MIDWAY.longitude, MIDWAY.latitude]);
  assert.equal(ok.json.data.request.dropPoint.address, ISCON.address);

  const reversedRide = await publishRide(server, driverToken, vehicleId, minutesFromNow(61), 3, ISCON);
  const reversed = await server.api(`/rides/${reversedRide._id}/requests`, {
    method: 'POST',
    token: studentToken,
    body: { seatsRequested: 1, pickupPoint: ISCON, dropPoint: MAIN_GATE },
  });
  assert.equal(reversed.status, 400, JSON.stringify(reversed.json));

  const offRoute = await server.api(`/rides/${reversedRide._id}/requests`, {
    method: 'POST',
    token: studentToken,
    body: { seatsRequested: 1, pickupPoint: MANINAGAR, dropPoint: ISCON },
  });
  assert.equal(offRoute.status, 400, JSON.stringify(offRoute.json));

  // Older clients that send no points keep the previous behaviour (the ride's own endpoints).
  const legacy = await server.api(`/rides/${reversedRide._id}/requests`, {
    method: 'POST',
    token: studentToken,
    body: { seatsRequested: 1 },
  });
  assert.equal(legacy.status, 201, JSON.stringify(legacy.json));
  assert.equal(legacy.json.data.request.pickupPoint.address, MAIN_GATE.address);

  // N63: once the driver accepts, the manifest carries this passenger's own pickup, not the ride's start.
  const acc = await server.api(`/ride-requests/${ok.json.data.request._id}/accept`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  const manifest = await server.api(`/rides/${ride._id}/bookings`, { token: driverToken });
  assert.equal(manifest.status, 200, JSON.stringify(manifest.json));
  const row = manifest.json.data.bookings.find((b: any) => String(b._id) === String(acc.json.data.booking._id));
  assert.equal(row?.pickupLocation?.address, MIDWAY.address, 'the driver gets the pickup the passenger chose');
  assert.deepEqual(row?.pickupLocation?.coordinates, [MIDWAY.longitude, MIDWAY.latitude]);
  assert.equal(row?.rideRequestId, undefined, 'the request id is not part of the manifest');
});
