/**
 * M6 live commute: the driver's online session (plan §3 M6 6a, 6g; sign-off R6, R7).
 * Go online once for a direction from the saved commute, heartbeat, staleness, expiry, offline.
 */
import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { makeActiveDriver } from './affiliation-fixtures.js';
import { makeLiveDriver, goOnline, heartbeat, onlineAt, istClock, GATE, H, P, P2, VERIFIED_AFFILIATION, objectIdsIn } from './live-fixtures.js';

process.env.LIVE_COMMUTE_ENABLED = 'true';

let server: TestServer;
const M: Record<string, any> = {};

/** Move the live clock (offers, heartbeats, expiry) without real waiting. */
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
async function endAllSessions() {
  const coll = mongoose.connection.collection('commutesessions');
  await coll.updateMany({ status: 'online' }, { $set: { status: 'ended', endReason: 'driver_offline' } }).catch(() => undefined);
}

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.User = (await import('../src/models/user.model.js')).User;
  M.RecurringTemplate = (await import('../src/models/recurringTemplate.model.js')).RecurringTemplate;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
});

beforeEach(async () => {
  process.env.LIVE_COMMUTE_ENABLED = 'true';
  await resetClock();
  await endAllSessions();
});

after(async () => {
  await resetClock();
  await server.close();
  await disconnectDb();
});

test('flag off: every live action is 404 LIVE_COMMUTE_DISABLED and the state reads say enabled:false', async () => {
  const d = await makeLiveDriver(server);
  process.env.LIVE_COMMUTE_ENABLED = 'false';
  try {
    for (const [method, path] of [
      ['POST', '/commute/live/online'],
      ['POST', '/commute/live/heartbeat'],
      ['POST', '/commute/live/offline'],
      ['POST', '/ride-requests/live/preview'],
      ['POST', '/ride-requests/live'],
      ['GET', '/ride-requests/live/offers'],
    ] as const) {
      const r = await server.api(path, { method, token: d.token, body: method === 'POST' ? {} : undefined });
      assert.equal(r.status, 404, `${method} ${path}: ${JSON.stringify(r.json)}`);
      assert.equal(r.json?.code, 'LIVE_COMMUTE_DISABLED', `${method} ${path}`);
    }
    const state = await server.api('/commute/live', { token: d.token });
    assert.equal(state.status, 200, JSON.stringify(state.json));
    assert.equal(state.json.data.enabled, false);
    assert.equal(state.json.data.session, null);
    // The saved commute (scheduled side) still works.
    const profile = await server.api('/commute/profile', { token: d.token });
    assert.equal(profile.status, 200);
  } finally {
    process.env.LIVE_COMMUTE_ENABLED = 'true';
  }
});

