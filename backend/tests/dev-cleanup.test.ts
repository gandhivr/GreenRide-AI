import './helpers.js';
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setupTestDb, disconnectDb } from './helpers.js';
import { assertLocalDevDb } from '../src/utils/demoSeedGuard.js';
import { classifyTestEmail, parseCliArgs, runCleanup } from '../src/scripts/cleanup-dev-test-data.js';

const TS = '1795889853301';

describe('classifyTestEmail', () => {
  const table: Array<[string, 'protected' | 'test' | 'keep']> = [
    ['student@campus.edu', 'protected'],
    ['driver@campus.edu', 'protected'],
    ['admin@campus.edu', 'protected'],
    ['driver@camous.edu', 'protected'],
    ['student@greenride.ai', 'protected'],
    ['driver@greenride.ai', 'protected'],
    ['admin@greenride.ai', 'protected'],
    ['Student.Test@ljuniversity.edu.in', 'protected'],
    ['driver.test@ljuniversity.edu.in', 'protected'],
    ['harshit.jain@ljku.edu.in', 'keep'],
    ['someone.real@gmail.com', 'keep'],
    [`phase3a_driver_${TS}@ljuniversity.edu.in`, 'test'],
    [`PassA3d_${TS}@campus.edu`, 'test'],
    ['x@phase2test.edu', 'test'],
    ['y@phase1test.com', 'test'],
    ['z@qa.example.edu', 'test'],
    ['w@example.com', 'test'],
    ['driver_@ljku.edu.in', 'keep'],
    ['driver_1234@ljku.edu.in', 'keep'],
    [`driver_${TS}@gmail.com`, 'keep'],
    [`unknownprefix_${TS}@ljku.edu.in`, 'keep'],
    [`driver_${TS}9@ljku.edu.in`, 'keep'],
    ['unverified@campus.edu', 'test'],
    ['driver_test_ahmedabad@greenride.ai', 'test'],
    ['corridor.driver@greenride.ai', 'test'],
    ['hacker@ljinstitutes.edu.in', 'test'],
    ['random@greenride.ai', 'keep'],
  ];
  for (const [email, expected] of table) {
    test(`${email} -> ${expected}`, () => {
      assert.equal(classifyTestEmail(email), expected);
    });
  }
  test('ADMIN_EMAILS entries are protected even on test domains', () => {
    assert.equal(classifyTestEmail('boss@example.com', ['boss@example.com']), 'protected');
  });
  test('null/empty/garbage is keep', () => {
    assert.equal(classifyTestEmail(''), 'keep');
    assert.equal(classifyTestEmail(undefined as any), 'keep');
    assert.equal(classifyTestEmail('no-at-sign'), 'keep');
  });
});

