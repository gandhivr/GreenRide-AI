import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// SOS is switched off by default (college decision, 9 Dec 2026). These tests check the SOS code itself,
// so they switch it on; tests/sos-disabled.test.ts covers the default.
process.env.SOS_ENABLED = 'true';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';

let server: TestServer;
let studentToken: string;
let otherStudentToken: string;
let adminToken: string;
let firstIncidentId: string;

const GPS = { latitude: 22.9975, longitude: 72.4888, accuracyMeters: 12 };

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  ({ token: otherStudentToken } = await server.login(TEST_ACCOUNTS.testStudent.email, TEST_ACCOUNTS.testStudent.password));
  ({ token: adminToken } = await server.login(TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password));
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test('a student with no ride can raise an SOS and it is stored on the server', async () => {
  const r = await server.api('/sos', { method: 'POST', token: studentToken, body: { emergencyType: 'harassment', ...GPS } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const incident = r.json.data.incident;
  assert.equal(r.json.data.isDuplicate, false);
  assert.equal(incident.rideId ?? null, null);
  assert.equal(incident.emergencyType, 'harassment');
  assert.equal(incident.emergencyStatus, 'triggered');
  assert.deepEqual(incident.currentLocation.location.coordinates, [GPS.longitude, GPS.latitude]);
  assert.equal(incident.accuracyMeters, GPS.accuracyMeters);
  firstIncidentId = incident._id;
});

test('a repeat tap returns the same active incident instead of creating another', async () => {
  const r = await server.api('/sos', { method: 'POST', token: studentToken, body: { emergencyType: 'other' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.isDuplicate, true);
  assert.equal(r.json.data.incident._id, firstIncidentId);
});

test('safety admins see the standalone incident and are notified', async () => {
  const active = await server.api('/sos/active', { token: adminToken });
  assert.equal(active.status, 200, JSON.stringify(active.json));
  const found = active.json.data.incidents.find((i: any) => i._id === firstIncidentId);
  assert.ok(found, 'standalone incident listed for admins');
  assert.equal(found.rideId ?? null, null);
  assert.ok(found.userId?.fullName, 'reporter identity populated');

  const notes = await server.api('/notifications?limit=50', { token: adminToken });
  assert.equal(notes.status, 200, JSON.stringify(notes.json));
  const raw = JSON.stringify(notes.json);
  assert.match(raw, /ADMIN_SOS_ALERT/);
  assert.match(raw, /no ride attached/);
});

test('an SOS without GPS is still accepted, with no made-up location', async () => {
  const r = await server.api('/sos', { method: 'POST', token: otherStudentToken, body: { emergencyType: 'medical' } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.data.incident.currentLocation ?? null, null);
});

test('latitude without longitude is rejected', async () => {
  const r = await server.api('/sos', { method: 'POST', token: studentToken, body: { latitude: 22.99 } });
  assert.equal(r.status, 400, JSON.stringify(r.json));
});

test('login is required, and admins cannot raise a personal SOS', async () => {
  const anon = await server.api('/sos', { method: 'POST', body: { emergencyType: 'other' } });
  assert.equal(anon.status, 401, JSON.stringify(anon.json));

  const admin = await server.api('/sos', { method: 'POST', token: adminToken, body: { emergencyType: 'other' } });
  assert.equal(admin.status, 403, JSON.stringify(admin.json));
});

test('once resolved, the student can raise a new SOS', async () => {
  const resolved = await server.api(`/sos/${firstIncidentId}/resolve`, {
    method: 'PATCH',
    token: adminToken,
    body: { resolutionNotes: 'Security reached the student.' },
  });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.json));

  const again = await server.api('/sos', { method: 'POST', token: studentToken, body: { emergencyType: 'other' } });
  assert.equal(again.status, 201, JSON.stringify(again.json));
  assert.notEqual(again.json.data.incident._id, firstIncidentId);
});
