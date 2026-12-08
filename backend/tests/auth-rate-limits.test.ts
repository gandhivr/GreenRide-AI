import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';

/**
 * M2 (failing-first for S6): on a campus network many students share one IP. Brute-force limits
 * must be per account, and automatic token refresh must not consume the sign-in budget.
 * (Previously one 20-request / 15-minute bucket per IP covered all of it.)
 */
let server: TestServer;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test("one account's wrong passwords lock that account out, not other students on the same network", async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 21; i++) {
    const r = await server.api('/auth/login', { method: 'POST', body: { email: 'guessing.target@greenride.test', password: `wrong-${i}` } });
    statuses.push(r.status);
  }
  assert.ok(statuses.slice(0, 10).every((s) => s === 401), `first 10 attempts are ordinary failures: ${statuses.slice(0, 10)}`);
  assert.equal(statuses[10], 429, 'the 11th attempt on the same account is throttled');

  const other = await server.api('/auth/login', {
    method: 'POST',
    body: { email: TEST_ACCOUNTS.student.email, password: TEST_ACCOUNTS.student.password },
  });
  assert.equal(other.status, 200, `another student on the same network can still sign in (got ${other.status})`);
});

test('automatic token refresh has its own budget and never blocks sign-in', async () => {
  let { json } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password);
  let refreshToken = json.data.refreshToken;
  for (let i = 0; i < 25; i++) {
    const r = await server.api('/auth/refresh-token', { method: 'POST', body: { refreshToken } });
    assert.equal(r.status, 200, `refresh #${i + 1} succeeded (got ${r.status})`);
    refreshToken = r.json.data.refreshToken;
  }
  const signIn = await server.api('/auth/login', {
    method: 'POST',
    body: { email: TEST_ACCOUNTS.student.email, password: TEST_ACCOUNTS.student.password },
  });
  assert.equal(signIn.status, 200, 'sign-in still works after many refreshes');
});
