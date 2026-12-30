import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore -- plain ESM script
import { assertLoopback, departureFor, distanceKm, headingDeg, pointsAlong } from '../src/scripts/demo-driver.mjs';

test('the demo driver refuses any server that is not this laptop', () => {
  assert.equal(assertLoopback('http://localhost:5055/api'), 'http://localhost:5055/api');
  for (const url of ['https://greenride-ai.onrender.com/api', 'http://192.168.1.5:5055/api', 'http://localhost.evil.test/api']) {
    assert.throws(() => assertLoopback(url), /only works with the demo stack/);
  }
});

test('the route is split into even steps that keep every corner reachable and end at the gate', () => {
  const line = [[23.027, 72.512], [23.01, 72.505], [23.0099, 72.505], [22.9975, 72.4888]];
  const points: [number, number][] = pointsAlong(line, 0.13);
  assert.deepEqual(points[0], line[0]);
  assert.deepEqual(points.at(-1), line.at(-1));
  for (let i = 1; i < points.length; i++) assert.ok(distanceKm(points[i - 1], points[i]) <= 0.1301, `step ${i} is too long`);
});

test('the car faces the way it drives', () => {
  assert.equal(headingDeg([23, 72], [23.1, 72]), 0);
  assert.equal(headingDeg([23, 72], [23, 72.1]), 90);
  assert.equal(headingDeg([23, 72], [22.9, 72]), 180);
  assert.equal(headingDeg([23, 72], [23, 71.9]), 270);
});

test('the ride leaves in 25 minutes, but never slips to tomorrow while today still has time', () => {
  assert.equal(departureFor(new Date(2026, 11, 30, 10, 0)).getTime(), new Date(2026, 11, 30, 10, 25).getTime());
  assert.equal(departureFor(new Date(2026, 11, 30, 23, 45)).getTime(), new Date(2026, 11, 30, 23, 59).getTime());
  assert.equal(departureFor(new Date(2026, 11, 30, 23, 58)).getDate(), 31);
});
