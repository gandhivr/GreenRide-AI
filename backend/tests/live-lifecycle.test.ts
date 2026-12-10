/**
 * M6 6g: an account or driver decision ends the driver's live session at once (no new offers), while
 * passengers who already booked keep their booking and the ride (they can still track it and the
 * reviewers deal with it). The open offer, if any, is withdrawn so the request moves on.
 */
import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, type TestServer } from './helpers.js';
import { makeLiveDriver, makePassenger, onlineAt, rideNow, offersFor, accept, H } from './live-fixtures.js';

process.env.LIVE_COMMUTE_ENABLED = 'true';

let server: TestServer;
const M: Record<string, any> = {};
let adminId = '';

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.RideRequest = (await import('../src/models/rideRequest.model.js')).RideRequest;
  M.Admin = (await import('../src/services/admin.service.js')).AdminService;
  M.Review = (await import('../src/services/driverVerification.service.js')).DriverVerificationService;
  for (const m of Object.values(mongoose.models)) {
    await m.syncIndexes().catch(() => undefined);
  }
  adminId = String((await M.User.findOne({ email: TEST_ACCOUNTS.admin.email }))._id);
});

after(async () => {
  await server.close();
  await disconnectDb();
});

beforeEach(async () => {
  await mongoose.connection.collection('commutesessions').updateMany({ status: 'online' }, { $set: { status: 'ended', endReason: 'driver_offline' } }).catch(() => undefined);
  await mongoose.connection.collection('riderequests').updateMany({ mode: 'live', requestStatus: 'broadcasting' }, { $set: { requestStatus: 'cancelled' } }).catch(() => undefined);
});

const sessionOf = (driverId: unknown) => mongoose.connection.collection('commutesessions').findOne({ driverId }, { sort: { createdAt: -1 } });

/** A driver online at H with one booked passenger (via a live offer and accept). */
async function bookedLiveRide() {
  const d = await makeLiveDriver(server);
  await onlineAt(server, d.token, H);
  const p = await makePassenger(server);
  const req = await rideNow(server, p.token);
  assert.equal(req.status, 201, JSON.stringify(req.json));
  const [offer] = await offersFor(server, d.token);
  const acc = await accept(server, d.token, offer.requestId, offer.offerId);
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  return { d, p, rideId: acc.json.data.booking.rideId as string, bookingId: acc.json.data.booking.id as string };
}

test('6g: suspending a driver ends their live session; the booked passenger keeps the booking and the ride', async () => {
  const { d, rideId, bookingId } = await bookedLiveRide();
  try {
    await M.Admin.suspendUser(adminId, String(d.user._id), 'Synthetic test suspension');
    const s = await sessionOf(d.user._id);
    assert.equal(s?.status, 'ended');
    assert.equal(s?.endReason, 'suspended');
    assert.equal((await M.Booking.findById(bookingId)).bookingStatus, 'confirmed', 'the booking stays');
    assert.notEqual((await M.Ride.findById(rideId)).rideStatus, 'cancelled', 'the booked ride stays');
  } finally {
    await M.Admin.reactivateUser(adminId, String(d.user._id), 'Synthetic test cleanup');
  }
});

test('6g: blocking a driver with an open offer ends the session and withdraws the offer, so the request moves on', async () => {
  const d1 = await makeLiveDriver(server);
  await onlineAt(server, d1.token, H);
  const p = await makePassenger(server);
  const req = await rideNow(server, p.token);
  assert.equal(req.status, 201, JSON.stringify(req.json));
  const [offer] = await offersFor(server, d1.token);
  try {
    await M.Admin.blockUser(adminId, String(d1.user._id), 'Synthetic test block');
    const s = await sessionOf(d1.user._id);
    assert.equal(s?.status, 'ended');
    assert.equal(s?.endReason, 'suspended');
    const r = await M.RideRequest.findById(offer.requestId).lean();
    const o = r.offers.find((x: any) => String(x._id) === offer.offerId);
    assert.equal(o.status, 'withdrawn');
    const ride = await M.Ride.findById(s?.rideId);
    assert.equal(ride.rideStatus, 'cancelled', 'the unbooked live ride is removed');
  } finally {
    await M.Admin.reactivateUser(adminId, String(d1.user._id), 'Synthetic test cleanup');
  }
});

test('6g: revoking driver eligibility ends the live session (driver_revoked); booked passengers keep the ride', async () => {
  const { d, rideId, bookingId } = await bookedLiveRide();
  await M.Admin.revokeDriverEligibility(adminId, String(d.user._id), 'Synthetic test revocation');
  const s = await sessionOf(d.user._id);
  assert.equal(s?.status, 'ended');
  assert.equal(s?.endReason, 'driver_revoked');
  assert.equal((await M.Booking.findById(bookingId)).bookingStatus, 'confirmed');
  assert.notEqual((await M.Ride.findById(rideId)).rideStatus, 'cancelled');
});

test("6g: a reviewer's reject (driver and vehicle) ends the live session (driver_revoked)", async () => {
  const d = await makeLiveDriver(server);
  await onlineAt(server, d.token, H);
  await M.Review.reviewDriverVerification(String(d.profile._id), adminId, 'reject', 'Synthetic test reject');
  const s = await sessionOf(d.user._id);
  assert.equal(s?.status, 'ended');
  assert.equal(s?.endReason, 'driver_revoked');
  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session, null, 'the driver sees they are offline');
});
