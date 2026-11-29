import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { io as ioClient } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

let server: TestServer;
let M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.Announcement = (await import('../src/models/announcement.model.js')).Announcement;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
  M.fanout = await import('../src/services/announcementFanout.service.js');
  M.Cron = (await import('../src/services/rideCron.service.js')).RideCronService;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
});

after(async () => {
  await server.close();
  await disconnectDb();
});

let n = 0;
async function makeUser(role: 'Student' | 'Driver', extra: Record<string, any> = {}) {
  const uniq = `${Date.now().toString(36)}${++n}`;
  const email = `ann.${uniq}@ljuniversity.edu.in`;
  const user = await M.User.create({
    fullName: `Ann ${role} ${uniq}`,
    email,
    password: 'AnnFixture123!',
    role,
    isVerified: true,
    ...extra,
  });
  return user;
}

async function loginAs(user: any) {
  return (await server.login(user.email, 'AnnFixture123!')).token;
}

async function create(token: string, body: Record<string, unknown>) {
  return server.api('/admin/announcements', { method: 'POST', token, body });
}

async function createAndFanout(token: string, body: Record<string, unknown>) {
  const r = await create(token, body);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const id = r.json.data.announcement._id as string;
  await M.fanout.fanOutAnnouncement(id);
  return id;
}

async function waitFor(fn: () => Promise<boolean>, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('waitFor timed out');
}

const has = (userId: any, announcementId: string) =>
  M.Notification.countDocuments({ userId, announcementId });

test('create returns 201 with queued fanout and writes an audit row', async () => {
  const { token, user } = await adminToken(server, 'support_operator');
  const r = await create(token, { title: 'Hello campus', body: 'Shuttle schedule changed', audience: 'ALL' });
  assert.equal(r.status, 201);
  assert.equal(r.json.data.fanout, 'queued');
  assert.equal(r.json.data.announcement.fanoutStatus, 'pending');
  const row = await M.AuditLog.findOne({ action: 'ANNOUNCEMENT_CREATED', adminId: user._id });
  assert.ok(row);
});

test('audience targeting: STUDENTS reaches students not drivers; ALL reaches both', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const driver = await makeUser('Driver');

  const sId = await createAndFanout(token, { title: 'Students only', body: 'Only for students', audience: 'STUDENTS' });
  assert.equal(await has(student._id, sId), 1);
  assert.equal(await has(driver._id, sId), 0);

  const dId = await createAndFanout(token, { title: 'Drivers only', body: 'Only for drivers', audience: 'DRIVERS' });
  assert.equal(await has(student._id, dId), 0);
  assert.equal(await has(driver._id, dId), 1);

  const aId = await createAndFanout(token, { title: 'Everyone', body: 'For everybody here', audience: 'ALL' });
  assert.equal(await has(student._id, aId), 1);
  assert.equal(await has(driver._id, aId), 1);

  const a = await M.Announcement.findById(aId);
  assert.equal(a.fanoutStatus, 'done');
  assert.ok(a.deliveredCount >= 2);
  const copy = await M.Notification.findOne({ userId: student._id, announcementId: aId });
  assert.equal(copy.category, 'SYSTEM');
  assert.equal(copy.actionUrl, '/student/notifications');
  assert.ok(await M.AuditLog.findOne({ action: 'ANNOUNCEMENT_FANOUT_COMPLETED', targetId: aId }));
});

test('opted-out, suspended and unverified users get nothing', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const optedOut = await makeUser('Student', { notificationPreferences: { categories: { systemAnnouncements: false } } });
  const noInApp = await makeUser('Student', { notificationPreferences: { channels: { inApp: false } } });
  const suspended = await makeUser('Student', { accountStatus: 'suspended' });
  const unverified = await makeUser('Student', { isVerified: false });
  const ok = await makeUser('Student');
  const id = await createAndFanout(token, { title: 'Filtering', body: 'Who receives this?', audience: 'STUDENTS' });
  assert.equal(await has(optedOut._id, id), 0);
  assert.equal(await has(noInApp._id, id), 0);
  assert.equal(await has(suspended._id, id), 0);
  assert.equal(await has(unverified._id, id), 0);
  assert.equal(await has(ok._id, id), 1);
});

