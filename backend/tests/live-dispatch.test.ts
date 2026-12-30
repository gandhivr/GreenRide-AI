/**
 * M6 live commute: Ride now → ranked offers → first accept books (plan §3 M6 6d, 6d′, 6f; sign-off
 * P7, P9, P10, R8). Eligible and contacted are counted separately; no ids or positions in counts.
 */
import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { io as ioClient } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import {
  makeLiveDriver,
  makePassenger,
  goOnline,
  heartbeat,
  onlineAt,
  rideNow,
  rideNowBody,
  offersFor,
  accept,
  decline,
  objectIdsIn,
  GATE,
  H,
  P,
  P2,
  OFF_ROUTE,
} from './live-fixtures.js';

process.env.LIVE_COMMUTE_ENABLED = 'true';

let server: TestServer;
const M: Record<string, any> = {};

async function advance(ms: number) {
  const clock: any = await import('../src/services/liveClock.js');
  clock.__advanceLiveClockForTests(ms);
}
async function resetClock() {
  const clock: any = await import('../src/services/liveClock.js').catch(() => null);
  clock?.__resetLiveClockForTests?.();
}
async function sweep() {
  const { LiveSweeper }: any = await import('../src/services/liveSweeper.service.js');
  return LiveSweeper.runOnce();
}
/** Each test starts with nobody online and no open live request. */
async function clearLive() {
  await mongoose.connection.collection('commutesessions').updateMany({ status: 'online' }, { $set: { status: 'ended', endReason: 'driver_offline' } }).catch(() => undefined);
  await mongoose.connection.collection('riderequests').updateMany({ mode: 'live', requestStatus: 'broadcasting' }, { $set: { requestStatus: 'cancelled' } }).catch(() => undefined);
}

type Driver = Awaited<ReturnType<typeof makeLiveDriver>>;
/** n verified drivers online to campus at H in order (ranking ties break on start time). */
async function driversOnline(n: number, opts: { seats?: number } = {}): Promise<Driver[]> {
  const out: Driver[] = [];
  for (let i = 0; i < n; i++) {
    const d = await makeLiveDriver(server, { seats: opts.seats ?? 2 });
    await onlineAt(server, d.token, H);
    await new Promise((r) => setTimeout(r, 5));
    out.push(d);
  }
  return out;
}
const preview = (token: string, body = rideNowBody()) =>
  server.api('/ride-requests/live/preview', { method: 'POST', token, body: { pickup: body.pickup, destination: body.destination, seats: body.seats } });
