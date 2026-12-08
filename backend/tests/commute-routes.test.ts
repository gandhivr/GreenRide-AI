import { TEST_ACCOUNTS, setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let server: TestServer;
let token: string;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  token = (await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password)).token;
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test('GET /api/commute/profile exists and returns an empty profile before setup', async () => {
  const r = await server.api('/commute/profile', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.profile, null);
});

test('GET /api/rides/vehicles lists the approved vehicle', async () => {
  const r = await server.api('/rides/vehicles', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(Array.isArray(r.json.data.vehicles));
  assert.ok(r.json.data.vehicles.length >= 1);
});

test('driver can save the regular commute routine exactly as the form sends it, then read it back', async () => {
  const veh = await server.api('/rides/vehicles', { token });
  const vehicleId = veh.json.data.vehicles[0]._id;
  const payload = {
    homeAddress: 'Bapunagar, Ahmedabad',
    homeLat: 23.0378,
    homeLng: 72.6322,
    // M5 (N19): the form now sends the chosen gate and its coordinates from GET /api/geo/campus. The old
    // payload (72.4862) was 0.27 km from the gate the server used - the mismatch this milestone removes.
    collegeAddress: 'LJ Campus Main Gate',
    collegeLat: 22.9975,
    collegeLng: 72.4888,
    collegeGateId: 'lj-main-gate',
    morningDepartureTime: '08:00',
    eveningReturnTime: '16:30',
    activeDays: [1, 2, 3, 4, 5],
    availableSeats: 2,
    vehicleId,
    maxPickupRadiusMeters: 2000,
    maxRouteDeviationKm: 3,
    preferredPickupAreas: ['Bapunagar', 'Iscon'],
  };
  const save = await server.api('/commute/profile', { method: 'POST', token, body: payload });
  assert.ok(save.status >= 200 && save.status < 300, JSON.stringify(save.json));

  const get = await server.api('/commute/profile', { token });
  assert.equal(get.status, 200);
  assert.equal(get.json.data.profile.homeLocation.address, 'Bapunagar, Ahmedabad');
  assert.equal(get.json.data.profile.morningDepartureTime, '08:00');

  const tpl = await server.api('/commute/recurring-templates', { token });
  assert.equal(tpl.status, 200, JSON.stringify(tpl.json));
});
