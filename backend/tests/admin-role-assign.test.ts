import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

let server: TestServer;
let User: any, AuditLog: any, AdminService: any;
let sys: { token: string; user: any };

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

const setRole = (id: string, adminRole: string, reason: any, token = sys.token) =>
  server.api(`/admin/users/${id}/role`, { method: 'POST', token, body: { adminRole, reason } });

test('reason of at least 5 characters is required', async () => {
  const { user } = await adminToken(server, 'support_operator');
  assert.equal((await setRole(user._id.toString(), 'safety_operator', '')).status, 400);
  assert.equal((await setRole(user._id.toString(), 'safety_operator', 'abc')).status, 400);
  assert.equal((await setRole(user._id.toString(), 'safety_operator', undefined)).status, 400);
  assert.equal((await User.findById(user._id)).adminRole, 'support_operator');
});

test('self-demotion is refused', async () => {
  const r = await setRole(sys.user._id.toString(), 'support_operator', 'Trying to step down');
  assert.equal(r.status, 400);
  assert.equal((await User.findById(sys.user._id)).adminRole, 'system_admin');
});

test('the last active system admin cannot be demoted', async () => {
  const { user: lone } = await adminToken(server, 'system_admin');
  await User.updateMany({ role: 'Admin', adminRole: 'system_admin', _id: { $ne: lone._id } }, { $set: { accountStatus: 'suspended' } });
  await assert.rejects(
    () => AdminService.setAdminRole(sys.user._id.toString(), lone._id.toString(), 'support_operator', 'Demote the last one'),
    (e: any) => e.statusCode === 409,
  );
  assert.equal((await User.findById(lone._id)).adminRole, 'system_admin');
  await User.updateMany({ role: 'Admin', adminRole: 'system_admin' }, { $set: { accountStatus: 'active' } });
});

test('a valid change succeeds and is audited with the reason', async () => {
  const { user } = await adminToken(server, 'support_operator');
  const r = await setRole(user._id.toString(), 'safety_operator', 'Promoted for night shift');
  assert.equal(r.status, 200);
  const row = await AuditLog.findOne({ action: 'ADMIN_ROLE_UPDATED', targetId: user._id.toString() });
  assert.equal(row.reason, 'Promoted for night shift');
  assert.equal(row.metadata.newRole, 'safety_operator');

  const { user: other } = await adminToken(server, 'system_admin');
  const demote = await setRole(other._id.toString(), 'support_operator', 'Rotation ended');
  assert.equal(demote.status, 200, 'demoting one of several active system admins is allowed');
});
