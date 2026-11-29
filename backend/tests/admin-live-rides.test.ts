import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { makeDriver, adminToken, makeRide, makeBooking, makeSos } from './admin-fixtures.js';

let server: TestServer;
let sysTok: string;
let Ride: any, AuditLog: any, Booking: any, SOS: any;
let AdminRidesService: any;
const tag = `Lv${Date.now().toString(36)}`;
const R: Record<string, any> = {};
const DAY = 86400000;

/** A time inside today's IST day (noon IST) +/- day offsets. */
function istNoon(dayOffset = 0): Date {
  const IST = 330 * 60000;
  const istNow = new Date(Date.now() + IST);
  const startIstDay = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
  return new Date(startIstDay + dayOffset * DAY + 12 * 3600000 - IST);
}

async function mk(key: string, status: string, departure: Date, extra: Record<string, any> = {}) {
  const d = await makeDriver({ status: 'VERIFIED', name: `${tag} ${key}` });
  const ride = await makeRide(d);
  await Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: status, departureTime: departure, ...extra } });
  R[key] = { ride, driver: d };
}

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ Ride } = await import('../src/models/ride.model.js'));
  ({ AuditLog } = await import('../src/models/auditLog.model.js'));
  ({ Booking } = await import('../src/models/booking.model.js'));
  ({ SOS } = await import('../src/models/sos.model.js'));
  ({ AdminRidesService } = await import('../src/services/adminRides.service.js'));
  sysTok = (await adminToken(server, 'system_admin')).token;

  const gps = {
    currentLocation: { location: { type: 'Point', coordinates: [72.51234, 23.04567] } },
    locationUpdatedAt: new Date(Date.now() - 30000),
  };
  await mk('ongoing', 'ongoing', istNoon(-1), gps); // live regardless of day
  await mk('enroute', 'driver_en_route', istNoon(0));
  await mk('upcomingToday', 'upcoming', istNoon(0));
  await mk('scheduledToday', 'scheduled', istNoon(0));
  await mk('upcomingYesterday', 'upcoming', istNoon(-1));
  await mk('upcomingTomorrow', 'upcoming', istNoon(1));
  await mk('completed', 'completed', istNoon(0));
  await mk('cancelled', 'cancelled', istNoon(0));
  await mk('deleted', 'ongoing', istNoon(0), { isDeleted: true });

  const p1 = await makeDriver({ status: 'VERIFIED', name: `${tag} pass1` });
  const p2 = await makeDriver({ status: 'VERIFIED', name: `${tag} pass2` });
  const b1 = await makeBooking(R.ongoing.ride, p1.user._id);
  await Booking.updateOne({ _id: b1._id }, { $set: { rideOTPHash: 'secret-hash', boardedAt: new Date() } });
  await makeBooking(R.ongoing.ride, p2.user._id);
  await makeSos(p1.user._id).then((s: any) => SOS.updateOne({ _id: s._id }, { $set: { rideId: R.ongoing.ride._id } }));
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const live = (token = sysTok) => server.api('/admin/rides/live', { token });
const mine = (r: any) => (r.json.data.rides as any[]).filter((x) => x.driver.name.startsWith(tag));
const keyOf = (row: any) => row.driver.name.replace(`${tag} `, '');

test('non-monitor roles and students are forbidden', async () => {
  for (const role of ['support_operator', 'verification_reviewer']) {
    const t = (await adminToken(server, role)).token;
    assert.equal((await live(t)).status, 403, role);
    assert.equal((await server.api(`/admin/rides/${R.ongoing.ride._id}`, { token: t })).status, 403, role);
  }
  const noRole = (await adminToken(server, undefined)).token;
  assert.equal((await live(noRole)).status, 403);
  assert.equal((await server.api('/admin/rides/live')).status, 401);
});

test('safety_operator can monitor', async () => {
  const t = (await adminToken(server, 'safety_operator')).token;
  assert.equal((await live(t)).status, 200);
});

test('status/today filter: live + today upcoming/scheduled only, live first', async () => {
  const r = await live();
  assert.equal(r.status, 200);
  const rows = mine(r);
  assert.deepEqual(rows.map(keyOf).sort(), ['enroute', 'ongoing', 'scheduledToday', 'upcomingToday']);
  const order = rows.map((x) => x.status);
  const firstUpcoming = order.findIndex((s) => s === 'upcoming' || s === 'scheduled');
  assert.ok(order.slice(0, firstUpcoming).every((s) => s === 'ongoing' || s === 'driver_en_route'));
});