test('to_campus: one tap creates an online session and an instant ride from the home area (snapped) to the gate', async () => {
  const d = await makeLiveDriver(server, { seats: 2 });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const { session, ride, rideOrigin } = r.json.data;
  assert.equal(session.status, 'online');
  assert.equal(session.direction, 'to_campus');
  assert.equal(session.phase, 'moving', 'a to_campus session needs GPS from the start');
  assert.equal(session.destination.gateId, GATE.id);
  assert.match(session.origin.label, /Home area/);
  assert.equal(session.seatsOffered, 2);
  assert.equal(session.eligible, false, 'not eligible until a fresh GPS fix arrives');
  assert.equal(session.ineligibleReason, 'gps_required');
  assert.equal(rideOrigin, 'created');

  const doc = await M.Ride.findById(ride.id).lean();
  assert.equal(doc.rideType, 'instant');
  assert.equal(doc.availableSeats, 2);
  assert.equal(doc.destination.gateId, GATE.id);
  assert.ok(Math.abs(doc.departureTime.getTime() - Date.now()) < 5 * 60 * 1000, 'departs now');
  const [lng, lat] = doc.source.location.coordinates;
  assert.ok(lng !== H.lng || lat !== H.lat, 'the exact home point is never stored on the live ride');
  assert.ok(Math.hypot((lat - H.lat) * 111_000, (lng - H.lng) * 102_000) <= 500, 'home area is snapped within ~500 m');

  // Template + IST occurrence fields only when the routine has no occurrence of that commute today.
  const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
  const tpl = await M.RecurringTemplate.findOne({ driverId: d.user._id }).lean();
  const occurrence = await M.Ride.exists({ _id: { $ne: doc._id }, recurringTemplateId: tpl._id, occurrenceDate: today, commuteType: 'morning' });
  if (occurrence) {
    assert.equal(doc.recurringTemplateId, undefined);
  } else {
    assert.equal(String(doc.recurringTemplateId), String(tpl._id));
    assert.equal(doc.occurrenceDate, today);
    assert.equal(doc.commuteType, 'morning');
  }

  const hb = await heartbeat(server, d.token, H);
  assert.equal(hb.status, 200, JSON.stringify(hb.json));
  assert.equal(hb.json.data.eligible, true);
  assert.equal(hb.json.data.phase, 'moving');

  const again = await goOnline(server, d.token);
  assert.equal(again.status, 409, JSON.stringify(again.json));
  assert.equal(again.json.code, 'ALREADY_ONLINE');

  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.status, 200);
  assert.equal(state.json.data.enabled, true);
  assert.equal(state.json.data.session.id, session.id);
});

test('go online refuses: no saved commute, more seats than the vehicle has, the legacy default home', async () => {
  const bare = await makeActiveDriver(server, { affiliation: VERIFIED_AFFILIATION, email: `live.bare.${Date.now()}@greenride.test` });
  const noProfile = await goOnline(server, bare.token);
  assert.equal(noProfile.status, 409, JSON.stringify(noProfile.json));
  assert.equal(noProfile.json.code, 'COMMUTE_PROFILE_REQUIRED');

  const d = await makeLiveDriver(server);
  const tooMany = await goOnline(server, d.token, { seats: 9 });
  assert.equal(tooMany.status, 400, JSON.stringify(tooMany.json));
  assert.equal(tooMany.json.code, 'SEATS_EXCEED_CAPACITY');

  const legacy = await makeLiveDriver(server, { home: { lat: 23.0378, lng: 72.6322 } });
  const home = await goOnline(server, legacy.token);
  assert.equal(home.status, 409, JSON.stringify(home.json));
  assert.equal(home.json.code, 'HOME_AREA_REQUIRED');
  assert.equal(await M.Ride.countDocuments({ driverId: legacy.user._id, rideType: 'instant' }), 0);
});

test('from_campus (evening): waits at the gate without GPS, departAt within 30 min, arrival never at the origin gate', async () => {
  const d = await makeLiveDriver(server);
  const late = await goOnline(server, d.token, { direction: 'from_campus', departInMin: 45 });
  assert.equal(late.status, 400, JSON.stringify(late.json));
  assert.equal(late.json.code, 'DEPART_AT_OUT_OF_RANGE');

  const r = await goOnline(server, d.token, { direction: 'from_campus', departInMin: 10 });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const { session, ride } = r.json.data;
  assert.equal(session.phase, 'waiting_at_origin');
  assert.equal(session.origin.gateId, GATE.id);
  const departAt = new Date(session.departAt).getTime();
  assert.ok(Math.abs(departAt - (Date.now() + 10 * 60_000)) < 60_000, 'departs in ~10 min');
  const doc = await M.Ride.findById(ride.id).lean();
  assert.equal(doc.source.gateId, GATE.id, 'the ride starts at the gate');
  assert.equal(doc.departureTime.getTime(), departAt);

  // No GPS while waiting indoors: a plain heartbeat keeps the driver eligible.
  const hb = await heartbeat(server, d.token);
  assert.equal(hb.status, 200, JSON.stringify(hb.json));
  assert.equal(hb.json.data.phase, 'waiting_at_origin');
  assert.equal(hb.json.data.eligible, true);
  assert.equal(hb.json.data.gpsState, 'not_needed');

  // GPS at the origin gate is NOT an arrival.
  const atGate = await heartbeat(server, d.token, GATE);
  assert.equal(atGate.json.data.phase, 'waiting_at_origin');
  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session.status, 'online');

  // > 250 m from the gate → moving (GPS now required).
  const away = await heartbeat(server, d.token, P);
  assert.equal(away.json.data.phase, 'moving');
});

