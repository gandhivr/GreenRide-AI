import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide, tomorrow, MAIN_GATE, ISCON } from './rides-fixtures.js';
import { makeBooking } from './admin-fixtures.js';

let server: TestServer;
let driverToken: string;
let studentToken: string;
let otherToken: string;
let ride: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  ({ token: otherToken } = await server.login(TEST_ACCOUNTS.testStudent.email, TEST_ACCOUNTS.testStudent.password));
  ride = await publishRide(server, driverToken, await getVehicleId(server, driverToken));
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test('passenger with a pending request gets a minimal awaiting_driver payload (200)', async () => {
  const req = await server.api(`/rides/${ride._id}/requests`, { method: 'POST', token: studentToken, body: { seatsRequested: 1 } });
  assert.equal(req.status, 201, JSON.stringify(req.json));

  const r = await server.api(`/rides/${ride._id}/location`, { token: studentToken });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const data = r.json.data;
  assert.equal(data.status, 'awaiting_driver');
  assert.equal(data.trackingActive, false);
  assert.ok(data.driver?.firstName, 'driver first name present');
  assert.ok(data.ride?.source && data.ride?.destination && data.ride?.departureTime);
  const raw = JSON.stringify(data);
  assert.doesNotMatch(raw, /latitude|longitude|phone|plate|licen[sc]e|currentLocation/i);
  assert.equal(data.location ?? null, null);
});

test('an unrelated student is still forbidden', async () => {
  const r = await server.api(`/rides/${ride._id}/location`, { token: otherToken });
  assert.equal(r.status, 403, JSON.stringify(r.json));
});

// ---- a booking that has ended (completed, not boarded, cancelled) ----
const DRIVER_PHONE = '9000000077';
const DRIVER_IMAGE = '/synthetic/driver-face.jpg';
let hoursAhead = 30;

/** A ride of the driver with a running booking of the other student, and a known driver position. */
async function rideWithBooking() {
  const { User } = await import('../src/models/user.model.js');
  const { Ride } = await import('../src/models/ride.model.js');
  const driver: any = await User.findOneAndUpdate({ email: TEST_ACCOUNTS.driver.email }, { $set: { phone: DRIVER_PHONE, profileImage: DRIVER_IMAGE } }, { new: true });
  const passenger: any = await User.findOne({ email: TEST_ACCOUNTS.testStudent.email });
  const published = await publishRide(server, driverToken, await getVehicleId(server, driverToken), tomorrow((hoursAhead += 5)));
  const booking: any = await makeBooking(await Ride.findById(published._id), passenger._id);
  const setRide = (rideStatus: string) =>
    Ride.updateOne(
      { _id: published._id },
      {
        $set: {
          rideStatus,
          currentLocation: { address: '', location: { type: 'Point', coordinates: [72.51234, 23.04321] } },
          locationCapturedAt: new Date(),
          locationUpdatedAt: new Date(),
        },
      }
    );
  return { rideId: String(published._id), driver, passenger, booking, setRide };
}

/** The whole answer for an ended booking: what happened, and nothing to follow or contact the driver with. */
async function assertEnded(rideId: string, driver: any, rideStatus: string, bookingStatus: string) {
  const r = await server.api(`/rides/${rideId}/location`, { token: otherToken });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const { route, message, ...rest } = r.json.data;
  assert.deepEqual(rest, {
    rideId,
    rideStatus,
    bookingStatus,
    trackingActive: false,
    location: null,
    isStale: true,
    driver: { _id: String(driver._id), fullName: driver.fullName },
  });
  assert.equal(route.source.address, MAIN_GATE.address);
  assert.equal(route.destination.address, ISCON.address);
  assert.ok(route.departureTime);
  assert.match(message, /Live tracking is inactive/);
  assert.doesNotMatch(message, /_|status/i, 'plain words');
  const raw = JSON.stringify(r.json);
  assert.doesNotMatch(raw, /coordinates|latitude|longitude|currentLocation|phone|image/i);
  for (const secret of [DRIVER_PHONE, DRIVER_IMAGE, '72.51234', '23.04321']) assert.ok(!raw.includes(secret), `${secret} is not in the answer`);
  return message as string;
}

test('a finished trip: the passenger is told how it ended (completed, or not marked on board)', async () => {
  const messages: string[] = [];
  for (const status of ['completed', 'no_show']) {
    const t = await rideWithBooking();
    await t.setRide('completed');
    await t.booking.updateOne({ $set: { bookingStatus: status } });
    messages.push(await assertEnded(t.rideId, t.driver, 'completed', status));
  }
  assert.notEqual(messages[0], messages[1], 'the two endings read differently');
});

test('cancelled by the driver: the passenger is told, without an error', async () => {
  const { RideExecutionService } = await import('../src/services/rideExecution.service.js');
  const t = await rideWithBooking();
  await RideExecutionService.cancelDriverRide(String(t.driver._id), t.rideId);
  await assertEnded(t.rideId, t.driver, 'cancelled', 'cancelled');
});

test('cancelled by the passenger: the driver cannot be followed while the ride is live', async () => {
  const { RideExecutionService } = await import('../src/services/rideExecution.service.js');
  const t = await rideWithBooking();
  await RideExecutionService.cancelPassengerBooking(String(t.passenger._id), String(t.booking._id));
  await t.setRide('ongoing');
  await assertEnded(t.rideId, t.driver, 'ongoing', 'cancelled');
});

test('a running booking gets the live position and its booking status; the driver gets no booking status', async () => {
  const t = await rideWithBooking();
  await t.setRide('ongoing');
  for (const status of ['confirmed', 'ongoing']) {
    await t.booking.updateOne({ $set: { bookingStatus: status } });
    const r = await server.api(`/rides/${t.rideId}/location`, { token: otherToken });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.data.bookingStatus, status);
    assert.equal(r.json.data.trackingActive, true);
    assert.equal(r.json.data.location.latitude, 23.04321);
    assert.equal(r.json.data.driver.phone, DRIVER_PHONE);
  }
  const own = await server.api(`/rides/${t.rideId}/location`, { token: driverToken });
  assert.equal(own.status, 200, JSON.stringify(own.json));
  assert.equal('bookingStatus' in own.json.data, false);
});

test('a declined or cancelled request without a booking stays forbidden', async () => {
  const { RideRequest } = await import('../src/models/rideRequest.model.js');
  for (const requestStatus of ['rejected', 'cancelled']) {
    await RideRequest.updateOne({ rideId: ride._id }, { $set: { requestStatus } });
    assert.equal(await RideRequest.countDocuments({ rideId: ride._id, requestStatus }), 1);
    const r = await server.api(`/rides/${ride._id}/location`, { token: studentToken });
    assert.equal(r.status, 403, JSON.stringify(r.json));
    assert.equal(r.json.message, 'You are not authorized to view tracking for this ride');
  }
});
