import { TEST_ACCOUNTS, setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let server: TestServer;
let token: string;

before(async () => {
  process.env.GEO_RATE_LIMIT_MAX = '3';
  await setupTestDb();
  server = await startTestServer();
  token = (await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password)).token;
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const SEARCH = '/geo/search?q=ahmedabad';

test('unauthenticated geo requests are rejected with 401', async () => {
  for (const p of [SEARCH, '/geo/reverse?lat=23&lng=72.5', '/geo/route?fromLat=23&fromLng=72.5&toLat=23.1&toLng=72.6']) {
    const r = await server.api(p);
    assert.equal(r.status, 401, `${p} -> ${r.status}`);
  }
});

test('authenticated geo requests pass auth, and the per-user limit returns 429', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 5; i++) statuses.push((await server.api(SEARCH, { token })).status);
  assert.ok(statuses.slice(0, 3).every((s) => s !== 401 && s !== 403 && s !== 429), `first 3: ${statuses}`);
  assert.equal(statuses[4], 429, `statuses: ${statuses}`);
});