test('from_campus switches to moving at departAt + 10 min even without GPS', async () => {
  const d = await makeLiveDriver(server);
  const r = await goOnline(server, d.token, { direction: 'from_campus', departInMin: 0 });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  await advance(10 * 60_000 + 5_000);
  await heartbeat(server, d.token);
  await sweep();
  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session.phase, 'moving');
  assert.equal(state.json.data.session.eligible, false);
  assert.equal(state.json.data.session.ineligibleReason, 'gps_required');
});

test('to_campus arrival at the destination gate ends the session (an unbooked created ride goes with it)', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await onlineAt(server, d.token, H);
  const hb = await heartbeat(server, d.token, { lat: GATE.lat + 0.001, lng: GATE.lng });
  assert.equal(hb.status, 200, JSON.stringify(hb.json));
  assert.equal(hb.json.data.phase, 'arrived');
  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session, null, 'no online session after arrival');
  assert.equal(state.json.data.lastSession?.endReason, 'arrived');
  const doc = await M.Ride.findById(ride.id).lean();
  assert.equal(doc.rideStatus, 'cancelled', 'nobody booked it, so it does not linger as an open ride');
});

test('app closed: excluded after 60 s, ended after 300 s; an unbooked created ride is then cancelled', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await onlineAt(server, d.token, H);
  await advance(61_000);
  let state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session.eligible, false);
  assert.match(state.json.data.session.ineligibleReason, /gps_stale|app_inactive/);

  await advance(240_000); // 301 s in total
  await sweep();
  state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session, null);
  assert.equal(state.json.data.lastSession?.endReason, 'heartbeat_lost');
  const doc = await M.Ride.findById(ride.id).lean();
  assert.equal(doc.rideStatus, 'cancelled', 'an unbooked ride created by the session goes with it');
});

test('session expires after 90 min; extend is capped at 120 min', async () => {
  const d = await makeLiveDriver(server);
  const { session } = await onlineAt(server, d.token, H);
  const started = new Date(session.startedAt).getTime();
  assert.equal(new Date(session.expiresAt).getTime() - started, 90 * 60_000);

  const ext = await server.api('/commute/live/extend', { method: 'POST', token: d.token, body: { minutes: 60 } });
  assert.equal(ext.status, 200, JSON.stringify(ext.json));
  assert.equal(new Date(ext.json.data.session.expiresAt).getTime() - started, 120 * 60_000, 'never past 120 min');

  // The app keeps sending heartbeats (every few minutes here), so only the time limit can end it.
  for (let t = 0; t < 120; t += 4) {
    await advance(4 * 60_000);
    await heartbeat(server, d.token, H);
  }
  await advance(60_000); // 121 min
  await sweep();
  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session, null);
  assert.equal(state.json.data.lastSession?.endReason, 'expired');
});

test('go offline: ends the session and cancels only the unbooked ride it created', async () => {
  const d = await makeLiveDriver(server);
  const { ride } = await onlineAt(server, d.token, H);
  const off = await server.api('/commute/live/offline', { method: 'POST', token: d.token });
  assert.equal(off.status, 200, JSON.stringify(off.json));
  assert.equal(off.json.data.session.status, 'ended');
  assert.equal(off.json.data.session.endReason, 'driver_offline');
  assert.equal(off.json.data.ride.cancelled, true);
  assert.equal((await M.Ride.findById(ride.id).lean()).rideStatus, 'cancelled');
});

