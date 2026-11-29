import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, type TestServer } from './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let server: TestServer;
before(async () => { await setupTestDb(); server = await startTestServer(); });
after(async () => { await server.close(); await disconnectDb(); });

test('effectiveAdminRole util: admin null -> support_operator, non-admin -> undefined', async () => {
  const { effectiveAdminRole } = await import('../src/utils/adminRole.util.js');
  assert.equal(effectiveAdminRole({ role: 'Admin', adminRole: 'system_admin' } as any), 'system_admin');
  assert.equal(effectiveAdminRole({ role: 'Admin', adminRole: null } as any), 'support_operator');
  assert.equal(effectiveAdminRole({ role: 'Admin' } as any), 'support_operator');
  assert.equal(effectiveAdminRole({ role: 'Student', adminRole: 'system_admin' } as any), undefined);
});

test('seeded admin /auth/me exposes effectiveAdminRole system_admin', async () => {
  const { token } = await server.login(TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
  const me = await server.api('/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.json.data.effectiveAdminRole, 'system_admin');
});

test('student /auth/me has no adminRole or effectiveAdminRole', async () => {
  const { token } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  const me = await server.api('/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.json.data.user.adminRole, undefined);
  assert.equal(me.json.data.effectiveAdminRole, undefined);
});

test('admin with explicit null adminRole is least-privilege (support_operator) and gets 403', async () => {
  const { User } = await import('../src/models/user.model.js');
  await User.collection.updateOne({ email: 'admin@greenride.ai' }, { $set: { adminRole: null } });
  const { token } = await server.login(TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
  const me = await server.api('/auth/me', { token });
  assert.equal(me.json.data.effectiveAdminRole, 'support_operator');
  const r = await server.api('/driver/verification/admin/pending', { token });
  assert.equal(r.status, 403);
  await User.collection.updateOne({ email: 'admin@greenride.ai' }, { $set: { adminRole: 'system_admin' } });
});

test('normalization: missing adminRole on admin -> system_admin; student loses adminRole; null stays null', async () => {
  const { User } = await import('../src/models/user.model.js');
  const { normalizeAdminRoles } = await import('../src/services/adminRoleNormalization.service.js');
  // Simulate a pre-migration database: the one-time marker has not been written yet.
  await (await import('mongoose')).default.connection.collection('system_migrations').deleteOne({ _id: 'adminRole-default-v1' } as any);
  await User.collection.updateOne({ email: 'admin@greenride.ai' }, { $unset: { adminRole: '' } });
  await User.collection.updateOne({ email: 'student@greenride.ai' }, { $set: { adminRole: 'system_admin' } });
  await User.collection.updateOne({ email: 'admin@campus.edu' }, { $set: { adminRole: null } });

  await normalizeAdminRoles();

  const admin: any = await User.collection.findOne({ email: 'admin@greenride.ai' });
  const student: any = await User.collection.findOne({ email: 'student@greenride.ai' });
  const nulled: any = await User.collection.findOne({ email: 'admin@campus.edu' });
  assert.equal(admin.adminRole, 'system_admin');
  assert.equal('adminRole' in student, false);
  assert.equal(nulled.adminRole, null);

  await normalizeAdminRoles(); // idempotent
  assert.equal(((await User.collection.findOne({ email: 'admin@greenride.ai' })) as any).adminRole, 'system_admin');
  await User.collection.updateOne({ email: 'admin@campus.edu' }, { $set: { adminRole: 'system_admin' } });
});