test('running fan-out twice creates no duplicates', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const id = await createAndFanout(token, { title: 'Idempotent', body: 'Only once please', audience: 'STUDENTS' });
  const before = await M.Notification.countDocuments({ announcementId: id });
  await M.fanout.fanOutAnnouncement(id);
  assert.equal(await M.Notification.countDocuments({ announcementId: id }), before);
  assert.equal(await has(student._id, id), 1);
  const a = await M.Announcement.findById(id);
  assert.equal(a.deliveredCount, before);
});

test('a connected student receives new_notification over socket.io', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const studentToken = await loginAs(student);
  const socket = ioClient(server.baseUrl, { auth: { token: studentToken }, transports: ['websocket'] });
  try {
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', () => resolve());
      socket.on('connect_error', reject);
    });
    const received = new Promise<any>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('no new_notification received')), 5000);
      socket.on('new_notification', (p) => { clearTimeout(t); resolve(p); });
    });
    await createAndFanout(token, { title: 'Live push', body: 'Delivered over the socket', audience: 'STUDENTS' });
    const payload = await received;
    assert.equal(payload.title, 'Live push');
    assert.equal(payload.category, 'SYSTEM');
  } finally {
    socket.close();
  }
});

test('GET /announcements requires authentication', async () => {
  const r = await server.api('/announcements');
  assert.equal(r.status, 401);
});

test('student GET sees only STUDENTS+ALL, non-expired, non-archived, without author', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const studentToken = await loginAs(student);
  const mk = async (title: string, audience: string, extra: Record<string, unknown> = {}) => {
    const r = await create(token, { title, body: `${title} body text`, audience, ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.data.announcement._id as string;
  };
  await mk('vis-students', 'STUDENTS');
  await mk('vis-all', 'ALL');
  await mk('vis-drivers', 'DRIVERS');
  const archivedId = await mk('vis-archived', 'ALL');
  await server.api(`/admin/announcements/${archivedId}`, { method: 'DELETE', token });
  const expiredId = await mk('vis-expired', 'ALL');
  await M.Announcement.updateOne({ _id: expiredId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

  const r = await server.api('/announcements?audience=DRIVERS', { token: studentToken });
  assert.equal(r.status, 200);
  const titles = r.json.data.announcements.map((a: any) => a.title).filter((t: string) => t.startsWith('vis-')).sort();
  assert.deepEqual(titles, ['vis-all', 'vis-students']);
  for (const a of r.json.data.announcements) {
    assert.ok(a.authorId === undefined || typeof a.authorId === 'string', 'author is not populated');
  }
});

test('support_operator can create and archive; safety_operator is 403', async () => {
  const support = await adminToken(server, 'support_operator');
  const safety = await adminToken(server, 'safety_operator');
  const r = await create(support.token, { title: 'Support post', body: 'Posted by support', audience: 'ALL' });
  assert.equal(r.status, 201);
  const id = r.json.data.announcement._id;

  assert.equal((await create(safety.token, { title: 'Nope nope', body: 'Not allowed here', audience: 'ALL' })).status, 403);
  assert.equal((await server.api('/admin/announcements', { token: safety.token })).status, 403);
  assert.equal((await server.api(`/admin/announcements/${id}`, { method: 'DELETE', token: safety.token })).status, 403);

  const list = await server.api('/admin/announcements', { token: support.token });
  assert.equal(list.status, 200);
  assert.ok(list.json.data.announcements.some((a: any) => a._id === id && a.fanoutStatus && 'deliveredCount' in a));

  const del = await server.api(`/admin/announcements/${id}`, { method: 'DELETE', token: support.token });
  assert.equal(del.status, 200);
  const stored = await M.Announcement.findById(id);
  assert.ok(stored.archivedAt);
  assert.ok(await M.AuditLog.findOne({ action: 'ANNOUNCEMENT_ARCHIVED', targetId: id }));
  const list2 = await server.api('/admin/announcements', { token: support.token });
  assert.ok(list2.json.data.announcements.some((a: any) => a._id === id && a.archivedAt), 'archived still listed for admins');
});

test('archiving leaves already delivered copies', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const id = await createAndFanout(token, { title: 'Archive me', body: 'Copies must survive', audience: 'STUDENTS' });
  await server.api(`/admin/announcements/${id}`, { method: 'DELETE', token });
  assert.equal(await has(student._id, id), 1);
});

test('bad payloads are rejected with 400', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const bad: Record<string, unknown>[] = [
    {},
    { title: 'ab', body: 'long enough body', audience: 'ALL' },
    { title: 'Valid title', body: 'abc', audience: 'ALL' },
    { title: 'Valid title', body: 'long enough body', audience: 'EVERYONE' },
    { title: 'Valid title', body: 'long enough body', audience: 'ALL', expiresAt: new Date(Date.now() - 60000).toISOString() },
    { title: 'Valid title', body: 'long enough body', audience: 'ALL', expiresAt: 'not-a-date' },
    { title: 'x'.repeat(201), body: 'long enough body', audience: 'ALL' },
    { title: 'Valid title', body: 'y'.repeat(2001), audience: 'ALL' },
  ];
  for (const body of bad) {
    const r = await create(token, body);
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 80));
  }
});

