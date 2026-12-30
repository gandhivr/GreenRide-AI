import './helpers.js';
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';
import { demoReason } from '../src/services/demoAccounts.service.js';
import { collegeEmailDomains } from '../src/utils/collegeEmail.util.js';

const TS = '1795889853301';

describe('demoReason', () => {
  const real = [
    'someone@ljku.edu.in',
    '24000000000001@mail.ljku.edu.in',
    'Some.One@Mail.LJKU.edu.in',
    'student_2024@ljku.edu.in',
    'driver_1234567890@ljku.edu.in',
  ];
  for (const email of real) test(`${email} is a real account`, () => assert.equal(demoReason(email, ['ljku.edu.in']), null));

  const demo: Array<[string, RegExp]> = [
    ['admin@greenride.ai', /built-in/i],
    ['student.test@ljuniversity.edu.in', /built-in/i],
    ['driver@camous.edu', /built-in/i],
    ['someone@gmail.com', /not a college/i],
    ['x@notljku.edu.in', /not a college/i],
    ['x@ljku.edu.in.evil.com', /not a college/i],
    [`phase3a_driver_${TS}@ljku.edu.in`, /test script/i],
    ['', /not a college/i],
  ];
  for (const [email, why] of demo) test(`${email || '(empty)'} is a demo account`, () => assert.match(demoReason(email, ['ljku.edu.in']) || '', why));

  test('a built-in demo account stays one even when its domain is allowed', () => {
    assert.match(demoReason('student.test@ljuniversity.edu.in', ['ljuniversity.edu.in']) || '', /built-in/i);
  });
  test('the college domain is ljku.edu.in unless configured', () => {
    assert.deepEqual(collegeEmailDomains({}), ['ljku.edu.in']);
    assert.deepEqual(collegeEmailDomains({ ALLOWED_EMAIL_DOMAINS: ' LJKU.edu.in, x.ac.in ' }), ['ljku.edu.in', 'x.ac.in']);
  });
});

