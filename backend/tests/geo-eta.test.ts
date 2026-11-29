import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCityTrafficEta } from '../src/services/geo.service.js';

test('4.51 km with a 5 min free-flow router ETA becomes a realistic urban ETA', () => {
  assert.ok(applyCityTrafficEta(4.51, 5) >= 11);
});

test('uses the x1.5 multiplier when it exceeds the 25 km/h floor (long trips)', () => {
  assert.equal(applyCityTrafficEta(30, 60), 90); // x1.5 = 90 > 30/25*60 = 72
});

test('never returns less than 1 minute and handles bad input', () => {
  assert.equal(applyCityTrafficEta(0, 0), 1);
  assert.equal(applyCityTrafficEta(0.01, 0.1), 1);
  assert.equal(applyCityTrafficEta(NaN, NaN), 1);
});