test('a passenger account cannot go online or heartbeat', async () => {
  const { makePassenger } = await import('./live-fixtures.js');
  const p = await makePassenger(server);
  const r = await goOnline(server, p.token);
  assert.equal(r.status, 403, JSON.stringify(r.json));
  const hb = await heartbeat(server, p.token, H);
  assert.ok([403, 409].includes(hb.status), JSON.stringify(hb.json));
});

test('N64: scheduled rides from a saved commute show a home area, never the exact home; a public meeting point stays exact', async () => {
  const save = async (token: string, vehicleId: string, homeAddress: string, home: { lat: number; lng: number }) =>
    server.api('/commute/profile', {
      method: 'POST',
      token,
      body: {
        homeAddress,
        homeLat: home.lat,
        homeLng: home.lng,
        collegeAddress: 'LJ Campus Main Gate',
        collegeLat: GATE.lat,
        collegeLng: GATE.lng,
        collegeGateId: GATE.id,
        morningDepartureTime: istClock(5),
        eveningReturnTime: istClock(6),
        activeDays: [0, 1, 2, 3, 4, 5, 6],
        availableSeats: 2,
        vehicleId,
      },
    });
  const homeEnd = (r: any) => (r.commuteType === 'evening' ? r.destination : r.source);

  // A private home with a typed street address (synthetic).
  const d = await makeActiveDriver(server, { affiliation: VERIFIED_AFFILIATION });
  const typed = '12 Private Lane, Test Society (synthetic)';
  const saved = await save(d.token, String(d.vehicle._id), typed, H);
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  const rides = await M.Ride.find({ driverId: d.user._id, recurringRide: true }).lean();
  assert.ok(rides.some((r: any) => r.commuteType === 'morning') && rides.some((r: any) => r.commuteType === 'evening'), 'both directions generated');
  for (const r of rides) {
    const end = homeEnd(r);
    const [lng, lat] = end.location.coordinates;
    assert.ok(lng !== H.lng || lat !== H.lat, `${r.commuteType}: never the exact home point`);
    assert.ok(Math.hypot((lat - H.lat) * 111_000, (lng - H.lng) * 102_000) <= 500, `${r.commuteType}: within the ~500 m home area`);
    assert.match(end.address, /^Home area/);
    assert.doesNotMatch(end.address, /Private Lane/);
  }
  assert.doesNotMatch(JSON.stringify(saved.json.data.upcomingRides), /Private Lane/, 'the rides in the save response carry no typed address');
  const own = await server.api('/commute/profile', { token: d.token });
  assert.equal(own.json.data.profile.homeLocation.address, typed, "the driver's own form still shows what they saved");

  // Going online uses the same home area as the scheduled rides (so reuse keeps matching).
  const on = await goOnline(server, d.token);
  assert.equal(on.status, 201, JSON.stringify(on.json));
  // The routine's rides are 5-6 h away, outside the reuse window, so this is a new ride snapped on its own.
  assert.equal(on.json.data.rideOrigin, 'created');
  assert.ok(!rides.some((r: any) => String(r._id) === String(on.json.data.ride.id)), 'a separate live ride');
  const live = await M.Ride.findById(on.json.data.ride.id).lean();
  assert.deepEqual(live.source.location.coordinates, homeEnd(rides[0]).location.coordinates);

  // A home saved at a public meeting point (Iscon Cross Roads) is public already: kept exactly, by its public name.
  const m = await makeActiveDriver(server, { affiliation: VERIFIED_AFFILIATION });
  const atIscon = await save(m.token, String(m.vehicle._id), 'Iscon Cross Roads', { lat: 23.0273, lng: 72.5075 });
  assert.equal(atIscon.status, 200, JSON.stringify(atIscon.json));
  const iscon = await M.Ride.find({ driverId: m.user._id, recurringRide: true }).lean();
  assert.ok(iscon.length > 0);
  for (const r of iscon) {
    assert.equal(homeEnd(r).address, 'Iscon Cross Roads');
    assert.deepEqual(homeEnd(r).location.coordinates, [72.5075, 23.0273]);
  }
});

