import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Regression: importing a route module before app.ts used to crash with
// "Router.use() requires a middleware function but got a undefined" because
// socket.ts imported isAllowedOrigin from app.ts (circular import).
test('route modules can be imported before the app without a circular-import crash', async () => {
  await import('../src/routes/rideExecution.routes.js');
  const app = (await import('../src/app.js')).default;
  assert.equal(typeof app, 'function');
});
