import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, disconnectDb } from './helpers.js';

let User: any;
let mongoose: any;
let normalize: any;
let safeNormalize: any;
const MARKER = 'adminRole-default-v1';

const markers = () => mongoose.connection.collection('system_migrations');

async function legacyAdmin(tag: string) {
  const email = `legacy.${tag}.${Date.now()}@greenride.ai`;
  const u = await User.create({ fullName: `Legacy ${tag}`, email, password: 'LegacyPass123!', role: 'Admin', adminRole: 'support_operator', isVerified: true });
  await User.collection.updateOne({ _id: u._id }, { $unset: { adminRole: '' } });
  return u._id;
}

before(async () => {
  await setupTestDb();
  mongoose = (await import('mongoose')).default;
  ({ User } = await import('../src/models/user.model.js'));
  ({ normalizeAdminRoles: normalize, safeNormalizeAdminRoles: safeNormalize } = await import('../src/services/adminRoleNormalization.service.js'));
});

after(async () => { await disconnectDb(); });

test('first run promotes legacy admins missing adminRole and records a marker; later runs do not', async () => {
  await markers().deleteOne({ _id: MARKER });
  const legacy = await legacyAdmin('first');
  await normalize();
  assert.equal((await User.collection.findOne({ _id: legacy })).adminRole, 'system_admin');
  assert.ok(await markers().findOne({ _id: MARKER }), 'marker persisted');

  const later = await legacyAdmin('later');
  const r = await normalize();
  const doc = await User.collection.findOne({ _id: later });
  assert.equal(doc.adminRole, undefined, 'not promoted by a second run');
  assert.equal(r.granted, 0);
  const { effectiveAdminRole } = await import('../src/utils/adminRole.util.js');
  assert.equal(effectiveAdminRole(doc), 'support_operator');
});

test('non-admin adminRole is still cleared on every run', async () => {
  const email = `na.${Date.now()}@ljuniversity.edu.in`;
  const u = await User.create({ fullName: 'Not Admin', email, password: 'NotAdmin123!', isVerified: true });
  await User.collection.updateOne({ _id: u._id }, { $set: { adminRole: 'system_admin' } });
  await normalize();
  assert.equal((await User.collection.findOne({ _id: u._id })).adminRole, undefined);
});

test('safeNormalizeAdminRoles swallows failures', async () => {
  const orig = User.collection.updateMany;
  User.collection.updateMany = async () => { throw new Error('boom'); };
  try {
    await assert.rejects(() => normalize());
    await safeNormalize(); // must not throw
  } finally {
    User.collection.updateMany = orig;
  }
});
