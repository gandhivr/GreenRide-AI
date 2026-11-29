import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide } from './rides-fixtures.js';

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
