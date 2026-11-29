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

async function inProduction<T>(fn: () => T | Promise<T>, extra?: string): Promise<T> {
  const prevEnv = process.env.NODE_ENV;
  const prevExtra = process.env.EXTRA_ALLOWED_ORIGINS;
  process.env.NODE_ENV = 'production';
  if (extra !== undefined) process.env.EXTRA_ALLOWED_ORIGINS = extra;
  try {
    return await fn();
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevExtra === undefined) delete process.env.EXTRA_ALLOWED_ORIGINS;
    else process.env.EXTRA_ALLOWED_ORIGINS = prevExtra;
  }
}

test('production CORS: exact vercel origin allowed, lookalike preview hosts rejected', async () => {
  const { isAllowedOrigin } = await import('../src/config/origins.js');
  await inProduction(() => {
    assert.equal(isAllowedOrigin('https://greenride-ai.vercel.app'), true);
    assert.equal(isAllowedOrigin('https://greenride-ai.vercel.app/'), true);
    assert.equal(isAllowedOrigin('https://greenride-ai-evil.vercel.app'), false);
    assert.equal(isAllowedOrigin('https://evil.example.com'), false);
    assert.equal(isAllowedOrigin('capacitor://localhost'), true);
    assert.equal(isAllowedOrigin('http://localhost:5173'), true);
  });
});

test('production CORS: EXTRA_ALLOWED_ORIGINS are exact matches only', async () => {
  const { isAllowedOrigin } = await import('../src/config/origins.js');
  await inProduction(() => {
    assert.equal(isAllowedOrigin('https://greenride-ai-preview1.vercel.app'), true);
    assert.equal(isAllowedOrigin('https://greenride-ai-preview2.vercel.app'), true);
    assert.equal(isAllowedOrigin('https://greenride-ai-preview3.vercel.app'), false);
  }, ' https://greenride-ai-preview1.vercel.app , https://greenride-ai-preview2.vercel.app/ ');
});

test('refresh cookie is SameSite=Strict', async () => {
  const r = await server.api('/auth/login', { method: 'POST', body: TEST_ACCOUNTS.student });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie') || '';
  assert.match(cookie, /refreshToken=/);
  assert.match(cookie, /SameSite=Strict/i);
});

test('logout with only a refreshToken body (no bearer) revokes the session', async () => {
  const r = await server.api('/auth/login', { method: 'POST', body: TEST_ACCOUNTS.driver });
  const refreshToken = r.json.data.refreshToken;
  const out = await server.api('/auth/logout', { method: 'POST', body: { refreshToken } });
  assert.equal(out.status, 200);
  assert.match(out.headers.get('set-cookie') || '', /SameSite=Strict/i);
  const again = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken } });
  assert.equal(again.status, 401);
});

test('logout with an expired/garbage bearer and no token still returns 200', async () => {
  const out = await server.api('/auth/logout', { method: 'POST', token: 'garbage' });
  assert.equal(out.status, 200);
});

test('logout with a valid bearer revokes the refresh token', async () => {
  const r = await server.api('/auth/login', { method: 'POST', body: TEST_ACCOUNTS.testStudent });
  const { accessToken, refreshToken } = r.json.data;
  const out = await server.api('/auth/logout', { method: 'POST', token: accessToken });
  assert.equal(out.status, 200);
  const again = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken } });
  assert.equal(again.status, 401);
});

test('logout with someone else\'s stale refresh token does not revoke the current session', async () => {
  const a = await server.api('/auth/login', { method: 'POST', body: TEST_ACCOUNTS.testDriver });
  const old = a.json.data.refreshToken;
  const rot = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: old } });
  assert.equal(rot.status, 200);
  const out = await server.api('/auth/logout', { method: 'POST', body: { refreshToken: old } });
  assert.equal(out.status, 200);
  const still = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken: rot.json.data.refreshToken } });
  assert.equal(still.status, 200);
});
