/**
 * College decision (9 Dec 2026): one admin, who can do everything.
 *
 * The demo stack seeds exactly one admin account, the System Admin (every admin permission).
 * The three role-limited accounts (Verification Reviewer, Safety Operator, Support Operator) are
 * only created when asked for with `--all-admin-roles`, for the automated permission walkthroughs.
 * A default seed on a database that still holds them removes them again.
 */
import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, disconnectDb } from './helpers.js';

const M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  const userModel = await import('../src/models/user.model.js');
  M.User = userModel.User;
  M.UserRole = userModel.UserRole;
  M.AdminRole = userModel.AdminRole;
  M.seed = await import('../src/scripts/demo/seed-demo.js');
});

after(async () => {
  await disconnectDb();
});

/** Admin accounts on the synthetic demo domain (the test start-up also seeds older local accounts). */
const demoAdmins = async () =>
  M.User.find({ role: M.UserRole.ADMIN, email: /@greenride\.test$/ })
    .sort({ email: 1 })
    .lean();

test('the default demo seed creates exactly one admin: the System Admin', async () => {
  await M.seed.seedDemo();
  const admins = await demoAdmins();
  assert.deepEqual(
    admins.map((a: any) => [a.email, a.adminRole, a.accountStatus]),
    [['demo.sysadmin@greenride.test', M.AdminRole.SYSTEM_ADMIN, 'active']],
  );
});

test('--all-admin-roles adds the three role-limited accounts for the permission walkthroughs', async () => {
  await M.seed.seedDemo({ allAdminRoles: true });
  const admins = await demoAdmins();
  assert.deepEqual(
    admins.map((a: any) => [a.email, a.adminRole]),
    [
      ['demo.reviewer@greenride.test', M.AdminRole.VERIFICATION_REVIEWER],
      ['demo.safety@greenride.test', M.AdminRole.SAFETY_OPERATOR],
      ['demo.support@greenride.test', M.AdminRole.SUPPORT_OPERATOR],
      ['demo.sysadmin@greenride.test', M.AdminRole.SYSTEM_ADMIN],
    ],
  );
});

test('a default seed on a database that still has the role accounts leaves only the System Admin', async () => {
  // Create the role accounts here too, so this test never depends on the one before it.
  await M.seed.seedDemo({ allAdminRoles: true });
  assert.equal((await demoAdmins()).length, 4);
  await M.seed.seedDemo();
  const admins = await demoAdmins();
  assert.deepEqual(
    admins.map((a: any) => a.email),
    ['demo.sysadmin@greenride.test'],
  );
});

test('the flag is read from the command line only when given', () => {
  assert.equal(M.seed.wantsAllAdminRoles(['node', 'demo-stack.ts']), false);
  assert.equal(M.seed.wantsAllAdminRoles(['node', 'demo-stack.ts', '--admin-mfa']), false);
  assert.equal(M.seed.wantsAllAdminRoles(['node', 'demo-stack.ts', '--all-admin-roles']), true);
});
