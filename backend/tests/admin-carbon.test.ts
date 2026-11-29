import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

let server: TestServer;
let sysTok: string;

const oid = () => new mongoose.Types.ObjectId();

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  sysTok = (await adminToken(server, 'system_admin')).token;
  const { CarbonSaving } = await import('../src/models/carbonSaving.model.js');
  const alice = oid();
  const bob = oid();
  const rideA = oid();
  const rideB = oid();
  const row = (userId: any, rideId: any, createdAt: string, carbonSaved: number, fuelSaved: number) =>
    ({ userId, rideId, carbonSaved, fuelSaved, treesEquivalent: 0, createdAt: new Date(createdAt) });
  await CarbonSaving.collection.insertMany([
    // 2025-03-31 19:00Z == 2025-04-01 00:30 IST -> April, not March
    row(alice, rideA, '2025-03-31T19:00:00Z', 2, 1),
    row(bob, rideA, '2025-03-31T19:00:00Z', 4, 2),
    // 2025-04-30 18:00Z == 2025-04-30 23:30 IST -> still April
    row(alice, rideB, '2025-04-30T18:00:00Z', 6, 3),
    // 2025-03-15 -> March
    row(alice, oid(), '2025-03-15T08:00:00Z', 10, 5),
    // 2025-06-10 -> June (May left empty), alice again
    row(alice, oid(), '2025-06-10T08:00:00Z', 20, 10),
    // outside window
    row(bob, oid(), '2024-12-31T08:00:00Z', 999, 999),
  ]);
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const get = (qs: string, token = sysTok) => server.api(`/admin/carbon/monthly${qs}`, { token });

test('roles: 4 admin roles 200, student 403, anonymous 401', async () => {
  for (const role of ['system_admin', 'support_operator', 'verification_reviewer', 'safety_operator']) {
    const { token } = await adminToken(server, role);
    assert.equal((await get('?from=2025-01&to=2025-06', token)).status, 200, role);
  }
  const student = await server.login('student@greenride.ai', 'StudentPassword123!');
  assert.equal((await get('', student.token)).status, 403);
  assert.equal((await server.api('/admin/carbon/monthly')).status, 401);
});

test('buckets by IST month and zero-fills missing months', async () => {
  const r = await get('?from=2025-01&to=2025-06');
  assert.equal(r.status, 200);
  const { months } = r.json.data;
  assert.deepEqual(months.map((m: any) => m.month), ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06']);
  const by = Object.fromEntries(months.map((m: any) => [m.month, m]));
  assert.equal(by['2025-03'].co2Kg, 10);
  assert.equal(by['2025-03'].passengerTrips, 1);
  assert.equal(by['2025-04'].co2Kg, 12);
  assert.equal(by['2025-04'].fuelL, 6);
  assert.equal(by['2025-04'].passengerTrips, 3);
  assert.equal(by['2025-04'].rides, 2);
  assert.equal(by['2025-04'].uniqueRiders, 2);
  assert.equal(by['2025-04'].treeYears, 0.6);
  assert.deepEqual(by['2025-05'], { month: '2025-05', co2Kg: 0, fuelL: 0, treeYears: 0, rides: 0, passengerTrips: 0, uniqueRiders: 0 });
  assert.equal(by['2025-01'].passengerTrips, 0);
});

test('totals count unique riders across months (not the sum of monthly uniques)', async () => {
  const { months, totals, factors, disclaimer } = (await get('?from=2025-01&to=2025-06')).json.data;
  assert.equal(totals.co2Kg, 42);
  assert.equal(totals.fuelL, 21);
  assert.equal(totals.passengerTrips, 5);
  assert.equal(totals.rides, 4); // distinct rides (rideA shared by two riders)
  assert.equal(totals.uniqueRiders, 2);
  assert.ok(months.reduce((s: number, m: any) => s + m.uniqueRiders, 0) > totals.uniqueRiders);
  assert.equal(factors.co2PerPassengerKm, 0.1);
  assert.equal(factors.fuelPerKm, 0.08);
  assert.equal(factors.kgPerTreeYear, 20);
  assert.match(disclaimer, /modeled/i);
});

test('default window is the last 12 months ending this month', async () => {
  const { months } = (await get('')).json.data;
  assert.equal(months.length, 12);
  const now = new Date(Date.now() + 330 * 60 * 1000);
  assert.equal(months[11].month, `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`);
});

test('bad params return 400', async () => {
  for (const qs of ['?from=2025-13&to=2025-14', '?from=2025-1&to=2025-02', '?from=abc', '?to=2025/01',
    '?from=2025-06&to=2025-01', '?from=2020-01&to=2025-01', '?from[]=2025-01']) {
    assert.equal((await get(qs)).status, 400, qs);
  }
  assert.equal((await get('?from=2023-01&to=2025-12')).status, 200); // exactly 36 months
  assert.equal((await get('?from=2023-01&to=2026-01')).status, 400); // 37 months
});