describe('removing demo accounts', () => {
  let server: TestServer;
  let m: any;
  let sys: { token: string; user: any };
  const ids: Record<string, any> = {};
  const saved = { admins: process.env.ADMIN_EMAILS, domains: process.env.ALLOWED_EMAIL_DOMAINS };
  const col = (name: string) => m.connection.db.collection(name);
  const has = async (key: string, name = 'users') => (await col(name).countDocuments({ _id: ids[key] })) === 1;
  const preview = async (token = sys.token) => server.api('/admin/demo-accounts', { token });
  const remove = (body: unknown, token = sys.token) => server.api('/admin/demo-accounts/remove', { method: 'POST', token, body });

  before(async () => {
    process.env.ALLOWED_EMAIL_DOMAINS = 'ljku.edu.in';
    process.env.ADMIN_EMAILS = 'boss@outside.org';
    await setupTestDb();
    server = await startTestServer();
    m = (await import('mongoose')).default;
    const oid = () => new m.Types.ObjectId();
    const user = async (key: string, email: string, role = 'Student') => {
      ids[key] = oid();
      await col('users').insertOne({ _id: ids[key], email, fullName: key, password: 'x', role, createdAt: new Date() });
    };
    const ride = async (key: string, driver: any) => {
      ids[key] = oid();
      await col('rides').insertOne({ _id: ids[key], driverId: driver, status: 'completed' });
    };
    await user('student', '24000000000001@mail.ljku.edu.in');
    await user('driver', 'real.driver@ljku.edu.in', 'Driver');
    await user('boss', 'boss@outside.org', 'Admin');
    await user('oldAdmin', `admin_${TS}@campus.edu`, 'Admin');
    await user('outsideAdmin', 'helper@outside.org', 'Admin');
    await user('guest', 'guest.lecturer@gmail.com');
    await user('sosGuest', 'sos.guest@gmail.com');
    await col('sos').insertOne({ userId: ids.sosGuest, emergencyStatus: 'resolved' });
    await user('demoDriver', 'demo.driver@campus.edu', 'Driver');
    await user('demoRider', 'demo.rider@campus.edu');
    await user('sharedDriver', 'shared.driver@campus.edu', 'Driver');
    await user('sharedRider', 'shared.rider@campus.edu');
    await user('scripted', `qa_rider_${TS}@ljku.edu.in`);

    // demo driver + demo rider: only demo people on the ride, so everything goes
    await ride('demoRide', ids.demoDriver);
    await col('bookings').insertOne({ rideId: ids.demoRide, passengerId: ids.demoRider, driverId: ids.demoDriver, bookingStatus: 'completed' });
    await col('vehicles').insertOne({ userId: ids.demoDriver, registrationNumber: 'DEMO-1' });
    await col('driverprofiles').insertOne({ userId: ids.demoDriver, drivingLicenseNumber: 'DEMO-1' });
    await col('sos').insertOne({ userId: ids.oldAdmin, emergencyStatus: 'resolved' });
    await col('greenpointsbalances').insertMany([{ userId: ids.demoRider }, { userId: ids.student }]);
    // a real student on a demo driver's ride, and a demo rider on a real driver's ride: both stay
    await ride('sharedRide', ids.sharedDriver);
    await col('bookings').insertOne({ rideId: ids.sharedRide, passengerId: ids.student, driverId: ids.sharedDriver, bookingStatus: 'completed' });
    await ride('realRide', ids.driver);
    await col('bookings').insertOne({ rideId: ids.realRide, passengerId: ids.sharedRider, driverId: ids.driver, bookingStatus: 'confirmed' });
    // a real student's open request that was also sent to the demo driver
    ids.request = oid();
    await col('riderequests').insertOne({
      _id: ids.request, passengerId: ids.student, status: 'pending', eligibleDrivers: [ids.demoDriver, ids.driver], candidateRides: [ids.demoRide, ids.realRide],
    });
    sys = await adminToken(server, 'system_admin');
  });

  after(async () => {
    for (const [key, value] of [['ADMIN_EMAILS', saved.admins], ['ALLOWED_EMAIL_DOMAINS', saved.domains]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await server.close();
    await disconnectDb();
  });

  test('only a System Admin may see or use it', async () => {
    const support = await adminToken(server, 'support_operator');
    assert.equal((await preview(support.token)).status, 403);
    assert.equal((await remove({ ids: [String(ids.demoRider)] }, support.token)).status, 403);
    assert.equal((await server.api('/admin/demo-accounts')).status, 401);
    assert.ok(await has('demoRider'));
  });

  test('the preview lists demo accounts, keeps real ones and changes nothing', async () => {
    const before = await col('users').countDocuments();
    const r = await preview();
    assert.equal(r.status, 200);
    const { remove: gone, keep, collegeAccounts, alsoDeleted } = r.json.data;
    const goneIds = gone.map((x: any) => x.id);
    for (const k of ['demoDriver', 'demoRider', 'scripted', 'oldAdmin']) assert.ok(goneIds.includes(String(ids[k])), `${k} listed`);
    for (const k of ['student', 'driver', 'boss', 'sharedDriver', 'sharedRider']) assert.ok(!goneIds.includes(String(ids[k])), `${k} not listed`);
    assert.ok(!goneIds.includes(String(sys.user._id)), 'never the admin who is asking');
    const why = new Map(keep.map((x: any) => [x.id, x.reason]));
    assert.match(String(why.get(String(ids.boss))), /administrator/i);
    assert.match(String(why.get(String(ids.sharedDriver))), /shares a ride/i);
    assert.match(String(why.get(String(ids.sharedRider))), /shares a ride/i);
    assert.match(String(why.get(String(sys.user._id))), /your own/i);
    assert.equal(collegeAccounts, 2);
    // Only an account that is surely a demo one is marked so; a person with another address is not.
    const isDemo = new Map(gone.map((x: any) => [x.id, x.demo]));
    assert.equal(isDemo.get(String(ids.scripted)), true);
    assert.equal(isDemo.get(String(ids.oldAdmin)), true);
    assert.equal(isDemo.get(String(ids.guest)), false);
    assert.match(String(why.get(String(ids.outsideAdmin))), /administrator/i);
    assert.match(String(why.get(String(ids.sosGuest))), /SOS/);
    // Everything that would be deleted is named, also the records an admin may want to keep.
    for (const label of ['SOS records', 'green points balances']) assert.ok(alsoDeleted.some((x: any) => x.label === label), label);
    assert.ok(alsoDeleted.some((x: any) => x.label === 'rides' && x.count >= 1));
    assert.equal(await col('users').countDocuments(), before);
    assert.ok(!JSON.stringify(r.json).includes('password'));
  });

  test('a list of accounts is required', async () => {
    const before = await col('users').countDocuments();
    for (const body of [{}, { ids: [] }, { ids: 'all' }, { ids: [{ $ne: null }] }]) assert.equal((await remove(body)).status, 400, JSON.stringify(body));
    assert.equal(await col('users').countDocuments(), before);
  });

  test('real, configured and shared accounts stay even when their ids are sent', async () => {
    const before = await col('users').countDocuments();
    const r = await remove({ ids: ['student', 'driver', 'boss', 'outsideAdmin', 'sosGuest', 'sharedDriver', 'sharedRider'].map((k) => String(ids[k])).concat(String(sys.user._id)) });
    assert.equal(r.status, 200);
    assert.equal(r.json.data.removed, 0);
    assert.equal(await col('users').countDocuments(), before);
  });

  test('a demo driver whose demo rider was not confirmed stays too', async () => {
    const r = await remove({ ids: [String(ids.demoDriver)] });
    assert.equal(r.json.data.removed, 0);
    assert.ok(await has('demoDriver'));
    assert.ok(await has('demoRide', 'rides'));
  });

  test('an account that was not ticked stays when the others go', async () => {
    const r = await remove({ ids: [String(ids.scripted)] });
    assert.equal(r.json.data.removed, 1);
    assert.ok(await has('guest'));
    assert.ok(await has('demoRider'));
  });

  test('confirmed accounts go with their data; real people and their history stay; it is audited', async () => {
    const list = (await preview()).json.data.remove.map((x: any) => x.id);
    const r = await remove({ ids: list });
    assert.equal(r.status, 200);
    assert.equal(r.json.data.removed, list.length);
    for (const k of ['demoDriver', 'demoRider', 'scripted', 'oldAdmin']) assert.ok(!(await has(k)), `${k} removed`);
    for (const k of ['student', 'driver', 'boss', 'sharedDriver', 'sharedRider']) assert.ok(await has(k), `${k} kept`);
    assert.ok(!(await has('demoRide', 'rides')));
    assert.ok(await has('sharedRide', 'rides'));
    assert.ok(await has('realRide', 'rides'));
    assert.equal(await col('vehicles').countDocuments({ userId: ids.demoDriver }), 0);
    assert.equal(await col('driverprofiles').countDocuments({ userId: ids.demoDriver }), 0);
    assert.equal(await col('bookings').countDocuments({ passengerId: ids.demoRider }), 0);
    assert.equal(await col('bookings').countDocuments({ passengerId: ids.student }), 1);
    assert.equal(await col('greenpointsbalances').countDocuments({ userId: ids.student }), 1);
    const request = await col('riderequests').findOne({ _id: ids.request });
    assert.deepEqual(request.eligibleDrivers.map(String), [String(ids.driver)]);
    assert.deepEqual(request.candidateRides.map(String), [String(ids.realRide)]);
    const log = await col('auditlogs').findOne({ action: 'DEMO_ACCOUNTS_REMOVED' }, { sort: { _id: -1 } });
    assert.equal(log.metadata.count, list.length);
    assert.ok(log.metadata.emails.includes('demo.driver@campus.edu'));
    assert.equal((await preview()).json.data.remove.length, 0, 'nothing left to remove');
    assert.equal((await server.api('/auth/me', { token: sys.token })).status, 200, 'the admin is still signed in');
  });

  test('every demo login that the seed scripts create is locked when it still has its public password', async () => {
    const { lockPublicDemoAccounts } = await import('../src/services/demoAccountLockdown.service.js');
    const { User } = await import('../src/models/user.model.js');
    await User.create({ fullName: 'Demo Driver', email: 'driver@camous.edu', password: 'Password123!', role: 'Driver', isVerified: true });
    await lockPublicDemoAccounts();
    const locked = await User.findOne({ email: 'driver@camous.edu' }).select('+password');
    assert.equal(await locked!.comparePassword('Password123!'), false);
  });
});