test('rate limit: the 11th announcement in an hour is 429', async () => {
  const { token } = await adminToken(server, 'support_operator');
  for (let i = 0; i < 10; i++) {
    const r = await create(token, { title: `Burst ${i} title`, body: 'Burst body text', audience: 'ALL' });
    assert.equal(r.status, 201, `#${i + 1}`);
  }
  const r = await create(token, { title: 'Burst 11 title', body: 'Burst body text', audience: 'ALL' });
  assert.equal(r.status, 429);
});

test('expiry cleanup deletes UNREAD copies only (and cron tick runs it)', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const unread = await makeUser('Student');
  const read = await makeUser('Student');
  const id = await createAndFanout(token, { title: 'Expiring soon', body: 'Will expire shortly', audience: 'STUDENTS' });
  await M.Notification.updateOne({ userId: read._id, announcementId: id }, { $set: { isRead: true } });
  await M.Announcement.updateOne({ _id: id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

  await M.Cron.autoExpireOutdatedRides(0);
  assert.equal(await has(unread._id, id), 0);
  assert.equal(await has(read._id, id), 1);
});

test('cron resumes announcements stuck pending for over 2 minutes', async () => {
  const { token, user } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const a = await M.Announcement.create({
    title: 'Stuck one', body: 'Stuck body text', targetAudience: 'STUDENTS', authorId: user._id,
  });
  await M.Announcement.updateOne({ _id: a._id }, { $set: { updatedAt: new Date(Date.now() - 5 * 60000) } }, { timestamps: false });
  await M.Cron.autoExpireOutdatedRides(0);
  await waitFor(async () => (await M.Announcement.findById(a._id)).fanoutStatus === 'done');
  assert.equal(await has(student._id, a._id), 1);
  void token;
});

test('live push carries the REAL notification _id and mark-read works with it', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const student = await makeUser('Student');
  const studentToken = await loginAs(student);
  const socket = ioClient(server.baseUrl, { auth: { token: studentToken }, transports: ['websocket'] });
  try {
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', () => resolve());
      socket.on('connect_error', reject);
    });
    const received = new Promise<any>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('no new_notification received')), 5000);
      socket.on('new_notification', (p) => { clearTimeout(t); resolve(p); });
    });
    const id = await createAndFanout(token, { title: 'Real id push', body: 'Has a real id', audience: 'STUDENTS' });
    const payload = await received;
    assert.ok(mongoose.isValidObjectId(payload._id) && String(payload._id).length === 24, `bad _id ${payload._id}`);
    const stored = await M.Notification.findOne({ _id: payload._id, userId: student._id, announcementId: id });
    assert.ok(stored, 'pushed _id exists in the DB for this user');
    const r = await server.api(`/notifications/${payload._id}/read`, { method: 'PATCH', token: studentToken });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal((await M.Notification.findById(payload._id)).isRead, true);
  } finally {
    socket.close();
  }
});

// Logins are rate limited per IP in tests, so the new tests share one system admin login.
let sysLogin: Promise<Awaited<ReturnType<typeof adminToken>>> | undefined;
const sharedSys = () => (sysLogin ??= adminToken(server, 'system_admin'));