describe('guards', () => {
  const ok = { MONGO_URI: 'mongodb://127.0.0.1:27017/greenride_db', NODE_ENV: 'development' };
  test('local dev URI passes', () => {
    assert.doesNotThrow(() => assertLocalDevDb(ok));
    assert.doesNotThrow(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb://localhost/greenride_db' }));
    assert.doesNotThrow(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb://[::1]:27017/greenride_db' }));
  });
  test('refuses mongodb+srv, remote host, production', () => {
    assert.throws(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb+srv://u:p@cluster.mongodb.net/greenride_db' }), /local/i);
    assert.throws(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb://db.example.com:27017/greenride_db' }), /local/i);
    assert.throws(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb://localhost.evil.com/greenride_db' }), /local/i);
    assert.throws(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb://localhost@evil.com/greenride_db' }), /local/i);
    assert.throws(() => assertLocalDevDb({ ...ok, NODE_ENV: 'production' }), /production/i);
    assert.throws(() => assertLocalDevDb({ MONGO_URI: '' }), /MONGO_URI/);
  });
  test('ALLOW_DEMO_SEED=true does NOT bypass', () => {
    assert.throws(() => assertLocalDevDb({ ...ok, MONGO_URI: 'mongodb://db.example.com/x', ALLOW_DEMO_SEED: 'true' }));
    assert.throws(() => assertLocalDevDb({ ...ok, NODE_ENV: 'production', ALLOW_DEMO_SEED: 'true' }));
  });
  test('parseCliArgs', () => {
    assert.deepEqual(parseCliArgs([]), { apply: false, confirm: undefined, includeOrphans: false, json: false });
    assert.deepEqual(parseCliArgs(['--apply', '--confirm=db', '--include-orphans', '--json']), {
      apply: true,
      confirm: 'db',
      includeOrphans: true,
      json: true,
    });
  });
  test('--apply requires --confirm=<exact db name>', async () => {
    await assert.rejects(runCleanup({ apply: true, includeOrphans: false, json: true }), /--confirm/);
    await assert.rejects(runCleanup({ apply: true, confirm: 'wrong_db', includeOrphans: false, json: true }), /--confirm/);
  });
  test('--apply rejects an empty/missing database name even with an empty --confirm=', async () => {
    const saved = process.env.MONGO_URI;
    const host = new URL(saved!.replace('mongodb://', 'http://')).host;
    try {
      for (const uri of [`mongodb://${host}`, `mongodb://${host}/`, `mongodb://${host}/?directConnection=true`]) {
        process.env.MONGO_URI = uri;
        await assert.rejects(runCleanup({ apply: true, confirm: '', includeOrphans: false, json: true, silent: true }), /database name/i, uri);
        await assert.rejects(runCleanup({ apply: true, includeOrphans: false, json: true, silent: true }), /database name/i, uri);
      }
    } finally {
      process.env.MONGO_URI = saved;
    }
  });
});

describe('integration', () => {
  let m: any;
  let tmpDir: string;
  const ids: Record<string, any> = {};
  const dbName = () => new URL(process.env.MONGO_URI!.replace('mongodb://', 'http://')).pathname.slice(1);
  const col = (name: string) => m.connection.db.collection(name);
  const count = (name: string, q: any = {}) => col(name).countDocuments(q);
  const opts = (extra: any = {}) => ({ apply: false, includeOrphans: false, json: true, reportDir: tmpDir, silent: true, ...extra });

  before(async () => {
    await setupTestDb();
    m = (await import('mongoose')).default;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-test-'));
    const { Types } = m;
    const oid = () => new Types.ObjectId();
    const mkUser = async (email: string, role = 'Student') => {
      const _id = oid();
      await col('users').insertOne({ _id, email, fullName: 'X', password: 'x', role, createdAt: new Date() });
      return _id;
    };
    const demo = await col('users').findOne({ email: 'student@greenride.ai' });
    ids.demo = demo?._id ?? (await mkUser('student@greenride.ai'));
    ids.real = await mkUser('harshit.jain@ljku.edu.in');
    ids.testDriver = await mkUser(`phase3a_driver_${TS}@ljuniversity.edu.in`, 'Driver');
    ids.testPax = await mkUser(`phase3a_student_${TS}@ljuniversity.edu.in`);
    ids.legacy = await mkUser('x@phase2test.edu');
    ids.heldPax = await mkUser(`pass_a_${TS}@campus.edu`);

    ids.testRide = oid();
    ids.realRide = oid();
    ids.realRide2 = oid();
    await col('rides').insertMany([
      { _id: ids.testRide, driverId: ids.testDriver, status: 'completed' },
      { _id: ids.realRide, driverId: ids.real, status: 'upcoming' },
      { _id: ids.realRide2, driverId: ids.real, status: 'upcoming' },
    ]);
    await col('bookings').insertMany([
      { rideId: ids.testRide, passengerId: ids.testPax, driverId: ids.testDriver, bookingStatus: 'completed' },
      { rideId: ids.realRide, passengerId: ids.real, driverId: ids.real, bookingStatus: 'confirmed' },
      { rideId: ids.realRide2, passengerId: ids.heldPax, driverId: ids.real, bookingStatus: 'confirmed' },
    ]);
    await col('riderequests').insertOne({ rideId: ids.testRide, passengerId: ids.testPax });
    await col('chats').insertMany([
      { rideId: ids.testRide, sender: ids.testPax },
      { rideId: ids.realRide, sender: ids.real },
    ]);
    await col('sos').insertOne({ rideId: ids.testRide, userId: ids.testPax });
    await col('ratingreviews').insertOne({ rideId: ids.testRide, driverId: ids.testDriver, passengerId: ids.testPax });
    await col('carbonsavings').insertMany([
      { userId: ids.testPax, rideId: ids.testRide },
      { userId: ids.real, rideId: ids.realRide },
    ]);
    await col('notifications').insertMany([
      { userId: ids.testPax },
      { userId: ids.testDriver },
      { userId: ids.legacy },
      { userId: ids.real },
      { userId: ids.demo },
    ]);
    await col('greenpoints').insertMany([{ userId: ids.testPax }, { userId: ids.real }]);
    await col('greenpointsbalances').insertMany([{ userId: ids.testPax }, { userId: ids.real }]);
    await col('driverprofiles').insertMany([
      { userId: ids.testDriver, drivingLicenseNumber: 'LIC-T' },
      { userId: ids.real, drivingLicenseNumber: 'LIC-R' },
    ]);
    await col('vehicles').insertMany([
      { userId: ids.testDriver, registrationNumber: 'REG-T' },
      { userId: ids.real, registrationNumber: 'REG-R' },
    ]);
    await col('studentprofiles').insertMany([{ userId: ids.testPax, studentId: 'S-T' }, { userId: ids.real, studentId: 'S-R' }]);
    await col('savedroutes').insertMany([{ userId: ids.testPax }, { userId: ids.real }]);
    await col('ridealerts').insertMany([{ passengerId: ids.testPax }, { passengerId: ids.real }]);
    await col('recurringtemplates').insertOne({ driverId: ids.testDriver });
    await col('supportcases').insertMany([{ reporterId: ids.testPax, caseNumber: 'C-T' }, { reporterId: ids.real, caseNumber: 'C-R' }]);
    await col('announcements').insertMany([{ authorId: ids.testDriver }, { authorId: ids.real }]);
    await col('communities').insertOne({ members: [ids.testPax, ids.real] });
    await col('achievements').insertOne({ unlockedUsers: [ids.testPax, ids.real] });
    await col('auditlogs').insertOne({ actorId: ids.testPax, action: 'x' });
    // orphan: notification for a user that does not exist
    await col('notifications').insertOne({ userId: oid(), marker: 'orphan' });
  });

  after(async () => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await disconnectDb();
  });

  test('dry run deletes nothing and reports counts', async () => {
    const before = {
      users: await count('users'),
      rides: await count('rides'),
      bookings: await count('bookings'),
      notifications: await count('notifications'),
    };
    const report = await runCleanup(opts());
    assert.equal(report.mode, 'dry-run');
    assert.equal(report.dbName, dbName());
    assert.equal(await count('users'), before.users);
    assert.equal(await count('rides'), before.rides);
    assert.equal(await count('bookings'), before.bookings);
    assert.equal(await count('notifications'), before.notifications);
    // testDriver, testPax, legacy matched; heldPax held back (live booking on a real ride)
    assert.equal(report.counts.users, 3);
    assert.equal(report.counts.rides, 1);
    assert.ok(report.protectedCount >= 2);
    assert.equal(report.skipped.length, 1);
    assert.match(report.skipped[0].email, /^pass_a_/);
    assert.equal(report.orphans.notifications, 1);
    assert.ok(report.reportPath && fs.existsSync(report.reportPath));
    assert.ok(path.basename(report.reportPath).startsWith('cleanup-'));
  });

  test('apply deletes exactly the test users + cascade, and nothing else', async () => {
    const orphanBefore = await count('notifications', { marker: 'orphan' });
    const report = await runCleanup(opts({ apply: true, confirm: dbName() }));
    assert.equal(report.mode, 'apply');

    for (const k of ['testDriver', 'testPax', 'legacy']) assert.equal(await count('users', { _id: ids[k] }), 0, k);
    for (const k of ['demo', 'real', 'heldPax']) assert.equal(await count('users', { _id: ids[k] }), 1, k);

    assert.equal(await count('rides', { _id: ids.testRide }), 0);
    assert.equal(await count('rides', { _id: { $in: [ids.realRide, ids.realRide2] } }), 2);
    assert.equal(await count('bookings', { rideId: ids.testRide }), 0);
    assert.equal(await count('bookings', { passengerId: ids.testPax }), 0);
    assert.equal(await count('bookings', { passengerId: ids.real, rideId: ids.realRide }), 1);
    assert.equal(await count('bookings', { passengerId: ids.heldPax }), 1);
    assert.equal(await count('riderequests'), 0);
    assert.equal(await count('chats', { rideId: ids.testRide }), 0);
    assert.equal(await count('chats', { rideId: ids.realRide }), 1);
    assert.equal(await count('sos'), 0);
    assert.equal(await count('ratingreviews'), 0);
    assert.equal(await count('carbonsavings'), 1);
    assert.equal(await count('notifications', { userId: { $in: [ids.testPax, ids.testDriver, ids.legacy] } }), 0);
    assert.equal(await count('notifications', { userId: { $in: [ids.real, ids.demo] } }), 2);
    const owners: Array<[string, string]> = [
      ['greenpoints', 'userId'], ['greenpointsbalances', 'userId'], ['studentprofiles', 'userId'], ['savedroutes', 'userId'],
      ['supportcases', 'reporterId'], ['driverprofiles', 'userId'], ['vehicles', 'userId'], ['announcements', 'authorId'],
    ];
    for (const [c, f] of owners) {
      assert.equal(await count(c, { [f]: { $in: [ids.testPax, ids.testDriver] } }), 0, `${c} test data gone`);
      assert.equal(await count(c, { [f]: ids.real }), 1, `${c} real data kept`);
    }
    assert.equal(await count('ridealerts', { passengerId: ids.testPax }), 0);
    assert.equal(await count('ridealerts', { passengerId: ids.real }), 1);
    assert.equal(await count('recurringtemplates'), 0);
    assert.deepEqual((await col('communities').findOne({})).members.map(String), [String(ids.real)]);
    assert.deepEqual((await col('achievements').findOne({})).unlockedUsers.map(String), [String(ids.real)]);
    assert.equal(await count('auditlogs'), 1);
    assert.equal(await count('notifications', { marker: 'orphan' }), orphanBefore);
    const onDisk = JSON.parse(fs.readFileSync(report.reportPath, 'utf8'));
    assert.equal(onDisk.mode, 'apply');
    assert.equal(onDisk.counts.users, 3);
  });

  test('--include-orphans removes orphans on apply; a further run matches no users', async () => {
    const report = await runCleanup(opts({ apply: true, confirm: dbName(), includeOrphans: true }));
    assert.equal(await count('notifications', { marker: 'orphan' }), 0);
    assert.equal(report.counts.users, 0);
    assert.equal(await count('users', { _id: ids.real }), 1);
  });
});

describe('hold rules, protected admins, read-only dry run', () => {
  let m: any;
  let tmpDir: string;
  const ids: Record<string, any> = {};
  const dbName = () => new URL(process.env.MONGO_URI!.replace('mongodb://', 'http://')).pathname.slice(1);
  const col = (name: string) => m.connection.db.collection(name);
  const count = (name: string, q: any = {}) => col(name).countDocuments(q);
  const opts = (extra: any = {}) => ({ apply: false, includeOrphans: false, json: true, reportDir: tmpDir, silent: true, ...extra });
  const T = (n: string) => `phase3a_${n}_${TS}@ljuniversity.edu.in`;

  before(async () => {
    await setupTestDb();
    m = (await import('mongoose')).default;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-holds-'));
    const oid = () => new m.Types.ObjectId();
    const mkUser = async (key: string, email: string, extra: any = {}) => {
      ids[key] = oid();
      await col('users').insertOne({ _id: ids[key], email, fullName: 'X', password: 'x', role: 'Student', createdAt: new Date(), ...extra });
    };
    const mkRide = async (key: string, driver: any) => {
      ids[key] = oid();
      await col('rides').insertOne({ _id: ids[key], driverId: driver, status: 'upcoming' });
    };
    await mkUser('realPax', 'real.person@gmail.com');
    await mkUser('realDriver', 'real.driver@gmail.com', { role: 'Driver' });
    // 1. live (confirmed) bookings across the test/real boundary
    await mkUser('drvLive', T('drv_live'), { role: 'Driver' });
    await mkRide('rideLive', ids.drvLive);
    await col('bookings').insertOne({ rideId: ids.rideLive, passengerId: ids.realPax, driverId: ids.drvLive, bookingStatus: 'confirmed' });
    await mkUser('paxLive', T('pax_live'));
    await mkRide('realRideA', ids.realDriver);
    await col('bookings').insertOne({ rideId: ids.realRideA, passengerId: ids.paxLive, driverId: ids.realDriver, bookingStatus: 'confirmed' });
    // 2. history of any status / other collections by real users on a test driver ride
    await mkUser('drvDone', T('drv_done'), { role: 'Driver' });
    await mkRide('rideDone', ids.drvDone);
    await col('bookings').insertOne({ rideId: ids.rideDone, passengerId: ids.realPax, driverId: ids.drvDone, bookingStatus: 'completed' });
    await mkUser('drvRate', T('drv_rate'), { role: 'Driver' });
    await mkRide('rideRate', ids.drvRate);
    await col('ratingreviews').insertOne({ rideId: ids.rideRate, driverId: ids.drvRate, passengerId: ids.realPax });
    await mkUser('drvCarbon', T('drv_carbon'), { role: 'Driver' });
    await mkRide('rideCarbon', ids.drvCarbon);
    await col('carbonsavings').insertOne({ rideId: ids.rideCarbon, userId: ids.realPax });
    await mkUser('drvChat', T('drv_chat'), { role: 'Driver' });
    await mkRide('rideChat', ids.drvChat);
    await col('chats').insertOne({ rideId: ids.rideChat, sender: ids.realPax });
    // test passenger with a COMPLETED booking on a non-test ride is held too
    await mkUser('paxDone', T('pax_done'));
    await mkRide('realRideB', ids.realDriver);
    await col('bookings').insertOne({ rideId: ids.realRideB, passengerId: ids.paxDone, driverId: ids.realDriver, bookingStatus: 'completed' });
    // clean test pair: deletable
    await mkUser('drvClean', T('drv_clean'), { role: 'Driver' });
    await mkUser('paxClean', T('pax_clean'));
    await mkRide('rideClean', ids.drvClean);
    await col('bookings').insertOne({ rideId: ids.rideClean, passengerId: ids.paxClean, driverId: ids.drvClean, bookingStatus: 'completed' });
    // 3. admins on test-looking emails
    await mkUser('adminRole', 'boss@example.com', { role: 'Admin' });
    await mkUser('adminSub', 'ops@example.com', { role: 'Student', adminRole: 'support_operator' });
  });

  after(async () => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await disconnectDb();
  });

  const heldReasons = (r: any) => new Map<string, string>(r.skipped.map((s: any) => [s.id, s.reason]));

  test('live booking across the test/real boundary holds the test side', async () => {
    const held = heldReasons(await runCleanup(opts()));
    assert.match(held.get(String(ids.drvLive)) || '', /booking/i, 'test driver with real passenger is held');
    assert.match(held.get(String(ids.paxLive)) || '', /booking/i, 'test passenger on real driver ride is held');
  });

  test('real user history (any booking status, rating, carbon, chat) holds the test driver; test passenger on non-test ride held', async () => {
    const r = await runCleanup(opts());
    const held = heldReasons(r);
    assert.match(held.get(String(ids.drvDone)) || '', /booking/i);
    assert.match(held.get(String(ids.drvRate)) || '', /rating/i);
    assert.match(held.get(String(ids.drvCarbon)) || '', /carbon/i);
    assert.match(held.get(String(ids.drvChat)) || '', /chat/i);
    assert.match(held.get(String(ids.paxDone)) || '', /booking/i);
    const matched = new Set(r.matchedUsers.map((u: any) => u.id));
    assert.ok(matched.has(String(ids.drvClean)) && matched.has(String(ids.paxClean)), 'clean pair still matched');
    for (const k of ['drvLive', 'paxLive', 'drvDone', 'drvRate', 'drvCarbon', 'drvChat', 'paxDone']) assert.ok(!matched.has(String(ids[k])), `${k} not matched`);
  });

  test('admins (role Admin or any adminRole) are protected regardless of email', async () => {
    const r = await runCleanup(opts());
    const matched = new Set(r.matchedUsers.map((u: any) => u.id));
    assert.ok(!matched.has(String(ids.adminRole)));
    assert.ok(!matched.has(String(ids.adminSub)));
    assert.ok(r.protectedEmails.includes('boss@example.com'));
    assert.ok(r.protectedEmails.includes('ops@example.com'));
  });

  test('apply keeps every held/protected user and all real history', async () => {
    await runCleanup(opts({ apply: true, confirm: dbName() }));
    for (const k of ['realPax', 'realDriver', 'drvLive', 'paxLive', 'drvDone', 'drvRate', 'drvCarbon', 'drvChat', 'paxDone', 'adminRole', 'adminSub']) {
      assert.equal(await count('users', { _id: ids[k] }), 1, `${k} kept`);
    }
    for (const k of ['rideLive', 'rideDone', 'rideRate', 'rideCarbon', 'rideChat', 'realRideA', 'realRideB']) assert.equal(await count('rides', { _id: ids[k] }), 1, `${k} kept`);
    assert.equal(await count('bookings', { passengerId: ids.realPax }), 2);
    assert.equal(await count('bookings', { passengerId: { $in: [ids.paxLive, ids.paxDone] } }), 2);
    assert.equal(await count('ratingreviews'), 1);
    assert.equal(await count('carbonsavings'), 1);
    assert.equal(await count('chats'), 1);
    for (const k of ['drvClean', 'paxClean']) assert.equal(await count('users', { _id: ids[k] }), 0, `${k} deleted`);
    assert.equal(await count('rides', { _id: ids.rideClean }), 0);
  });

  test('dry run is read-only: creates no collections or indexes (fresh process, fresh DB)', async () => {
    const base = new URL(process.env.MONGO_URI!.replace('mongodb://', 'http://'));
    const uri = `mongodb://${base.host}/cleanup_readonly_test_${Date.now()}${base.search}`;
    const conn = await m.createConnection(uri).asPromise();
    const names = async () => (await conn.db.listCollections().toArray()).map((c: any) => c.name).sort();
    try {
      await conn.collection('users').insertOne({ email: `phase3a_x_${TS}@ljuniversity.edu.in`, role: 'Student' });
      assert.deepEqual(await names(), ['users']);
      assert.equal((await conn.collection('users').indexes()).length, 1); // only _id_
      const dir = path.dirname(fileURLToPath(import.meta.url));
      const script = path.resolve(dir, '../src/scripts/cleanup-dev-test-data.ts');
      const tsx = path.resolve(dir, '../node_modules/tsx/dist/cli.mjs');
      const res = spawnSync(process.execPath, [tsx, script], {
        env: { ...process.env, MONGO_URI: uri, NODE_ENV: 'test' },
        encoding: 'utf8',
        timeout: 90_000,
      });
      assert.equal(res.status, 0, res.stderr + res.stdout);
      const rp = /Report: (.+)/.exec(res.stdout)?.[1]?.trim();
      if (rp) fs.rmSync(rp, { force: true });
      assert.deepEqual(await names(), ['users'], 'no collections created');
      assert.equal((await conn.collection('users').indexes()).length, 1, 'no indexes created');
    } finally {
      await conn.dropDatabase();
      await conn.close();
    }
  });
});
