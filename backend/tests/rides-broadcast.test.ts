import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { MAIN_GATE, ISCON, geo, getVehicleId, publishRide, tomorrow, istDate } from './rides-fixtures.js';

let server: TestServer;
let studentToken: string;
let driverToken: string;
let vehicleId: string;
let driverUser: any;
let RideRequest: any, RecurringTemplate: any, Ride: any, DriverProfile: any, User: any, Notification: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  vehicleId = await getVehicleId(server, driverToken);
  ({ RideRequest } = await import('../src/models/rideRequest.model.js'));
  ({ RecurringTemplate } = await import('../src/models/recurringTemplate.model.js'));
  ({ Ride } = await import('../src/models/ride.model.js'));
  ({ DriverProfile } = await import('../src/models/driverProfile.model.js'));
  ({ User } = await import('../src/models/user.model.js'));
  ({ Notification } = await import('../src/models/notification.model.js'));
  driverUser = await User.findOne({ email: TEST_ACCOUNTS.driver.email });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

beforeEach(async () => {
  await RideRequest.deleteMany({});
  await RecurringTemplate.deleteMany({});
  await Ride.deleteMany({});
});

/** HH:mm of an instant in IST (Asia/Kolkata, UTC+5:30). */
function istHHmm(d: Date, offsetMin = 0): string {
  const t = new Date(d.getTime() + 330 * 60 * 1000 + offsetMin * 60 * 1000);
  return t.toISOString().slice(11, 16);
}

const broadcastBody = (depart = tomorrow()) => ({
  pickupPoint: MAIN_GATE,
  dropPoint: ISCON,
  seatsRequested: 1,
  departureTime: depart.toISOString(),
  departureDate: istDate(depart),
});

async function addTemplate(over: Record<string, any> = {}) {
  const profile = await DriverProfile.findOne({ userId: driverUser._id });
  return RecurringTemplate.create({
    driverId: driverUser._id,
    driverProfileId: profile._id,
    vehicleId,
    name: 'Daily commute',
    source: geo(MAIN_GATE),
    destination: geo(ISCON),
    daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
    departureTime: istHHmm(tomorrow()),
    availableSeats: 3,
    startDate: new Date(Date.now() - 86400000),
    endDate: new Date(Date.now() + 30 * 86400000),
    ...over,
  });
}

test('(a) no rides but a verified driver with an active recurring template on the corridor is notified', async () => {
  await addTemplate();
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
  const doc = await RideRequest.findOne({ requestStatus: 'broadcasting' });
  assert.ok(doc, 'broadcasting request exists');
  assert.deepEqual(doc.eligibleDrivers.map(String), [String(driverUser._id)]);
  assert.equal(doc.candidateRides.length, 0);
  const note = await Notification.findOne({ userId: driverUser._id, type: 'RIDE_REQUEST_RECEIVED' });
  assert.ok(note, 'driver was notified');
});

test('(a2) reverse-direction template (evening trip) also matches', async () => {
  await addTemplate({ source: geo(ISCON), destination: geo(MAIN_GATE) });
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
});

test('(a3) paused template or far-away template does not match', async () => {
  await addTemplate({ status: 'PAUSED' });
  await addTemplate({
    source: geo({ address: 'Somewhere far', latitude: 23.2, longitude: 72.7 }),
    destination: geo(ISCON),
  });
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.equal(r.status, 404);
});

test('(b) no rides and no matching drivers gives a friendly 404', async () => {
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.equal(r.status, 404);
  assert.match(String(r.json?.message), /No nearby eligible drivers/i);
  assert.equal(await RideRequest.countDocuments({}), 0);
});

test('(c) existing behaviour: a published matching ride still succeeds', async () => {
  const ride = await publishRide(server, driverToken, vehicleId);
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
  const doc = await RideRequest.findOne({ requestStatus: 'broadcasting' });
  assert.deepEqual(doc.eligibleDrivers.map(String), [String(driverUser._id)]);
  assert.deepEqual(doc.candidateRides.map(String), [String(ride._id)]);
});

test('(d) a driver without any ride cannot accept a template-based broadcast: clear 4xx, no crash', async () => {
  await addTemplate();
  const b = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  const id = b.json?.data?.request?._id;
  assert.ok(id, JSON.stringify(b.json));
  const doc = await RideRequest.findById(id);
  assert.ok(doc);
  const acc = await server.api(`/ride-requests/${id}/accept`, { method: 'PATCH', token: driverToken, body: {} });
  assert.ok(acc.status >= 400 && acc.status < 500, `status ${acc.status} ${JSON.stringify(acc.json)}`);
  assert.match(String(acc.json?.message), /Publish a ride for this route first/);
  assert.equal((await RideRequest.findById(id)).requestStatus, 'broadcasting');
});

test('(e) template that only starts next month is not notified', async () => {
  await addTemplate({ startDate: new Date(Date.now() + 30 * 86400000), endDate: new Date(Date.now() + 90 * 86400000) });
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.equal(r.status, 404, JSON.stringify(r.json));
});

test('(f) template time of day must be within 90 minutes of the request (return time also counts)', async () => {
  const depart = tomorrow();
  // Far from the requested time, no return time: not notified.
  await addTemplate({ departureTime: istHHmm(depart, 6 * 60) });
  let r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.equal(r.status, 404, JSON.stringify(r.json));

  // Just outside the window.
  await RecurringTemplate.deleteMany({});
  await addTemplate({ departureTime: istHHmm(depart, 100) });
  r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.equal(r.status, 404, JSON.stringify(r.json));

  // Return time matches even though the outbound time does not.
  await RecurringTemplate.deleteMany({});
  await addTemplate({ departureTime: istHHmm(depart, 6 * 60), returnDepartureTime: istHHmm(depart, -60), commuteType: 'both' });
  r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.ok(r.status === 200 || r.status === 201, `return time: ${r.status} ${JSON.stringify(r.json)}`);

  // Inside the window.
  await RecurringTemplate.deleteMany({});
  await RideRequest.deleteMany({});
  await addTemplate({ departureTime: istHHmm(depart, 80) });
  r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.ok(r.status === 200 || r.status === 201, `in window: ${r.status} ${JSON.stringify(r.json)}`);
});
