import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken, makeDriver } from './admin-fixtures.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

/**
 * M2 / N4 (failing-first): a name that has been matched against an identity record (roster,
 * reviewer, or a driver review comparing it with the licence) cannot be changed by its owner;
 * a verification reviewer corrects it with a reason, and the correction is audited.
 */
let srv: TestServer;
const M: Record<string, any> = {};
before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
});
after(async () => {
  await srv.close();
  await disconnectDb();
});

let n = 0;
async function student(status?: string) {
  const email = `name.lock.${Date.now().toString(36)}${++n}@ljuniversity.edu.in`;
  const user = await M.User.create({
    fullName: 'Synthetic Original Name',
    email,
    password: 'NameLock-Test-1',
    isVerified: true,
    ...(status ? { studentVerification: { status, at: new Date() } } : {}),
  });
  const { token } = await srv.login(email, 'NameLock-Test-1');
  return { user, token };
}
const rename = (token: string, fullName: string) => srv.api('/auth/settings', { method: 'PATCH', token, body: { fullName } });

test('a roster- or reviewer-verified passenger cannot rename themselves', async () => {
  for (const status of ['roster_verified', 'admin_verified', 'pending']) {
    const { user, token } = await student(status);
    const r = await rename(token, 'Somebody Else Entirely');
    assert.equal(r.status, 409, `${status}: ${JSON.stringify(r.json)}`);
    assert.equal((await M.User.findById(user._id)).fullName, 'Synthetic Original Name');
    // Re-sending the unchanged name (settings forms do this) is not an error.
    assert.equal((await rename(token, 'Synthetic Original Name')).status, 200);
  }
});

test('a driver whose documents are under review or verified cannot rename themselves', async () => {
  for (const status of ['MANUAL_REVIEW', 'VERIFIED']) {
    const d = await makeDriver({ status, name: 'Synthetic Driver Name' });
    const { token } = await srv.login(d.user.email, 'FixturePassword123!');
    const r = await rename(token, 'Name From Licence Holder');
    assert.equal(r.status, 409, `${status}: ${JSON.stringify(r.json)}`);
    assert.equal((await M.User.findById(d.user._id)).fullName, 'Synthetic Driver Name');
  }
});

test('an unlinked account can still fix its own name', async () => {
  const { user, token } = await student();
  const r = await rename(token, 'Synthetic Fixed Name');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((await M.User.findById(user._id)).fullName, 'Synthetic Fixed Name');
});

test('a verification reviewer corrects a linked name with a reason, and it is audited', async () => {
  const { user } = await student('roster_verified');
  const { token: support } = await adminToken(srv, 'support_operator');
  const denied = await srv.api(`/admin/users/${user._id}/name`, { method: 'PATCH', token: support, body: { fullName: 'Synthetic Corrected Name', reason: 'Typo on enrolment' } });
  assert.equal(denied.status, 403);

  const { token, user: reviewer } = await adminToken(srv, 'verification_reviewer');
  const noReason = await srv.api(`/admin/users/${user._id}/name`, { method: 'PATCH', token, body: { fullName: 'Synthetic Corrected Name' } });
  assert.equal(noReason.status, 400);

  const ok = await srv.api(`/admin/users/${user._id}/name`, { method: 'PATCH', token, body: { fullName: 'Synthetic Corrected Name', reason: 'Typo on enrolment form' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal((await M.User.findById(user._id)).fullName, 'Synthetic Corrected Name');
  const log = await M.AuditLog.findOne({ action: 'USER_NAME_CORRECTED', targetId: String(user._id) });
  assert.ok(log, 'audited');
  assert.equal(String(log.adminId), String(reviewer._id));
  assert.equal(log.reason, 'Typo on enrolment form');
  assert.deepEqual(
    { previousName: log.metadata.previousName, newName: log.metadata.newName },
    { previousName: 'Synthetic Original Name', newName: 'Synthetic Corrected Name' }
  );
});

test('re-review #32: a rename checked just before an ID result is saved does not overwrite the checked name', async () => {
  const email = `name.race.${Date.now().toString(36)}@greenride.test`;
  const user = await M.User.create({ fullName: 'Synthetic Original Name', email, password: 'NameLock-Test-1', isVerified: true });
  const { token } = await srv.login(email, 'NameLock-Test-1');
  const { AuthService } = await import('../src/services/auth.service.js');
  const original = AuthService.nameIsIdentityLinked;
  (AuthService as any).nameIsIdentityLinked = async (u: any) => {
    const linked = await original.call(AuthService, u);
    // The ID upload's result (checked against 'Synthetic Original Name') is saved right now.
    await M.User.updateOne({ _id: u._id }, { $set: { 'studentVerification.status': 'roster_verified', 'studentVerification.at': new Date() } });
    return linked;
  };
  let r;
  try {
    r = await rename(token, 'Somebody Else Entirely');
  } finally {
    (AuthService as any).nameIsIdentityLinked = original;
  }
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal((await M.User.findById(user._id)).fullName, 'Synthetic Original Name');
});
