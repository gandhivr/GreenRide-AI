import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { makeDriver, makeRide, makeBooking, adminToken } from './admin-fixtures.js';

/**
 * College decision (9 Dec 2026): SOS is not part of GreenRide. Nobody at the college watches for alerts
 * around the clock, an alert nobody answers is worse than none, and an accidental tap could lead staff
 * to act when nothing is wrong. So SOS is off unless `SOS_ENABLED=true` is set on purpose. In an
 * emergency the app only offers the phone's own call to 112, which sends nothing to the college.
 */
// Pinned to '' (not deleted) so a developer's backend/.env can never switch SOS back on here: dotenv never
// overrides a key that is already set (same reason as the keys pinned in helpers.ts).
process.env.SOS_ENABLED = '';

let server: TestServer;
let studentToken: string;
let systemAdmin: { token: string; user: any };
let safetyOperator: { token: string; user: any };
let ride: any;
let M: { SOS: any; Notification: any; User: any };

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  systemAdmin = await adminToken(server, 'system_admin');
  safetyOperator = await adminToken(server, 'safety_operator');
  M = {
    SOS: (await import('../src/models/sos.model.js')).SOS,
    Notification: (await import('../src/models/notification.model.js')).Notification,
    User: (await import('../src/models/user.model.js')).User,
  };
  const driver = await makeDriver();
  ride = await makeRide(driver);
  const student = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
  await makeBooking(ride, student._id);
});

after(async () => {
  process.env.SOS_ENABLED = '';
  await server.close();
  await disconnectDb();
});

const someId = '64b000000000000000000001';

function assertRemoved(r: { status: number; json: any }, label: string) {
  assert.equal(r.status, 410, `${label}: ${JSON.stringify(r.json)}`);
  assert.equal(r.json?.code, 'SOS_REMOVED', `${label}: code`);
  assert.match(String(r.json?.message), /112/, `${label}: points to 112`);
}

test('every SOS endpoint answers 410 SOS_REMOVED, signed in or not', async () => {
  const calls: Array<[string, string]> = [
    ['POST', '/sos'],
    ['POST', `/rides/${ride._id}/sos`],
    ['GET', '/sos/mine'],
    ['GET', '/sos/active'],
    ['GET', `/sos/${someId}`],
    ['PATCH', `/sos/${someId}/acknowledge`],
    ['PATCH', `/sos/${someId}/resolve`],
  ];
  for (const [method, path] of calls) {
    for (const [who, token] of [
      ['anonymous', undefined],
      ['student', studentToken],
      ['system admin', systemAdmin.token],
      ['safety operator', safetyOperator.token],
    ] as const) {
      const body = method === 'GET' ? undefined : { emergencyType: 'other', resolutionNotes: 'synthetic test notes' };
      const r = await server.api(path, { method, token, body });
      assertRemoved(r, `${who} ${method} ${path}`);
    }
  }
});

test('a refused SOS stores nothing and notifies nobody', async () => {
  const before = { sos: await M.SOS.countDocuments(), alerts: await M.Notification.countDocuments({ type: 'ADMIN_SOS_ALERT' }) };
  await server.api('/sos', { method: 'POST', token: studentToken, body: { emergencyType: 'harassment' } });
  await server.api(`/rides/${ride._id}/sos`, { method: 'POST', token: studentToken, body: { emergencyType: 'other' } });
  assert.equal(await M.SOS.countDocuments(), before.sos, 'no SOS record');
  assert.equal(await M.Notification.countDocuments({ type: 'ADMIN_SOS_ALERT' }), before.alerts, 'no admin alert');
});

test('an SOS record left over from before no longer opens a ride\'s private messages to admins', async () => {
  const student = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
  await M.SOS.create({ userId: student._id, rideId: ride._id, emergencyMessage: 'synthetic', emergencyStatus: 'triggered' });

  for (const [who, admin] of [['system admin', systemAdmin], ['safety operator', safetyOperator]] as const) {
    const r = await server.api(`/rides/${ride._id}/messages`, { token: admin.token });
    assert.equal(r.status, 403, `${who}: ${JSON.stringify(r.json)}`);
    assert.doesNotMatch(String(r.json?.message), /SOS/i, `${who}: the refusal does not mention SOS`);
  }

  // The live chat (socket join_room) uses the same check.
  const { SosService } = await import('../src/services/sos.service.js');
  const sysUser = await M.User.findById(systemAdmin.user._id);
  const safetyUser = await M.User.findById(safetyOperator.user._id);
  assert.equal(await SosService.adminIncidentChatAccess(sysUser, String(ride._id)), 'none');
  assert.equal(await SosService.adminIncidentChatAccess(safetyUser, String(ride._id)), 'none');
});

test('the switch is real: SOS_ENABLED=true brings SOS back (for a later decision by the college)', async () => {
  process.env.SOS_ENABLED = 'true';
  try {
    const r = await server.api('/sos/mine', { token: studentToken });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  } finally {
    process.env.SOS_ENABLED = '';
  }
  const off = await server.api('/sos/mine', { token: studentToken });
  assertRemoved(off, 'after switching back off');
});
