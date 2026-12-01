import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken, makeDriver, makeRide } from './admin-fixtures.js';

/**
 * M3 (failing-first for N12 / C7): one matrix of admin role × action, REST and socket, allowed and
 * denied. Rows: heatmap, roster, SOS detail, SOS-scoped ride chat (incl. the 24 h window), exact live
 * location and the driver's phone.
 */
let srv: TestServer;
const M: Record<string, any> = {};
const tokens: Record<string, string> = {};
let ride: any;
let sos: any;
const ROLES = ['system_admin', 'safety_operator', 'verification_reviewer', 'support_operator'] as const;

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.SOS = (await import('../src/models/sos.model.js')).SOS;
  M.User = (await import('../src/models/user.model.js')).User;
  for (const r of ROLES) tokens[r] = (await adminToken(srv, r)).token;

  const driver = await makeDriver({ status: 'VERIFIED' });
  await M.User.updateOne({ _id: driver.user._id }, { $set: { phone: '+910000000001' } });
  ride = await makeRide(driver);
  await M.Ride.updateOne(
    { _id: ride._id },
    {
      $set: {
        rideStatus: 'ongoing',
        currentLocation: { location: { type: 'Point', coordinates: [72.512345, 23.034567] }, accuracyMeters: 5 },
        locationUpdatedAt: new Date(),
        locationCapturedAt: new Date(),
      },
    }
  );
  // Heatmap: three rides start in the same ~1 km cell (shown); one elsewhere (hidden).
  await makeRide(driver);
  await makeRide(driver);
  const lonely = await makeRide(driver);
  await M.Ride.updateOne({ _id: lonely._id }, { $set: { 'source.location.coordinates': [72.9, 23.4] } });

  const passenger = await M.User.create({ fullName: 'Synthetic Sos Rider', email: `sos.rider.${Date.now()}@ljuniversity.edu.in`, password: 'RbacMatrix-1', isVerified: true });
  sos = await M.SOS.create({ userId: passenger._id, rideId: ride._id, emergencyMessage: 'synthetic', emergencyStatus: 'triggered' });
});
after(async () => {
  await srv.close();
  await disconnectDb();
});

const statusFor = async (path: string) => Object.fromEntries(await Promise.all(ROLES.map(async (r) => [r, (await srv.api(path, { token: tokens[r] })).status])));

test('heatmap: Safety/System only, ~1 km cells, sparse cells hidden', async () => {
  assert.deepEqual(await statusFor('/admin/heatmap'), { system_admin: 200, safety_operator: 200, verification_reviewer: 403, support_operator: 403 });
  const r = await srv.api('/admin/heatmap', { token: tokens.safety_operator });
  assert.ok(r.json.data.points.length >= 1);
  for (const p of r.json.data.points) {
    assert.ok(p.count >= 3, 'no cell with fewer than 3 rides');
    assert.equal(Math.round(p.lat * 100) / 100, p.lat, 'rounded to ~1 km');
    assert.equal(Math.round(p.lng * 100) / 100, p.lng);
  }
  assert.ok(!r.json.data.points.some((p: any) => p.lat === 23.4), 'the lone ride start is not shown');
});

test('roster: System Admin and Verification Reviewer only', async () => {
  assert.deepEqual(await statusFor('/student-master'), { system_admin: 200, safety_operator: 403, verification_reviewer: 200, support_operator: 403 });
  const imp = await srv.api('/student-master/import', { method: 'POST', token: tokens.verification_reviewer });
  assert.equal(imp.status, 403, 'only System Admins replace the roster');
});

test('SOS detail: Safety Operator and System Admin only', async () => {
  assert.deepEqual(await statusFor(`/sos/${sos._id}`), { system_admin: 200, safety_operator: 200, verification_reviewer: 403, support_operator: 403 });
});

test('live location: exact position and phone only for Safety/System', async () => {
  for (const r of ROLES) {
    const res = await srv.api(`/rides/${ride._id}/location`, { token: tokens[r] });
    assert.equal(res.status, 200, `${r}: ${JSON.stringify(res.json)}`);
    const { location, driver } = res.json.data;
    if (r === 'system_admin' || r === 'safety_operator') {
      assert.equal(location.latitude, 23.034567, r);
      assert.equal(driver.phone, '+910000000001', r);
    } else {
      assert.equal(location.latitude, 23.035, `${r} sees ~110 m`);
      assert.equal(location.precision, 'coarse');
      assert.equal(driver.phone, undefined, `${r} gets no phone`);
    }
  }
});

test('SOS ride chat: Safety writes, System reads, others none; closes 24 h after resolution', async () => {
  assert.deepEqual(await statusFor(`/rides/${ride._id}/messages`), { system_admin: 200, safety_operator: 200, verification_reviewer: 403, support_operator: 403 });
  assert.equal((await srv.api(`/rides/${ride._id}/messages`, { token: tokens.safety_operator })).json.data.isReadOnly, false);
  assert.equal((await srv.api(`/rides/${ride._id}/messages`, { token: tokens.system_admin })).json.data.isReadOnly, true);

  const join = (token: string) =>
    new Promise<string>((resolve) => {
      const s = ioClient(srv.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
      s.once('connect', () => s.emit('join_room', { rideId: String(ride._id) }));
      s.once('joined_room', () => { s.close(); resolve('joined'); });
      s.once('chat_error', (e: any) => { s.close(); resolve(`error: ${e.message}`); });
      s.once('connect_error', (e) => { s.close(); resolve(`connect_error: ${e.message}`); });
    });
  assert.equal(await join(tokens.safety_operator), 'joined');
  assert.match(await join(tokens.support_operator), /^error: Only Safety Operators and System Admins/);

  await M.SOS.updateOne({ _id: sos._id }, { $set: { emergencyStatus: 'resolved', resolvedAt: new Date(Date.now() - 25 * 3600_000) } });
  assert.equal((await srv.api(`/rides/${ride._id}/messages`, { token: tokens.safety_operator })).status, 403, 'closed 24 h after resolution');
  assert.match(await join(tokens.safety_operator), /^error:/);
});
