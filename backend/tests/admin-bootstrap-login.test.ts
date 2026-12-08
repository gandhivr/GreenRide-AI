import './helpers.js';
import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';

/**
 * ADMIN_EMAILS used to be applied only when the server started, so an admin who registered after
 * the last deploy stayed a student until someone restarted the server. Now a verified, active
 * account listed in ADMIN_EMAILS becomes System Admin when it logs in or verifies its OTP.
 */

let server: TestServer;
const PASSWORD = 'BossPass123!';
const savedAdminEmails = process.env.ADMIN_EMAILS;

before(async () => {
  process.env.SMTP_HOST = '';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  await setupTestDb();
  server = await startTestServer();
});

after(async () => {
  if (savedAdminEmails === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = savedAdminEmails;
  await server.close();
  await disconnectDb();
});

beforeEach(() => {
  // Mixed case and spaces on purpose: the list is matched case-insensitively.
  process.env.ADMIN_EMAILS = ' Boss@Mail.LJKU.edu.in , second.boss@mail.ljku.edu.in ';
});

async function createUser(email: string, overrides: Record<string, unknown> = {}) {
  const { User, UserRole, AccountStatus } = await import('../src/models/user.model.js');
  await User.deleteOne({ email });
  return User.create({
    fullName: 'Test Person',
    email,
    password: PASSWORD,
    role: UserRole.STUDENT,
    isVerified: true,
    approvalStatus: 'approved',
    onboardingCompleted: true,
    accountStatus: AccountStatus.ACTIVE,
    ...overrides,
  });
}

test('a verified account listed in ADMIN_EMAILS becomes System Admin at login, no restart needed', async () => {
  const { User } = await import('../src/models/user.model.js');
  await createUser('boss@mail.ljku.edu.in');

  const res = await server.api('/auth/login', {
    method: 'POST',
    body: { email: 'boss@mail.ljku.edu.in', password: PASSWORD },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.user.role, 'Admin');
  assert.equal(res.json.data.user.adminRole, 'system_admin');

  const stored = await User.findOne({ email: 'boss@mail.ljku.edu.in' });
  assert.equal(stored!.role, 'Admin');
  assert.equal(stored!.adminRole, 'system_admin');

  // The issued token works on an admin-only endpoint straight away.
  const dash = await server.api('/admin/dashboard/summary', { token: res.json.data.accessToken });
  assert.equal(dash.status, 200);
});

test('an account NOT listed in ADMIN_EMAILS stays a student at login', async () => {
  await createUser('plain.student@mail.ljku.edu.in');
  const res = await server.api('/auth/login', {
    method: 'POST',
    body: { email: 'plain.student@mail.ljku.edu.in', password: PASSWORD },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.user.role, 'Student');
});

test('a listed account whose email is not verified is never promoted', async () => {
  const { User } = await import('../src/models/user.model.js');
  await createUser('second.boss@mail.ljku.edu.in', { isVerified: false });
  await server.api('/auth/login', {
    method: 'POST',
    body: { email: 'second.boss@mail.ljku.edu.in', password: PASSWORD },
  });
  const stored = await User.findOne({ email: 'second.boss@mail.ljku.edu.in' });
  assert.equal(stored!.role, 'Student');
});

test('with ADMIN_EMAILS empty, nobody is promoted', async () => {
  process.env.ADMIN_EMAILS = '';
  await createUser('boss@mail.ljku.edu.in');
  const res = await server.api('/auth/login', {
    method: 'POST',
    body: { email: 'boss@mail.ljku.edu.in', password: PASSWORD },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.user.role, 'Student');
});

test('a listed email becomes System Admin as soon as its sign-up OTP is verified', async () => {
  const { User } = await import('../src/models/user.model.js');
  const email = 'second.boss@mail.ljku.edu.in';
  await User.deleteOne({ email });

  // Codes are stored hashed, so read the code the way a user does: from the (simulated) email.
  const { EmailService } = await import('../src/services/email.service.js');
  const originalSend = EmailService.sendOtpEmail;
  let emailedCode = '';
  (EmailService as any).sendOtpEmail = async (_to: string, code: string) => {
    emailedCode = code;
    return true;
  };
  let reg;
  try {
    reg = await server.api('/auth/register/student', {
      method: 'POST',
      body: { fullName: 'Second Boss', email, password: PASSWORD },
    });
  } finally {
    (EmailService as any).sendOtpEmail = originalSend;
  }
  assert.equal(reg.status, 201);
  assert.match(emailedCode, /^\d{6}$/);
  const pending = await User.findOne({ email }).select('+otp');
  assert.equal(pending!.role, 'Student', 'not promoted before the email is verified');
  assert.notEqual(pending!.otp, emailedCode, 'the stored code is a hash, not the code itself');

  const verified = await server.api('/auth/verify-otp', {
    method: 'POST',
    body: { email, otp: emailedCode },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.json.data.user.role, 'Admin');
  assert.equal(verified.json.data.user.adminRole, 'system_admin');
});