test('failed fan-outs are retried up to 3 attempts, then left alone', async () => {
  const { user } = await sharedSys();
  const student = await makeUser('Student');
  const old = new Date(Date.now() - 5 * 60000);
  const mk = async (attempts: number) => {
    const a = await M.Announcement.create({
      title: `Failed ${attempts}`, body: 'Failed body text', targetAudience: 'STUDENTS', authorId: user._id,
      fanoutStatus: 'failed', fanoutAttempts: attempts,
    });
    await M.Announcement.updateOne({ _id: a._id }, { $set: { updatedAt: old, fanoutHeartbeatAt: old } }, { timestamps: false });
    return a._id;
  };
  const retry = await mk(1);
  const exhausted = await mk(3);
  await M.fanout.resumeStuckFanouts();
  assert.equal((await M.Announcement.findById(retry)).fanoutStatus, 'done');
  assert.equal(await has(student._id, retry), 1);
  assert.equal((await M.Announcement.findById(retry)).fanoutAttempts, 2);
  const ex = await M.Announcement.findById(exhausted);
  assert.equal(ex.fanoutStatus, 'failed');
  assert.equal(ex.fanoutAttempts, 3);
  assert.equal(await has(student._id, exhausted), 0);
});

test('a pending announcement with a fresh heartbeat is NOT resumed', async () => {
  const { user } = await sharedSys();
  const student = await makeUser('Student');
  const a = await M.Announcement.create({
    title: 'In flight', body: 'Slow fan-out body', targetAudience: 'STUDENTS', authorId: user._id,
  });
  await M.Announcement.updateOne(
    { _id: a._id },
    { $set: { updatedAt: new Date(Date.now() - 10 * 60000), fanoutHeartbeatAt: new Date() } },
    { timestamps: false }
  );
  await M.fanout.resumeStuckFanouts();
  assert.equal(await has(student._id, a._id), 0);
  assert.equal((await M.Announcement.findById(a._id)).fanoutStatus, 'pending');
});

test('resume is capped at 3 per tick and concurrent resumes never double-claim', async () => {
  const { user } = await sharedSys();
  await M.Announcement.updateMany({ fanoutStatus: { $in: ['pending', 'failed'] } }, { $set: { fanoutStatus: 'done' } });
  const old = new Date(Date.now() - 5 * 60000);
  for (let i = 0; i < 5; i++) {
    const a = await M.Announcement.create({ title: `Cap tick ${i}`, body: 'Cap tick body', targetAudience: 'STUDENTS', authorId: user._id });
    await M.Announcement.updateOne({ _id: a._id }, { $set: { updatedAt: old, fanoutHeartbeatAt: old } }, { timestamps: false });
  }
  assert.equal(await M.fanout.resumeStuckFanouts(), 3, 'at most 3 per tick');
  const [x, y] = await Promise.all([M.fanout.resumeStuckFanouts(), M.fanout.resumeStuckFanouts()]);
  assert.equal(x + y, 2, `the remaining 2 are claimed exactly once: ${x}+${y}`);
});

test('the 20k cap is surfaced: capped flag on the announcement and in the audit metadata', async () => {
  const { token } = await sharedSys();
  await makeUser('Student');
  await makeUser('Student');
  process.env.ANNOUNCEMENT_FANOUT_CAP = '1';
  try {
    const id = await createAndFanout(token, { title: 'Capped one', body: 'Only one recipient', audience: 'STUDENTS' });
    const a = await M.Announcement.findById(id);
    assert.equal(a.capped, true);
    assert.equal(a.deliveredCount, 1);
    const row = await M.AuditLog.findOne({ action: 'ANNOUNCEMENT_FANOUT_COMPLETED', targetId: id });
    assert.equal(row.metadata.capped, true);
    const list = await server.api('/admin/announcements', { token });
    assert.equal(list.json.data.announcements.find((x: any) => x._id === id).capped, true);
  } finally {
    delete process.env.ANNOUNCEMENT_FANOUT_CAP;
  }
  const id2 = await createAndFanout(token, { title: 'Uncapped', body: 'Everyone gets it', audience: 'STUDENTS' });
  assert.notEqual((await M.Announcement.findById(id2)).capped, true);
});

test('rate limit is atomic: 15 parallel POSTs by one admin -> exactly 10 created, 5 are 429', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const results = await Promise.all(
    Array.from({ length: 15 }, (_, i) => create(token, { title: `Parallel ${i} title`, body: 'Parallel body text', audience: 'ALL' }))
  );
  const ok = results.filter((r) => r.status === 201).length;
  const limited = results.filter((r) => r.status === 429).length;
  assert.equal(ok, 10, results.map((r) => r.status).join(','));
  assert.equal(limited, 5);
});
