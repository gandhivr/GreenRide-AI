import './helpers.js';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, type TestServer } from './helpers.js';

let server: TestServer;

before(async () => {
  process.env.SMTP_HOST = '';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  await setupTestDb();
  server = await startTestServer();
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function loginBody(email: string, password: string) {
  const r = await server.api('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(r.status, 200);
  return r.json.data as { accessToken: string; refreshToken?: string };
}

test('login returns a refreshToken in the body', async () => {
  const data = await loginBody(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  assert.equal(typeof data.refreshToken, 'string');
});

test('refresh-token rotates: new access token works, old refresh token is rejected', async () => {
  const data = await loginBody(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  const r = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: data.refreshToken } });
  assert.equal(r.status, 200);
  const newAccess = r.json.data.accessToken;
  assert.ok(newAccess);
  assert.equal(typeof r.json.data.refreshToken, 'string');
  assert.notEqual(r.json.data.refreshToken, data.refreshToken);

  const me = await server.api('/auth/me', { token: newAccess });
  assert.equal(me.status, 200);

  const reuse = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: data.refreshToken } });
  assert.equal(reuse.status, 401);

  const again = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: r.json.data.refreshToken } });
  assert.equal(again.status, 200);
});

test('refresh token is rejected after a password reset (tokenVersion bump)', async () => {
  const { email, password } = TEST_ACCOUNTS.driver;
  const data = await loginBody(email, password);
  const { User } = await import('../src/models/user.model.js');
  const { AuthService } = await import('../src/services/auth.service.js');
  await User.updateOne({ email }, { otp: '123456', otpExpiresAt: new Date(Date.now() + 60_000), otpAttempts: 0 });
  await AuthService.resetPassword(email, '123456', 'BrandNewPass123!');
  const r = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: data.refreshToken } });
  assert.equal(r.status, 401);
});

test('refresh token with a stale tokenVersion is rejected even if it is the stored token', async () => {
  const { email, password } = TEST_ACCOUNTS.testStudent;
  const data = await loginBody(email, password);
  const { User } = await import('../src/models/user.model.js');
  await User.updateOne({ email }, { $inc: { tokenVersion: 1 } });
  const r = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: data.refreshToken } });
  assert.equal(r.status, 401);
});
