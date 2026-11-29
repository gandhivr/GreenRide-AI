import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { makeDriver, adminToken, makeRide, makeBooking, makeSos } from './admin-fixtures.js';

let server: TestServer;
let sysTok: string;
let Ride: any;
let GreenPoints: any;
let User: any;

const IST_MS = 330 * 60 * 1000;
const istDateOf = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
/** UTC instant for HH:MM IST on the IST date `daysAgo` days before today (IST). */
function istInstant(daysAgo: number, hh: number, mm: number): Date {
  const today = new Date(Date.now() + IST_MS);
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - daysAgo, hh, mm);
  return new Date(base - IST_MS);
}

let lateNightDate: string;
let driver: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ Ride } = await import('../src/models/ride.model.js'));
  ({ GreenPoints } = await import('../src/models/greenPoints.model.js'));
  ({ User } = await import('../src/models/user.model.js'));
  sysTok = (await adminToken(server, 'system_admin')).token;

  driver = await makeDriver({ status: 'VERIFIED' });
  const place = async (when: Date, patch: Record<string, unknown> = {}) => {
    const r: any = await makeRide(driver);
    await Ride.updateOne({ _id: r._id }, { departureTime: when, ...patch });
    return r;
  };
  // 23:30 IST three days ago -> 18:00 UTC same date; must count on the IST date
  const late = istInstant(3, 23, 30);
  lateNightDate = istDateOf(late);
  await place(late, { rideStatus: 'completed' });
  await place(istInstant(3, 9, 0));
  await place(istInstant(1, 10, 0), { rideStatus: 'completed' });
  await place(istInstant(2, 10, 0), { isDeleted: true }); // excluded
  await place(istInstant(40, 10, 0)); // outside 7d, inside 30d

  const booker: any = await makeDriver({ reg: null });
  const ride: any = await place(istInstant(1, 12, 0));
  await makeBooking(ride, booker.user._id);
  await makeSos(booker.user._id);

  // Leaders: masked names, inactive + admin users excluded
  const mk = async (fullName: string, extra: Record<string, unknown> = {}) =>
    User.create({ fullName, email: `lead.${Math.random().toString(36).slice(2)}@example.edu`, password: 'LeaderFixture123!', isVerified: true, ...extra });
  const top: any = await mk('Aditi Sharma');
  const mid: any = await mk('Rohan');
  const susp: any = await mk('Sus Pended', { accountStatus: 'suspended' });
  const adm: any = await mk('Adm Inn', { role: 'Admin', adminRole: 'support_operator' });
  const pts = (u: any, n: number, when = new Date()) =>
    GreenPoints.create({ userId: u._id, earnedPoints: n, currentBalance: n, reason: 'referral', createdAt: when });
  await pts(top, 500);
  await pts(mid, 100);
  await pts(susp, 9000);
  await pts(adm, 9000);
  await pts(mid, 9999, istInstant(60, 10, 0)); // outside 7d window
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const get = (qs = '', token = sysTok) => server.api(`/admin/dashboard/summary${qs}`, { token });

test('all four admin roles get 200; student 403; no token 401', async () => {
  for (const role of ['system_admin', 'support_operator', 'verification_reviewer', 'safety_operator']) {
    const { token } = await adminToken(server, role);
    assert.equal((await get('?range=7d', token)).status, 200, role);
  }
  const student = await server.login('student@greenride.ai', 'StudentPassword123!');
  assert.equal((await get('?range=7d', student.token)).status, 403);
  assert.equal((await server.api('/admin/dashboard/summary?range=7d')).status, 401);
});

test('invalid range is rejected with 400; default is 7d', async () => {
  assert.equal((await get('?range=1y')).status, 400);
  assert.equal((await get('?range=')).status, 400);
  const def = await get();
  assert.equal(def.status, 200);
  assert.equal(def.json.data.ridesPerDay.length, 7);
});

test('rides bucket on IST dates, zero-fill every day, exclude deleted', async () => {
  const r = await get('?range=7d');
  const d = r.json.data;
  assert.equal(d.range.tz, 'Asia/Kolkata');
  assert.equal(d.ridesPerDay.length, 7);
  assert.equal(d.ridesPerDay[6].date, istDateOf(new Date()));
  const dates = d.ridesPerDay.map((x: any) => x.date);
  assert.deepEqual([...dates].sort(), dates);
  const late = d.ridesPerDay.find((x: any) => x.date === lateNightDate);
  assert.deepEqual(late, { date: lateNightDate, rides: 2, completed: 1 });
  const deletedDay = d.ridesPerDay.find((x: any) => x.date === istDateOf(istInstant(2, 10, 0)));
  assert.equal(deletedDay.rides, 0);
  assert.equal(d.ridesPerDay.reduce((s: number, x: any) => s + x.rides, 0), d.kpis.rides);
  assert.equal(d.kpis.rides, 4);
  assert.equal(d.kpis.completed, 2);
  assert.equal(d.ridesByWeekday.length, 7);
  assert.equal(d.ridesByWeekday.reduce((s: number, x: any) => s + x.rides, 0), 4);
  const wk = new Date(`${lateNightDate}T00:00:00Z`).getUTCDay();
  const label = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][wk];
  assert.ok(d.ridesByWeekday.find((x: any) => x.d === label).rides >= 2);
  assert.equal(d.rideMix.reduce((s: number, x: any) => s + x.value, 0), 4);
  assert.equal(d.rideMix[0].name, 'four_wheeler');
});

test('wider range includes older rides', async () => {
  const d = (await get('?range=30d')).json.data;
  assert.equal(d.ridesPerDay.length, 30);
  assert.equal(d.kpis.rides, 4);
  const d90 = (await get('?range=90d')).json.data;
  assert.equal(d90.ridesPerDay.length, 90);
  assert.equal(d90.kpis.rides, 5);
});

test('kpis: bookings and live SOS counted', async () => {
  const k = (await get('?range=7d')).json.data.kpis;
  assert.equal(k.bookings, 1);
  assert.equal(k.activeSOS, 1);
  for (const key of ['newUsers', 'pendingVerifications', 'co2Kg', 'fuelL']) assert.equal(typeof k[key], 'number', key);
});

test('leaders: masked names, in-range points only, no suspended or admin users', async () => {
  const leaders = (await get('?range=7d')).json.data.leaders;
  assert.deepEqual(
    leaders.map((l: any) => [l.rank, l.displayName, l.points]),
    [[1, 'Aditi S.', 500], [2, 'Rohan', 100]]
  );
  assert.ok(!JSON.stringify(leaders).includes('Sharma'));
  const wide = (await get('?range=90d')).json.data.leaders;
  assert.equal(wide[0].points, 10099);
});
