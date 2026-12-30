import { TEST_ACCOUNTS, setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { MAIN_GATE, ISCON, geo, getVehicleId, istDate, publishRide, tomorrow } from './rides-fixtures.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// F7: a student's saved-ride alert must fire when a driver publishes a matching ride by hand,
// not only when the recurring generator creates one.

let server: TestServer;
let studentToken: string;
let driverToken: string;
let vehicleId: string;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  studentToken = (await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password)).token;
  driverToken = (await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password)).token;
  vehicleId = await getVehicleId(server, driverToken);
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function rideAlertsFor(rideId: string, waitMs: number): Promise<any[]> {
  const until = Date.now() + waitMs;
  for (;;) {
    const r = await server.api('/notifications?limit=50', { token: studentToken });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    // The alert links to the ride page, where the student can request a seat.
    const hits = (r.json.data.notifications as any[]).filter((n) => n.type === 'RIDE_ALERT' && n.actionUrl === `/student/ride/${rideId}`);
    if (hits.length || Date.now() >= until) return hits;
    await new Promise((res) => setTimeout(res, 150));
  }
}

test('F7: a manually published ride that matches a saved alert notifies the student once', async () => {
  const departure = tomorrow();
  const alert = await server.api('/commute/ride-alerts', {
    method: 'POST',
    token: studentToken,
    body: { name: 'Gate to Iscon', source: geo(MAIN_GATE), destination: geo(ISCON), departureDate: istDate(departure) },
  });
  assert.ok(alert.status >= 200 && alert.status < 300, JSON.stringify(alert.json));

  const ride = await publishRide(server, driverToken, vehicleId, departure);
  const hits = await rideAlertsFor(String(ride._id), 3000);
  assert.equal(hits.length, 1, 'exactly one alert notification for the manual ride');
  assert.doesNotMatch(hits[0].message, /Iscon|Gate|LJ/i, 'the alert text does not reveal the route');
});

test('F7: a manual ride to a different destination does not trigger the alert', async () => {
  const far = { address: 'Far away (synthetic)', latitude: 23.2156, longitude: 72.6369 };
  const ride = await publishRide(server, driverToken, vehicleId, tomorrow(27), 3, far);
  const hits = await rideAlertsFor(String(ride._id), 1500);
  assert.equal(hits.length, 0);
});
