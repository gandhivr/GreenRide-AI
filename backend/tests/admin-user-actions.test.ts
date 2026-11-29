import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { makeDriver, makeRide, makeBooking, makeSos, adminToken } from './admin-fixtures.js';

let server: TestServer;
let sys: { token: string; user: any };
let User: any, AuditLog: any, AdminService: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ User } = await import('../src/models/user.model.js'));
  ({ AuditLog } = await import('../src/models/auditLog.model.js'));
  ({ AdminService } = await import('../src/services/admin.service.js'));
  sys = await adminToken(server, 'system_admin');
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const detail = (id: string, token = sys.token) => server.api(`/admin/users/${id}`, { token });
const suspend = (id: string, token = sys.token, reason = 'Repeated policy violations') =>
  server.api(`/admin/users/${id}/suspend`, { method: 'POST', token, body: { reason } });
const reactivate = (id: string, token = sys.token, reason = 'Appeal accepted by review') =>
  server.api(`/admin/users/${id}/reactivate`, { method: 'POST', token, body: { reason } });

test('detail includes recent bookings, rides offered, sos, stats and audit trail', async () => {
  const driver = await makeDriver({ name: 'Detail Driver', docs: { licensePhotoFront: '/api/documents/serve?file=lic.jpg' } });
  const rider = await makeDriver({ name: 'Detail Rider', reg: null });
  for (let i = 0; i < 12; i++) await makeRide(driver, { departureOffsetMs: 3600000 + i * 1000 });
  const ride = await makeRide(driver);
  await makeBooking(ride, rider.user._id);
  await makeSos(rider.user._id, 'Feeling unsafe');
  await suspend(rider.user._id.toString());

  const asRider = await detail(rider.user._id.toString());
  assert.equal(asRider.status, 200);
  const d = asRider.json.data;
  assert.equal(d.user.email, rider.user.email);
  assert.equal(d.user.password, undefined);
  assert.equal(d.effectiveAdminRole, null);
  assert.deepEqual(d.stats, { bookings: 1, ridesOffered: 0, sos: 1 });
  assert.equal(d.recentBookings.length, 1);
  assert.equal(d.recentSos[0].emergencyMessage, 'Feeling unsafe');
  assert.equal(d.driverProfile?.userId, rider.user._id.toString());
  assert.equal(d.auditTrail[0].action, 'USER_SUSPENDED');
  assert.equal(d.auditTrail[0].reason, 'Repeated policy violations');

  const asDriver = (await detail(driver.user._id.toString())).json.data;
  assert.equal(asDriver.stats.ridesOffered, 13);
  assert.equal(asDriver.recentRidesOffered.length, 10);
  assert.equal(asDriver.vehicles.length, 1);
  assert.deepEqual(asDriver.documents.map((x: any) => x.file), ['lic.jpg']);

  const adm = (await detail(sys.user._id.toString())).json.data;
  assert.equal(adm.effectiveAdminRole, 'system_admin');
});

test('detail: unknown or malformed id is 404; read roles only', async () => {
  assert.equal((await detail('507f1f77bcf86cd799439011')).status, 404);
  assert.equal((await detail('nope')).status, 404);
  const student = await makeDriver({ reg: null });
  const { token } = await server.login(student.user.email, 'FixturePassword123!');
  assert.equal((await detail(sys.user._id.toString(), token)).status, 403);
  const safety = await adminToken(server, 'safety_operator');
  assert.equal((await detail(student.user._id.toString(), safety.token)).status, 200);
});

test('safety operator cannot suspend or block an admin; system admin can', async () => {
  const safety = await adminToken(server, 'safety_operator');
  const target = await adminToken(server, 'support_operator');
  const r = await suspend(target.user._id.toString(), safety.token);
  assert.equal(r.status, 403);
  assert.equal((await User.findById(target.user._id)).accountStatus, 'active');
  const blocked = await server.api(`/admin/users/${target.user._id}/block`, { method: 'POST', token: sys.token, body: { reason: 'Compromised account' } });
  assert.equal(blocked.status, 200);

  // safety operator may still suspend ordinary users
  const student = await makeDriver({ reg: null });
  assert.equal((await suspend(student.user._id.toString(), safety.token)).status, 200);
});

test('self-suspend is 400', async () => {
  const r = await suspend(sys.user._id.toString());
  assert.equal(r.status, 400);
});

test('the last active system admin cannot be suspended or blocked', async () => {
  const lone = await adminToken(server, 'system_admin');
  const staleActor = await adminToken(server, 'system_admin');
  // Leave `lone` as the only active system admin; the actor is a (stale-session) suspended one.
  await User.updateMany(
    { role: 'Admin', adminRole: 'system_admin', _id: { $ne: lone.user._id } },
    { accountStatus: 'suspended' }
  );
  await assert.rejects(
    AdminService.suspendUser(staleActor.user._id.toString(), lone.user._id.toString(), 'Attempted lockout'),
    (e: any) => e.statusCode >= 400 && e.statusCode < 500 && /last active/i.test(e.message)
  );
  await assert.rejects(
    AdminService.blockUser(staleActor.user._id.toString(), lone.user._id.toString(), 'Attempted lockout'),
    (e: any) => e.statusCode >= 400 && e.statusCode < 500 && /last active/i.test(e.message)
  );
  assert.equal((await User.findById(lone.user._id)).accountStatus, 'active');
  // restore the other system admins for the remaining tests
  await User.updateMany({ role: 'Admin', adminRole: 'system_admin' }, { accountStatus: 'active' });
});

test('a suspended user is locked out; reactivation is system-admin only and restores access', async () => {
  const student = await makeDriver({ reg: null });
  const id = student.user._id.toString();
  const { token } = await server.login(student.user.email, 'FixturePassword123!');
  assert.equal((await server.api('/auth/me', { token })).status, 200);

  assert.equal((await suspend(id)).status, 200);
  const after = await server.api('/auth/me', { token });
  assert.equal(after.status, 403);

  const safety = await adminToken(server, 'safety_operator');
  assert.equal((await reactivate(id, safety.token)).status, 403);
  assert.equal((await User.findById(id)).accountStatus, 'suspended');

  assert.equal((await reactivate(id)).status, 200);
  const relogin = await server.login(student.user.email, 'FixturePassword123!');
  assert.equal((await server.api('/auth/me', { token: relogin.token })).status, 200);
  const logs = await AuditLog.find({ targetId: id }).sort({ createdAt: 1 }).lean();
  assert.deepEqual(logs.map((l: any) => l.action), ['USER_SUSPENDED', 'USER_REACTIVATED']);
});
