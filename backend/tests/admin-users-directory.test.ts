import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { makeDriver, adminToken } from './admin-fixtures.js';

let server: TestServer;
let sysTok: string;
let User: any;
const tag = `Uq${Date.now().toString(36)}`;
const seeded: any[] = [];

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ User } = await import('../src/models/user.model.js'));
  sysTok = (await adminToken(server, 'system_admin')).token;

  const docs = [];
  for (let i = 0; i < 60; i++) {
    const role = ['Student', 'Driver', 'Admin'][i % 3];
    docs.push({
      fullName: `${tag} user ${i}`,
      email: `${tag.toLowerCase()}.u${i}@example.edu`,
      password: 'not-a-real-hash',
      role,
      ...(role === 'Admin' ? { adminRole: 'support_operator' } : {}),
      accountStatus: i % 6 === 0 ? 'suspended' : i % 7 === 0 ? 'blocked' : 'active',
      enrollmentNumber: i === 5 ? `ENR${tag.toUpperCase()}5` : '',
      isVerified: true,
    });
  }
  seeded.push(...(await User.insertMany(docs)));
  await User.updateOne({ _id: seeded[3]._id }, { refreshToken: 'LEAKY-REFRESH', otp: '999111', mfaSecret: 'LEAKY-MFA' });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const list = (qs: string, token = sysTok) => server.api(`/admin/users?${qs}`, { token });
const names = (r: any) => (r.json.data.users as any[]).map((u) => u.fullName);

test('q matches by email and by name, case-insensitively', async () => {
  const byEmail = await list(`q=${encodeURIComponent(`${tag.toLowerCase()}.u7@EXAMPLE.edu`)}`);
  assert.equal(byEmail.status, 200);
  assert.deepEqual(names(byEmail), [`${tag} user 7`]);
  const byName = await list(`q=${encodeURIComponent(`${tag.toUpperCase()} USER 42`)}`);
  assert.deepEqual(names(byName), [`${tag} user 42`]);
});

test('q matches enrollment number and exact id', async () => {
  const byEnr = await list(`q=ENR${tag.toLowerCase()}5`);
  assert.deepEqual(names(byEnr), [`${tag} user 5`]);
  const byId = await list(`q=${seeded[11]._id}`);
  assert.deepEqual(names(byId), [`${tag} user 11`]);
});

test('role and status filters', async () => {
  const drivers = await list(`q=${tag}&role=Driver&limit=100`);
  assert.equal(drivers.json.data.total, 20);
  assert.ok(drivers.json.data.users.every((u: any) => u.role === 'Driver'));
  const suspended = await list(`q=${tag}&status=suspended&limit=100`);
  assert.equal(suspended.json.data.total, seeded.filter((u) => u.accountStatus === 'suspended').length);
  assert.ok(suspended.json.data.users.every((u: any) => u.accountStatus === 'suspended'));
  const combo = await list(`q=${tag}&role=Admin&status=blocked&limit=100`);
  assert.equal(combo.json.data.total, seeded.filter((u) => u.role === 'Admin' && u.accountStatus === 'blocked').length);
  assert.equal((await list('role=Wizard')).status, 400);
  assert.equal((await list('status=bogus')).status, 400);
});

test('pagination: limit default 25, capped at 100, totals correct', async () => {
  const def = await list(`q=${tag}`);
  assert.equal(def.json.data.limit, 25);
  assert.equal(def.json.data.total, 60);
  assert.equal(def.json.data.pages, 3);
  assert.equal(def.json.data.users.length, 25);
  const capped = await list(`q=${tag}&limit=5000`);
  assert.equal(capped.json.data.limit, 100);
  assert.equal(capped.json.data.users.length, 60);
  const seen = new Set<string>();
  for (const p of [1, 2, 3, 4, 5, 6]) {
    const r = await list(`q=${tag}&limit=10&page=${p}`);
    assert.equal(r.json.data.pages, 6);
    for (const u of r.json.data.users) seen.add(u._id);
  }
  assert.equal(seen.size, 60);
});

test('regex metacharacters in q are literal', async () => {
  for (const q of ['.*', '(((zz', '.+?zz', '[a-z]+', '^', '$', String.fromCharCode(92)]) {
    const r = await list(`q=${encodeURIComponent(q)}`);
    assert.equal(r.status, 200, q);
    assert.equal(r.json.data.total, 0, q);
  }
});

test('backward compatible fields and never leaks secrets', async () => {
  const r = await list(`q=${encodeURIComponent(`${tag} user 3`)}`);
  const u = r.json.data.users[0];
  for (const f of ['_id', 'fullName', 'email', 'role', 'accountStatus', 'isVerified', 'mfaEnabled', 'createdAt']) {
    assert.ok(f in u, f);
  }
  const all = await list(`q=${tag}&limit=100`);
  const raw = JSON.stringify(all.json);
  for (const leak of ['password', 'otp', 'refreshToken', 'mfaSecret', 'LEAKY', 'not-a-real-hash']) {
    assert.ok(!raw.includes(leak), leak);
  }
});

test('RBAC: read roles allowed, students and anonymous refused', async () => {
  for (const role of ['safety_operator', 'support_operator', 'verification_reviewer']) {
    const { token } = await adminToken(server, role);
    assert.equal((await list('limit=1', token)).status, 200, role);
  }
  const student = await makeDriver({ name: `${tag} rbac` });
  const { token } = await server.login(student.user.email, 'FixturePassword123!');
  assert.equal((await list('limit=1', token)).status, 403);
  assert.equal((await server.api('/admin/users')).status, 401);
});
