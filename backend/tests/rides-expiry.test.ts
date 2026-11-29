import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide, geo, MAIN_GATE, ISCON } from './rides-fixtures.js';

let server: TestServer;
let driverToken: string;
let vehicleId: string;
let M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  vehicleId = await getVehicleId(server, driverToken);
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.RideStatus = (await import('../src/models/ride.model.js')).RideStatus;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.RideRequest = (await import('../src/models/rideRequest.model.js')).RideRequest;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  M.User = (await import('../src/models/user.model.js')).User;
  M.Cron = (await import('../src/services/rideCron.service.js')).RideCronService;
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function setup(minutesAgo: number) {
  const ride = await publishRide(server, driverToken, vehicleId);
  await M.Ride.updateOne({ _id: ride._id }, { $set: { departureTime: new Date(Date.now() - minutesAgo * 60000) } });
  const passenger = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
  const other = await M.User.findOne({ email: TEST_ACCOUNTS.testStudent.email });
  const driver = await M.User.findOne({ email: TEST_ACCOUNTS.driver.email });
  const booking = await M.Booking.create({
    rideId: ride._id, passengerId: passenger._id, driverId: driver._id, seatsBooked: 1, bookingStatus: 'confirmed',
  });
  const request = await M.RideRequest.create({
    rideId: ride._id, passengerId: other._id, pickupPoint: geo(MAIN_GATE), dropPoint: geo(ISCON),
    seatsRequested: 1, requestStatus: 'pending',
  });
  return { ride, passenger, other, booking, request };
}

test('a ride inside the grace window is untouched', async () => {
  const f = await setup(30);
  const n = await M.Cron.autoExpireOutdatedRides(120);
  assert.equal(n, 0);
  assert.equal((await M.Ride.findById(f.ride._id)).rideStatus, 'upcoming');
  assert.equal((await M.Booking.findById(f.booking._id)).bookingStatus, 'confirmed');
  assert.equal((await M.RideRequest.findById(f.request._id)).requestStatus, 'pending');

  // Past the grace window it is expired together with its bookings and requests.
  const before1 = await M.Notification.countDocuments({ userId: { $in: [f.passenger._id, f.other._id] } });
  const expired = await M.Cron.autoExpireOutdatedRides(0);
  assert.equal(expired, 1);
  assert.equal((await M.Ride.findById(f.ride._id)).rideStatus, 'expired');
  const booking = await M.Booking.findById(f.booking._id);
  assert.equal(booking.bookingStatus, 'cancelled');
  assert.equal(booking.cancellationReason, 'ride_expired');
  assert.equal((await M.RideRequest.findById(f.request._id)).requestStatus, 'expired');
  for (const u of [f.passenger, f.other]) {
    assert.ok(await M.Notification.findOne({ userId: u._id, createdAt: { $gte: new Date(Date.now() - 60000) }, 'metadata.rideId': new (await import('mongoose')).default.Types.ObjectId(f.ride._id) }), 'passenger notified');
  }
  assert.equal(await M.Notification.countDocuments({ userId: { $in: [f.passenger._id, f.other._id] } }), before1 + 2);

  // Idempotent: nothing left to expire.
  assert.equal(await M.Cron.autoExpireOutdatedRides(0), 0);
  assert.equal(await M.Notification.countDocuments({ userId: { $in: [f.passenger._id, f.other._id] } }), before1 + 2);
});

test('default grace of 0 expires a past ride (phase3a script contract)', async () => {
  const f = await setup(5);
  const n = await M.Cron.autoExpireOutdatedRides();
  assert.ok(n >= 1);
  assert.equal((await M.Ride.findById(f.ride._id)).rideStatus, 'expired');
});

test('legacy: an already-EXPIRED ride still holding open dependents is cleaned up once, idempotently', async () => {
  const f = await setup(30);
  await M.Ride.updateOne({ _id: f.ride._id }, { $set: { rideStatus: 'expired' } }); // expired before the cleanup existed
  const notes = () => M.Notification.countDocuments({ userId: { $in: [f.passenger._id, f.other._id] } });
  const before1 = await notes();

  const expiredNow = await M.Cron.autoExpireOutdatedRides(120);
  assert.equal(expiredNow, 0, 'no ride newly expired');
  const booking = await M.Booking.findById(f.booking._id);
  assert.equal(booking.bookingStatus, 'cancelled');
  assert.equal(booking.cancellationReason, 'ride_expired');
  assert.equal((await M.RideRequest.findById(f.request._id)).requestStatus, 'expired');
  assert.equal(await notes(), before1 + 2);

  await M.Cron.autoExpireOutdatedRides(120);
  assert.equal(await notes(), before1 + 2, 'second run notifies nobody again');
  assert.equal((await M.Booking.findById(f.booking._id)).bookingStatus, 'cancelled');
});