test('N64: a routine created through the API leaves out route points and stops near the home, whichever end the home is', async () => {
  const point = (p: { lat: number; lng: number }) => ({ type: 'Point', coordinates: [p.lng, p.lat] });
  const metresFromHome = (c: number[]) => Math.hypot((c[1] - H.lat) * 111_000, (c[0] - H.lng) * 102_000);
  const nearHome = { lat: H.lat - 0.002, lng: H.lng - 0.0013 }; // ~260 m from H, on the way to the gate
  const homeLoc = { address: '12 Private Lane (synthetic)', location: point(H) };
  const gateLoc = { address: 'LJ Campus Main Gate', location: point(GATE), gateId: GATE.id };
  const route = [H, nearHome, P, P2, GATE].map((p) => [p.lng, p.lat]);
  const stops = [
    { name: 'Private Lane corner (synthetic)', location: point(nearHome), stopOrder: 1 },
    { name: 'Midway stop (synthetic)', location: point(P2), stopOrder: 2 },
  ];

  for (const homeAtStart of [true, false]) {
    const d = await makeActiveDriver(server, { affiliation: VERIFIED_AFFILIATION });
    const r = await server.api('/commute/recurring-templates', {
      method: 'POST',
      token: d.token,
      body: {
        name: 'API routine (synthetic)',
        vehicleId: String(d.vehicle._id),
        source: homeAtStart ? homeLoc : gateLoc,
        destination: homeAtStart ? gateLoc : homeLoc,
        intermediateStops: homeAtStart ? stops : [...stops].reverse().map((s, i) => ({ ...s, stopOrder: i + 1 })),
        coordinates: homeAtStart ? route : [...route].reverse(),
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        departureTime: istClock(5),
        returnDepartureTime: istClock(6),
        commuteType: 'both',
        availableSeats: 2,
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const rides = await M.Ride.find({ driverId: d.user._id, recurringRide: true }).lean();
    assert.ok(rides.length > 0, 'rides generated');
    for (const ride of rides) {
      const label = `home at ${homeAtStart ? 'start' : 'end'}, ${ride.commuteType}`;
      assert.doesNotMatch(JSON.stringify(ride), /Private Lane/, `${label}: no typed home address or private stop`);
      const ends = [ride.source, ride.destination];
      const home = ends.find((e: any) => !e.gateId);
      assert.ok(home && ends.some((e: any) => e.gateId === GATE.id), `${label}: one end is the gate`);
      assert.ok(metresFromHome(home.location.coordinates) > 0 && metresFromHome(home.location.coordinates) <= 500, `${label}: home end is the area`);
      assert.match(home.address, /^Home area/);
      for (const c of ride.coordinates ?? []) assert.ok(metresFromHome(c) > 500, `${label}: no route point inside the home area`);
      for (const s of ride.intermediateStops ?? []) assert.ok(metresFromHome(s.location.coordinates) > 500, `${label}: no stop inside the home area`);
      assert.ok((ride.intermediateStops ?? []).some((s: any) => s.name === 'Midway stop (synthetic)'), `${label}: stops away from home are kept`);
      assert.ok((ride.coordinates ?? []).length >= 2, `${label}: the rest of the route is kept`);
    }
  }
});

test('session views carry no passenger or other-driver identifiers', async () => {
  const d = await makeLiveDriver(server);
  await onlineAt(server, d.token, H);
  const state = await server.api('/commute/live', { token: d.token });
  const ids = objectIdsIn(state.json.data.session).filter((id) => id !== state.json.data.session.id && id !== state.json.data.session.rideId);
  assert.deepEqual(ids, [], 'only the session and its own ride id');
});
