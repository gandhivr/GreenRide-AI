import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, disconnectDb } from './helpers.js';

/**
 * M2 (failing-first for N1, S2, N23): one-time codes are purpose-bound and hashed.
 * - A password-reset code never signs anyone in through verify-otp: no reactivation of suspended
 *   or blocked accounts, no way around admin two-factor authentication.
 * - A sign-up code cannot reset a password; reset issues no tokens and ends old sessions.
 * - Stored codes are hashes; a resend never clears an active brute-force lockout.
 * Service-level so the per-IP auth rate limit (20 / 15 min in tests) does not interfere.
 */
const M: Record<string, any> = {};
const PASSWORD = 'Original-Pass-123';
const emailed = new Map<string, string>();
let originalSend: any;

before(async () => {
  await setupTestDb();
  M.User = (await import('../src/models/user.model.js')).User;
  M.Auth = (await import('../src/services/auth.service.js')).AuthService;
  M.Email = (await import('../src/services/email.service.js')).EmailService;
  originalSend = M.Email.sendOtpEmail;
  M.Email.sendOtpEmail = async (to: string, code: string) => {
    emailed.set(to, code);
    return true;
  };
});

after(async () => {
  M.Email.sendOtpEmail = originalSend;
  await disconnectDb();
});

async function verifiedUser(email: string, extra: Record<string, unknown> = {}) {
  await M.User.deleteOne({ email });
  return M.User.create({
    fullName: 'Synthetic Test User',
    email,
    password: PASSWORD,
    role: 'Student',
    isVerified: true,
    accountStatus: 'active',
    ...extra,
  });
}

const rejectsWith = (status: number) => (err: any) => {
  assert.equal(err?.statusCode, status, `expected HTTP ${status}, got ${err?.statusCode}: ${err?.message}`);
  return true;
};

test('a suspended account cannot regain access through forgot-password + verify-otp', async () => {
  const email = 'suspended.student@greenride.test';
  await verifiedUser(email, { accountStatus: 'suspended' });
  emailed.delete(email);

  const res = await M.Auth.forgotPassword(email);
  assert.match(res.message, /If the email exists/);
  const code = emailed.get(email) ?? '000000';
  await assert.rejects(() => M.Auth.verifyOtp(email, code), (e: any) => e?.statusCode >= 400 && e?.statusCode < 500);

  const after = await M.User.findOne({ email });
  assert.equal(after.accountStatus, 'suspended', 'status unchanged');
  await assert.rejects(() => M.Auth.login(email, PASSWORD), rejectsWith(403));
});

test('a password-reset code never signs an admin in through verify-otp (no way around 2FA)', async () => {
  const email = 'mfa.admin@greenride.test';
  await verifiedUser(email, { role: 'Admin', adminRole: 'system_admin', mfaEnabled: true, mfaSecret: 'JBSWY3DPEHPK3PXP' });
  emailed.delete(email);

  await M.Auth.forgotPassword(email);
  const code = emailed.get(email);
  assert.match(code || '', /^\d{6}$/, 'an active verified account does receive a reset code');
  await assert.rejects(() => M.Auth.verifyOtp(email, code!), rejectsWith(400));

  // The real login path still demands the second factor.
  const login = await M.Auth.login(email, PASSWORD);
  assert.equal(login.mfaRequired, true);
  assert.equal(login.tokens, undefined);
});

test('a reset code resets the password, issues no tokens and ends existing sessions', async () => {
  const email = 'reset.student@greenride.test';
  await verifiedUser(email);
  const before = await M.Auth.login(email, PASSWORD);
  emailed.delete(email);

  await M.Auth.forgotPassword(email);
  const result = await M.Auth.resetPassword(email, emailed.get(email)!, 'Brand-New-Pass-456');
  assert.equal(result, undefined, 'reset returns no tokens');

  await assert.rejects(() => M.Auth.refreshTokens(before.tokens.refreshToken), rejectsWith(401));
  await assert.rejects(() => M.Auth.login(email, PASSWORD), rejectsWith(401));
  const fresh = await M.Auth.login(email, 'Brand-New-Pass-456');
  assert.ok(fresh.tokens?.accessToken);
});

test('a sign-up code cannot reset a password, and stored codes are hashes', async () => {
  const email = 'pending.signup@greenride.test';
  await M.User.deleteOne({ email });
  emailed.delete(email);

  await M.Auth.registerStudent({ fullName: 'Synthetic Pending', email, password: PASSWORD });
  const code = emailed.get(email)!;
  assert.match(code, /^\d{6}$/);
  const stored = await M.User.findOne({ email }).select('+otp +otpPurpose');
  assert.notEqual(stored.otp, code, 'the database never holds the usable code');
  assert.equal(stored.otpPurpose, 'signup');

  await assert.rejects(() => M.Auth.resetPassword(email, code, 'Hijack-Pass-789'), rejectsWith(400));
  const verified = await M.Auth.verifyOtp(email, code);
  assert.ok(verified.tokens?.accessToken, 'the same code still completes the sign-up');
});

test('resending a code never clears an active brute-force lockout', async () => {
  const email = 'lockout.signup@greenride.test';
  await M.User.deleteOne({ email });
  emailed.delete(email);
  await M.Auth.registerStudent({ fullName: 'Synthetic Lockout', email, password: PASSWORD });
  const code = emailed.get(email)!;
  const wrong = code === '111111' ? '222222' : '111111';

  for (let i = 0; i < 5; i++) {
    await assert.rejects(() => M.Auth.verifyOtp(email, wrong), (e: any) => [400, 429].includes(e?.statusCode));
  }
  // Move the last send outside the 60 s cooldown so only the lockout can stop a resend.
  await M.User.updateOne({ email }, { $set: { otpLastSentAt: new Date(Date.now() - 120_000) } });

  await assert.rejects(() => M.Auth.resendOtp(email), rejectsWith(429));
  const still = await M.User.findOne({ email }).select('+otpLockoutUntil');
  assert.ok(still.otpLockoutUntil && still.otpLockoutUntil > new Date(), 'lockout still active');
  await assert.rejects(() => M.Auth.verifyOtp(email, code), rejectsWith(429));
});