test('row shape, counts, SOS flag, exact coords for system_admin, no OTP fields', async () => {
  const row = mine(await live()).find((x) => keyOf(x) === 'ongoing');
  assert.equal(row.id, String(R.ongoing.ride._id));
  assert.equal(row.vehicle.model, 'Nexon');
  assert.equal(row.passengerCount, 2);
  assert.equal(row.sos.active, true);
  assert.equal(row.sos.count, 1);
  assert.equal(row.location.precision, 'exact');
  assert.equal(row.location.lat, 23.04567);
  assert.equal(row.location.lng, 72.51234);
  assert.ok(row.gpsAgeSec >= 29 && row.gpsAgeSec < 120);
  assert.equal(row.route.from, 'Campus Gate');
  const noGps = mine(await live()).find((x) => keyOf(x) === 'enroute');
  assert.equal(noGps.location, null);
  assert.equal(noGps.gpsAgeSec, null);
  assert.equal(noGps.sos.active, false);
  const text = JSON.stringify(await live().then((r) => r.json));
  assert.ok(!/rideOTP|OTPHash|secret-hash|password/i.test(text));
});

test('coarse precision for roles without ridesExactLocation (service)', async () => {
  const res = await AdminRidesService.listLive('support_operator');
  const row = (res.rides as any[]).find((x) => x.id === String(R.ongoing.ride._id));
  assert.equal(row.location.precision, 'coarse');
  assert.equal(row.location.lat, 23.046);
  assert.equal(row.location.lng, 72.512);
});

test('detail: passengers, timeline, SOS, no secrets, writes audit row', async () => {
  const { user: admin, token } = await adminToken(server, 'system_admin');
  const r = await server.api(`/admin/rides/${R.ongoing.ride._id}`, { token });
  assert.equal(r.status, 200);
  const d = r.json.data;
  assert.equal(d.passengers.length, 2);
  assert.ok(d.passengers.some((p: any) => p.boardedAt));
  assert.equal(d.sos.length, 1);
  assert.ok(Array.isArray(d.timeline) && d.timeline.length > 0);
  assert.ok(d.timeline.some((t: any) => t.event === 'sos_triggered'));
  assert.ok(!/rideOTP|OTPHash|secret-hash/i.test(JSON.stringify(r.json)));
  const audit = await AuditLog.findOne({ adminId: admin._id, action: 'ADMIN_RIDE_VIEWED' }).lean();
  assert.ok(audit);
  assert.equal(audit.targetType, 'RIDE');
  assert.equal(audit.targetId, String(R.ongoing.ride._id));
});

test('detail 404 for unknown or malformed id', async () => {
  assert.equal((await server.api('/admin/rides/64b000000000000000000000', { token: sysTok })).status, 404);
  assert.equal((await server.api('/admin/rides/not-an-id', { token: sysTok })).status, 404);
});

test('a live ride with an active SOS is never cut off by 200+ upcoming rides today', async () => {
  const base = await makeDriver({ status: 'VERIFIED', name: `${tag} bulkbase` });
  const tmpl = (await makeRide(base)).toObject();
  const startOfDay = istNoon(0).getTime() - 12 * 3600000;
  const docs = Array.from({ length: 205 }, (_, i) => {
    const { _id, createdAt, updatedAt, ...rest } = tmpl as any;
    return { ...rest, rideStatus: 'upcoming', departureTime: new Date(startOfDay + 60000 + i * 1000) };
  });
  await Ride.insertMany(docs);
  // Departs late in the day, so a naive sort-then-limit would drop it.
  await mk('lateLiveSos', 'ongoing', new Date(startOfDay + DAY - 60000));
  const p = await makeDriver({ status: 'VERIFIED', name: `${tag} sosuser` });
  const s = await makeSos(p.user._id);
  await SOS.updateOne({ _id: s._id }, { $set: { rideId: R.lateLiveSos.ride._id } });

  const r = await live();
  assert.equal(r.status, 200);
  const rows = r.json.data.rides as any[];
  assert.ok(rows.length <= 200, `limit respected, got ${rows.length}`);
  const idx = rows.findIndex((x) => x.id === String(R.lateLiveSos.ride._id));
  assert.ok(idx >= 0, 'live SOS ride is present');
  assert.equal(rows[idx].sos.active, true);
  assert.ok(rows.slice(0, idx).every((x) => ['active', 'ongoing', 'driver_en_route', 'driver_arrived'].includes(x.status)), 'live rides come first');
});