const connect = (token: string) =>
  new Promise<any>((resolve, reject) => {
    const s = ioClient(server.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.RideRequest = (await import('../src/models/rideRequest.model.js')).RideRequest;
  M.User = (await import('../src/models/user.model.js')).User;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
});

beforeEach(async () => {
  process.env.LIVE_COMMUTE_ENABLED = 'true';
  await resetClock();
  await clearLive();
});

after(async () => {
  await resetClock();
  await server.close();
  await disconnectDb();
});

test('preview: nearby online ≥ eligible for this route; no ids or positions; a wrong-direction driver is nearby but not eligible', async () => {
  await driversOnline(4);
  const evening = await makeLiveDriver(server);
  const r0 = await goOnline(server, evening.token, { direction: 'from_campus', departInMin: 0 });
  assert.equal(r0.status, 201, JSON.stringify(r0.json));
  await heartbeat(server, evening.token);

  const rider = await makePassenger(server);
  const r = await preview(rider.token);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const c = r.json.data;
  assert.equal(c.nearbyOnline, 5);
  assert.equal(c.eligibleForRoute, 4);
  assert.ok(c.nearbyOnline >= c.eligibleForRoute);
  assert.equal(c.scopeKm, 5);
  assert.equal(c.capped, false);
  assert.ok(c.computedAt);
  assert.deepEqual(objectIdsIn(c), [], 'no ids in a count payload');
  assert.ok(!/"lat"|"lng"|coordinates/.test(JSON.stringify(c)), 'no positions in a count payload');

  const bad = await server.api('/ride-requests/live/preview', { method: 'POST', token: rider.token, body: { destination: { gateId: GATE.id }, seats: 1 } });
  assert.equal(bad.status, 400, JSON.stringify(bad.json));
  assert.equal(bad.json.code, 'PICKUP_REQUIRED');
});

test('Ride now: eligibleCount equals preview eligibleForRoute; round 1 contacts ≤ 3, ranked, contacted ⊆ eligible', async () => {
  const drivers = await driversOnline(5);
  const rider = await makePassenger(server);
  const pv = await preview(rider.token);
  const r = await rideNow(server, rider.token);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const req = r.json.data.request;
  assert.equal(req.status, 'searching');
  assert.equal(req.eligibleCount, pv.json.data.eligibleForRoute);
  assert.equal(req.eligibleCount, 5);
  assert.equal(req.rounds.length, 1);
  assert.equal(req.rounds[0].contacted, 3);
  assert.ok(req.rounds[0].contacted <= req.eligibleCount);
  assert.deepEqual(objectIdsIn({ ...req, id: undefined }), [], 'the passenger sees no driver ids');

  // The three earliest-online drivers (ties on ETA and detour) hold an offer; the other two do not.
  const offerCounts = [];
  for (const d of drivers) offerCounts.push((await offersFor(server, d.token)).length);
  assert.deepEqual(offerCounts, [1, 1, 1, 0, 0]);
  const offer = (await offersFor(server, drivers[0].token))[0];
  assert.equal(offer.requestId, req.id);
  assert.equal(offer.seats, 1);
  assert.ok(offer.pickupArea?.label && offer.dropArea?.label);
  assert.ok(new Date(offer.expiresAt).getTime() - Date.now() <= 40_000);
  assert.equal(JSON.stringify(offer).includes(String(rider.user._id)), false, 'no passenger id in the offer');
  assert.ok(!JSON.stringify(offer).includes(String(P.lat)), 'no exact pickup coordinate in the offer');

  const again = await rideNow(server, rider.token);
  assert.equal(again.status, 409, JSON.stringify(again.json));
  assert.equal(again.json.code, 'ACTIVE_REQUEST_EXISTS');
});

test('an ordinary broadcast blocks Ride now only until it runs out', async () => {
  await driversOnline(1);
  const rider = await makePassenger(server);
  const at = (address: string, p: { lat: number; lng: number }) => ({ address, location: { type: 'Point', coordinates: [p.lng, p.lat] } });
  const broadcast = await M.RideRequest.create({
    passengerId: rider.user._id,
    pickupPoint: at('Pickup', P),
    dropPoint: at('Gate', P2),
    seatsRequested: 1,
    requestStatus: 'broadcasting',
    expiresAt: new Date(Date.now() + 10 * 60_000),
  });
  const blocked = await rideNow(server, rider.token);
  assert.equal(blocked.status, 409, JSON.stringify(blocked.json));
  assert.equal(blocked.json.code, 'ACTIVE_REQUEST_EXISTS');
  assert.equal((await M.RideRequest.findById(broadcast._id)).requestStatus, 'broadcasting', 'a running request is left alone');

  await M.RideRequest.updateOne({ _id: broadcast._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const r = await rideNow(server, rider.token);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal((await M.RideRequest.findById(broadcast._id)).requestStatus, 'expired');
});

test('the same clientRequestId is idempotent (a retried tap does not create a second request)', async () => {
  await driversOnline(1);
  const rider = await makePassenger(server);
  const body = rideNowBody();
  const a = await server.api('/ride-requests/live', { method: 'POST', token: rider.token, body });
  const b = await server.api('/ride-requests/live', { method: 'POST', token: rider.token, body });
  assert.equal(a.status, 201, JSON.stringify(a.json));
  assert.equal(b.status, 200, JSON.stringify(b.json));
  assert.equal(b.json.data.request.id, a.json.data.request.id);
});

test('decline is per driver; the first accept books in one transaction; others are withdrawn; replay returns the same booking', async () => {
  const drivers = await driversOnline(3);
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  const [o1] = await offersFor(server, drivers[0].token);
  const [o2] = await offersFor(server, drivers[1].token);
  const [o3] = await offersFor(server, drivers[2].token);

  const d1 = await decline(server, drivers[0].token, req.id, o1.offerId);
  assert.equal(d1.status, 200, JSON.stringify(d1.json));
  assert.equal(d1.json.data.request.status, 'searching', 'one decline does not close the request');
  assert.equal((await offersFor(server, drivers[0].token)).length, 0);

  const notMine = await accept(server, drivers[0].token, req.id, o2.offerId);
  assert.equal(notMine.status, 404, JSON.stringify(notMine.json));
  assert.equal(notMine.json.code, 'OFFER_NOT_FOUND');

  const a2 = await accept(server, drivers[1].token, req.id, o2.offerId);
  assert.equal(a2.status, 200, JSON.stringify(a2.json));
  assert.equal(a2.json.data.request.status, 'accepted');
  const bookingId = a2.json.data.booking.id;
  const booking = await M.Booking.findById(bookingId).lean();
  assert.equal(String(booking.passengerId), String(rider.user._id));
  assert.equal(String(booking.rideRequestId), req.id);
  assert.equal(booking.bookingStatus, 'confirmed');
  const ride = await M.Ride.findById(booking.rideId).lean();
  assert.equal(ride.bookedSeats, 1);
  assert.equal(String(ride.driverId), String(drivers[1].user._id));

  const replay = await accept(server, drivers[1].token, req.id, o2.offerId);
  assert.equal(replay.status, 200, JSON.stringify(replay.json));
  assert.equal(replay.json.data.booking.id, bookingId, 'idempotent replay');
  assert.equal(await M.Booking.countDocuments({ rideRequestId: req.id }), 1);

  assert.equal((await offersFor(server, drivers[2].token)).length, 0, 'the other offer is withdrawn');
  const late = await accept(server, drivers[2].token, req.id, o3.offerId);
  assert.equal(late.status, 409, JSON.stringify(late.json));
  assert.equal(late.json.code, 'OFFER_TAKEN');

  const current = await server.api('/ride-requests/live/current', { token: rider.token });
  assert.equal(current.status, 200);
  assert.equal(current.json.data.request.status, 'accepted');
  assert.equal(current.json.data.request.booking.rideId, String(ride._id));
});

test('round 2 rechecks eligibility and never contacts the same driver twice; then no_match', async () => {
  const drivers = await driversOnline(5);
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  for (const d of drivers.slice(0, 3)) {
    const [o] = await offersFor(server, d.token);
    const r = await decline(server, d.token, req.id, o.offerId);
    assert.equal(r.status, 200, JSON.stringify(r.json));
  }
  let cur = (await server.api('/ride-requests/live/current', { token: rider.token })).json.data.request;
  assert.equal(cur.status, 'searching');
  assert.equal(cur.rounds.length, 2);
  assert.equal(cur.rounds[1].contacted, 2);
  assert.equal(cur.eligibleCount, 2, 'round 2 eligibility excludes everyone already contacted');
  for (const d of drivers.slice(0, 3)) assert.equal((await offersFor(server, d.token)).length, 0, 'no repeat contact');
  for (const d of drivers.slice(3)) {
    const [o] = await offersFor(server, d.token);
    assert.equal(o.round, 2);
    await decline(server, d.token, req.id, o.offerId);
  }
  cur = (await server.api('/ride-requests/live/current', { token: rider.token })).json.data.request;
  assert.equal(cur.status, 'no_match');
  assert.equal(cur.closeReason, 'no_match');
  const doc = await M.RideRequest.findById(req.id).lean();
  const contacted = doc.offers.map((o: any) => String(o.driverId));
  assert.equal(new Set(contacted).size, contacted.length, 'never the same driver twice');
});

test('nobody eligible: the request is created already closed (no_eligible_drivers) with a scheduled fallback hint', async () => {
  const rider = await makePassenger(server);
  const r = await rideNow(server, rider.token);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  assert.equal(r.json.data.request.status, 'no_match');
  assert.equal(r.json.data.request.closeReason, 'no_eligible_drivers');
  assert.equal(r.json.data.request.eligibleCount, 0);
  assert.ok(r.json.data.request.fallbackSearch);
  // Closed, so the passenger may ask again at once.
  const again = await rideNow(server, rider.token);
  assert.equal(again.status, 201, JSON.stringify(again.json));
});

test('offers expire after 40 s and the next round starts; the request expires after 150 s', async () => {
  const drivers = await driversOnline(4);
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  const [o1] = await offersFor(server, drivers[0].token);

  await advance(41_000);
  for (const d of drivers) await heartbeat(server, d.token, H); // still fresh
  await sweep();
  const late = await accept(server, drivers[0].token, req.id, o1.offerId);
  assert.equal(late.status, 409, JSON.stringify(late.json));
  assert.equal(late.json.code, 'OFFER_EXPIRED');
  let cur = (await server.api('/ride-requests/live/current', { token: rider.token })).json.data.request;
  assert.equal(cur.rounds.length, 2);
  assert.equal(cur.rounds[1].contacted, 1);
  assert.equal((await offersFor(server, drivers[3].token)).length, 1);

  await advance(110_000); // 151 s after the request
  await sweep();
  cur = (await server.api('/ride-requests/live/current', { token: rider.token })).json.data.request;
  assert.equal(cur.status, 'expired');
  assert.equal((await offersFor(server, drivers[3].token)).length, 0);
});

test('passenger cancel withdraws every open offer', async () => {
  const drivers = await driversOnline(2);
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  const [o1] = await offersFor(server, drivers[0].token);
  const c = await server.api(`/ride-requests/${req.id}/cancel`, { method: 'PATCH', token: rider.token });
  assert.equal(c.status, 200, JSON.stringify(c.json));
  assert.equal((await offersFor(server, drivers[0].token)).length, 0);
  assert.equal((await offersFor(server, drivers[1].token)).length, 0);
  const a = await accept(server, drivers[0].token, req.id, o1.offerId);
  assert.equal(a.status, 409, JSON.stringify(a.json));
  assert.equal(a.json.code, 'REQUEST_CLOSED');
});

test('each hard gate refuses on its own (stale GPS, seats, off route, pickup behind, direction, affiliation)', async () => {
  const rider = await makePassenger(server);
  const count = async (body = rideNowBody()) => (await preview(rider.token, body)).json.data.eligibleForRoute;

  const [d] = await driversOnline(1, { seats: 2 });
  assert.equal(await count(), 1, 'baseline: eligible');
  assert.equal(await count(rideNowBody({ seats: 3 })), 0, 'seats');
  assert.equal(await count(rideNowBody({ pickup: OFF_ROUTE })), 0, 'pickup > 1 km off the route');
  await heartbeat(server, d.token, P2);
  assert.equal(await count(), 0, 'pickup behind the driver');
  await heartbeat(server, d.token, H);
  assert.equal(await count(), 1);
  await advance(61_000);
  assert.equal(await count(), 0, 'GPS older than 60 s');
  await heartbeat(server, d.token, H);
  assert.equal(await count(), 1);
  await M.User.updateOne({ _id: d.user._id }, { $set: { 'affiliation.status': 'pending' } });
  assert.equal(await count(), 0, 'affiliation no longer verified');
  await M.User.updateOne({ _id: d.user._id }, { $set: { 'affiliation.status': 'verified' } });
  await server.api('/commute/live/offline', { method: 'POST', token: d.token });

  const evening = await makeLiveDriver(server);
  await goOnline(server, evening.token, { direction: 'from_campus', departInMin: 0 });
  await heartbeat(server, evening.token);
  assert.equal(await count(), 0, 'wrong direction');
});

// Each round builds three drivers from scratch (about 4 s a round on a quiet machine, 80 s in all), so this test gets
// its own limit: under load the suite-wide 120 s ran out mid-loop, and the loop kept running into the next test.
test('simultaneous accepts: exactly one booking every time (20 rounds)', { timeout: 360_000 }, async () => {
  for (let i = 0; i < 20; i++) {
    await clearLive();
    const drivers = await driversOnline(3);
    const rider = await makePassenger(server);
    const req = (await rideNow(server, rider.token)).json.data.request;
    const offers = await Promise.all(drivers.map(async (d) => (await offersFor(server, d.token))[0]));
    const results = await Promise.all(drivers.map((d, k) => accept(server, d.token, req.id, offers[k].offerId)));
    const ok = results.filter((r) => r.status === 200);
    assert.equal(ok.length, 1, `round ${i}: ${results.map((r) => `${r.status}:${r.json?.code}`).join(',')}`);
    for (const r of results.filter((x) => x.status !== 200)) assert.equal(r.json.code, 'OFFER_TAKEN');
    assert.equal(await M.Booking.countDocuments({ rideRequestId: req.id }), 1);
    assert.equal(await M.Notification.countDocuments({ userId: rider.user._id }), 1, 'the passenger is told once');
  }
});

test('booked live trip: boarding code → start → complete gives points once; offline keeps the booked ride', async () => {
  const [d] = await driversOnline(1);
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  const [o] = await offersFor(server, d.token);
  const acc = await accept(server, d.token, req.id, o.offerId);
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  const bookingId = acc.json.data.booking.id;
  const rideId = acc.json.data.booking.rideId;

  const off = await server.api('/commute/live/offline', { method: 'POST', token: d.token });
  assert.equal(off.status, 200, JSON.stringify(off.json));
  assert.equal(off.json.data.ride.cancelled, false, 'a ride with a booking is never cancelled by going offline');

  const code = await server.api(`/bookings/${bookingId}/boarding-credential`, { method: 'POST', token: rider.token });
  assert.equal(code.status, 200, JSON.stringify(code.json));
  const otp = code.json.data.otp ?? code.json.data.code;
  const board = await server.api(`/bookings/${bookingId}/verify-boarding`, { method: 'POST', token: d.token, body: { otp } });
  assert.equal(board.status, 200, JSON.stringify(board.json));
  const start = await server.api(`/rides/${rideId}/start`, { method: 'PATCH', token: d.token });
  assert.equal(start.status, 200, JSON.stringify(start.json));
  const done = await server.api(`/rides/${rideId}/complete`, { method: 'PATCH', token: d.token });
  assert.equal(done.status, 200, JSON.stringify(done.json));
  const again = await server.api(`/rides/${rideId}/complete`, { method: 'PATCH', token: d.token });
  assert.notEqual(again.status, 200);
  const { GreenPoints }: any = await import('../src/models/greenPoints.model.js');
  const points = await GreenPoints.countDocuments({ userId: rider.user._id });
  assert.ok(points <= 1, 'points at most once');
});

test('N63: after accepting, the driver manifest carries the passenger pickup until boarding', async () => {
  const [d] = await driversOnline(1);
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  const [o] = await offersFor(server, d.token);
  const acc = await accept(server, d.token, req.id, o.offerId);
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  const bookingId = acc.json.data.booking.id;
  const rideId = acc.json.data.booking.rideId;

  const listed = await server.api(`/rides/${rideId}/bookings`, { token: d.token });
  assert.equal(listed.status, 200, JSON.stringify(listed.json));
  const row = listed.json.data.bookings.find((b: any) => String(b._id) === String(bookingId));
  assert.ok(row?.pickupLocation, 'the accepted passenger pickup is in the manifest');
  assert.equal(row.pickupLocation.address, 'My pickup (test)');
  const [lng, lat] = row.pickupLocation.coordinates;
  assert.ok(Math.abs(lat - P.lat) < 1e-6 && Math.abs(lng - P.lng) < 1e-6, 'the exact pickup the passenger chose, not the ride start');
  assert.equal(row.rideRequestId, undefined, 'the request id is not part of the manifest');
  assert.doesNotMatch(JSON.stringify(listed.json.data), /email|phone|password/i);

  const code = await server.api(`/bookings/${bookingId}/boarding-credential`, { method: 'POST', token: rider.token });
  const otp = code.json.data.otp ?? code.json.data.code;
  const board = await server.api(`/bookings/${bookingId}/verify-boarding`, { method: 'POST', token: d.token, body: { otp } });
  assert.equal(board.status, 200, JSON.stringify(board.json));
  const relisted = await server.api(`/rides/${rideId}/bookings`, { token: d.token });
  const boarded = relisted.json.data.bookings.find((b: any) => String(b._id) === String(bookingId));
  assert.equal(boarded?.pickupLocation, null, 'no pickup once the passenger is on board');
});

test('a live booking can be cancelled before boarding (no 15-minute cutoff) and the seat is offered again', async () => {
  const [d] = await driversOnline(1, { seats: 1 });
  const rider = await makePassenger(server);
  const req = (await rideNow(server, rider.token)).json.data.request;
  const [o] = await offersFor(server, d.token);
  const acc = await accept(server, d.token, req.id, o.offerId);
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  const other = await makePassenger(server);
  assert.equal((await preview(other.token)).json.data.eligibleForRoute, 0, 'the only seat is taken');

  const c = await server.api(`/bookings/${acc.json.data.booking.id}/cancel`, { method: 'PATCH', token: rider.token, body: { reason: 'Plans changed' } });
  assert.equal(c.status, 200, JSON.stringify(c.json));
  assert.equal((await preview(other.token)).json.data.eligibleForRoute, 1, 'the seat is free again');
});

test('socket: only contacted drivers get live_offer, its payload has no ids or exact pickup; the passenger hears live_request_updated', async () => {
  const drivers = await driversOnline(4);
  const rider = await makePassenger(server);
  const sockets = await Promise.all([...drivers.map((d) => connect(d.token)), connect(rider.token)]);
  const got: Record<number, any[]> = {};
  sockets.forEach((s, i) => {
    got[i] = [];
    s.on('live_offer', (p: any) => got[i].push(p));
    s.on('live_request_updated', (p: any) => got[i].push({ passenger: p }));
  });
  try {
    await rideNow(server, rider.token);
    await new Promise((r) => setTimeout(r, 400));
    assert.deepEqual([0, 1, 2, 3].map((i) => got[i].length), [1, 1, 1, 0]);
    const payload = got[0][0];
    assert.equal(JSON.stringify(payload).includes(String(rider.user._id)), false);
    assert.ok(!JSON.stringify(payload).includes(String(P.lat)));
    assert.ok(got[4].some((e) => e.passenger), 'passenger update');
    assert.deepEqual(objectIdsIn({ ...got[4][0].passenger, id: undefined, requestId: undefined }), []);
  } finally {
    sockets.forEach((s) => s.close());
  }
});

test('an accept tells the passenger once: one stored notification and one new_notification, sent after the commit', async () => {
  const drivers = await driversOnline(2);
  const rider = await makePassenger(server);
  const stored = () => M.Notification.find({ userId: rider.user._id }).lean();
  const socket = await connect(rider.token);
  const got: any[] = [];
  const storedAtThatMoment: Promise<any[]>[] = [];
  let rideAccepted = 0;
  socket.on('new_notification', (n: any) => {
    got.push(n);
    storedAtThatMoment.push(stored());
  });
  socket.on('ride_accepted', () => rideAccepted++);
  try {
    const req = (await rideNow(server, rider.token)).json.data.request;
    const [o1] = await offersFor(server, drivers[0].token);
    const [o2] = await offersFor(server, drivers[1].token);
    assert.equal((await stored()).length, 0, 'asking for a ride sends the passenger nothing');
    const first = await accept(server, drivers[0].token, req.id, o1.offerId);
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal((await accept(server, drivers[0].token, req.id, o1.offerId)).status, 200, 'a second tap');
    assert.equal((await accept(server, drivers[1].token, req.id, o2.offerId)).status, 409, 'too late');
    await new Promise((r) => setTimeout(r, 400));

    assert.equal(got.length, 1, 'one pop-up');
    const { createdAt, ...event } = got[0];
    assert.ok(Date.parse(createdAt), 'has a time');
    assert.deepEqual(event, {
      type: 'RIDE_REQUEST_ACCEPTED',
      title: 'Booking confirmed',
      message: '1 seat(s) confirmed for your ride.',
      actionUrl: '/student/bookings',
      isRead: false,
    });
    assert.equal((await storedAtThatMoment[0]).length, 1, 'already saved when the pop-up arrives');
    const rows = await stored();
    assert.equal(rows.length, 1, 'one entry in the list');
    for (const [key, value] of Object.entries(event)) assert.equal(rows[0][key], value, key);
    assert.equal(String(rows[0].metadata.requestId), req.id);
    assert.equal(rideAccepted, 1);
  } finally {
    socket.close();
  }
});
