import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// SOS is switched off by default (college decision, 9 Dec 2026). These tests check the SOS code itself,
// so they switch it on; tests/sos-disabled.test.ts covers the default.
process.env.SOS_ENABLED = 'true';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

/**
 * M4 (failing-first for F1/F2/N14): an SOS shows each stage only when there is evidence for it —
 * staff alerted in the app (Safety Operators + System Admins only), staff who had it open, the
 * mail provider's real answer (simulated is never "sent"; a failure is retried and recovers),
 * acknowledgement and resolution — and the reporter can reload and still see it.
 */
let srv: TestServer;
const M: Record<string, any> = {};
const sockets: Socket[] = [];
let n = 0;

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.SOS = (await import('../src/models/sos.model.js')).SOS;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  M.Sos = (await import('../src/services/sos.service.js')).SosService;
  M.Email = (await import('../src/services/email.service.js')).EmailService;
});
after(async () => {
  for (const s of sockets) s.close();
  delete process.env.ADMIN_ALERT_EMAIL;
  await srv.close();
  await disconnectDb();
});

function connect(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(srv.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(s);
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}
async function student() {
  const email = `sos.status.${Date.now().toString(36)}${++n}@ljuniversity.edu.in`;
  await M.User.create({ fullName: `Synthetic Reporter ${n}`, email, password: 'SosStatus-1', isVerified: true });
  return (await srv.login(email, 'SosStatus-1')).token;
}
const staffCount = () =>
  M.User.countDocuments({ role: 'Admin', accountStatus: 'active', adminRole: { $in: ['safety_operator', 'system_admin'] } });

test('stages carry their own evidence; only Safety/System staff are alerted; live push counted', async () => {
  const safety = await adminToken(srv, 'safety_operator');
  await adminToken(srv, 'system_admin'); // no app open
  const support = await adminToken(srv, 'support_operator');
  const safetySocket = await connect(safety.token);
  const pushed = new Promise<any>((resolve) => safetySocket.once('sos_alert', resolve));

  const token = await student();
  const reporterSocket = await connect(token);
  const statusPush = new Promise<any>((resolve) => reporterSocket.once('sos_status_updated', resolve));
  const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'harassment' } });
  assert.ok([200, 201].includes(r.status), JSON.stringify(r.json));
  const incident = r.json.data.incident;

  const expectedStaff = await staffCount();
  assert.equal(incident.delivery.staffNotified.count, expectedStaff, 'in-app alerts = Safety + System admins');
  assert.equal(incident.delivery.liveDelivered.count, 1, 'only the Safety Operator had the app open');
  assert.equal(incident.delivery.email.status, 'not_configured', 'no alert inbox configured');
  assert.equal((await pushed).incidentId, incident._id, 'live push reached the open app');
  assert.equal((await statusPush).delivery.staffNotified.count, expectedStaff, 'reporter gets the stage update');
  assert.equal(await M.Notification.countDocuments({ userId: support.user._id, type: 'ADMIN_SOS_ALERT' }), 0, 'support operators are not SOS responders');

  const mine = await srv.api('/sos/mine', { token });
  assert.equal(mine.status, 200);
  assert.equal(mine.json.data.incident._id, incident._id, 'a reload shows the alert again');
  const reporterId = (await M.SOS.findById(incident._id)).userId;
  const note = await M.Notification.findOne({ userId: reporterId, type: 'SOS_ALERT' }).sort({ createdAt: -1 });
  assert.match(note.message, /Sent to \d+ GreenRide safety staff\. If you are in danger, call 112\./);
  assert.doesNotMatch(note.message, /campus security/i);
});

/** The alert email is sent in the background now (review #25): wait for its recorded outcome. */
async function emailOf(id: string, until: (status: string) => boolean = (st) => st !== 'sending') {
  for (let i = 0; i < 100; i++) {
    const doc = await M.SOS.findById(id);
    const email = doc?.delivery?.email;
    if (email?.status && until(email.status)) return email;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('alert email outcome never recorded');
}
function stubMailer(behaviour: (n: number) => any) {
  const sent: string[] = [];
  let calls = 0;
  const original = (M.Email as any).getTransporter;
  (M.Email as any).getTransporter = () => ({
    async sendMail(mail: { to: string }) {
      sent.push(mail.to);
      calls += 1;
      return behaviour(calls);
    },
  });
  return { sent, calls: () => calls, restore: () => ((M.Email as any).getTransporter = original) };
}

test('with no mail provider the alert email is "simulated", never reported as sent (N14)', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  try {
    const r = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'medical' } });
    assert.ok(['sending', 'simulated'].includes(r.json.data.incident.delivery.email.status), 'the response does not wait for the mail provider');
    const email = await emailOf(r.json.data.incident._id);
    assert.equal(email.status, 'simulated');
    assert.equal(email.messageId, undefined);
  } finally {
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('a failed alert email is retried and recovers; the reporter sees each attempt', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const mail = stubMailer((n) => {
    if (n === 1) throw new Error('provider unavailable (synthetic)');
    return { messageId: '<synthetic-1@greenride.test>' };
  });
  try {
    const token = await student();
    const reporterSocket = await connect(token);
    const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
    const first = await emailOf(r.json.data.incident._id);
    assert.equal(first.status, 'failed');
    assert.equal(first.attempts, 1);
    assert.ok(first.nextAttemptAt, 'retry scheduled');

    const update = new Promise<any>((resolve) => reporterSocket.on('sos_status_updated', (x: any) => x.delivery?.email?.status === 'accepted' && resolve(x)));
    // Two overlapping runs claim the incident once (review #22).
    const [a, b] = await Promise.all([
      M.Sos.retryFailedAlertEmails(new Date(Date.now() + 5 * 60_000)),
      M.Sos.retryFailedAlertEmails(new Date(Date.now() + 5 * 60_000)),
    ]);
    assert.equal(a + b, 1, 'sent once');
    const after = await M.SOS.findById(r.json.data.incident._id);
    assert.equal(after.delivery.email.status, 'accepted');
    assert.equal(after.delivery.email.messageId, '<synthetic-1@greenride.test>');
    assert.equal(after.delivery.email.attempts, 2);
    assert.equal(mail.calls(), 2);
    assert.equal((await update).delivery.email.status, 'accepted', 'reporter sees the recovery');
    assert.deepEqual([...new Set(mail.sent)], ['safety-inbox@greenride.test'], 'only the configured (synthetic) inbox');
  } finally {
    mail.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('review #21/#23: no retry once staff responded; no address any more means "could not be sent"', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const mail = stubMailer(() => {
    throw new Error('provider unavailable (synthetic)');
  });
  try {
    const safety = await adminToken(srv, 'safety_operator');
    const r1 = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'other' } });
    assert.equal((await emailOf(r1.json.data.incident._id)).status, 'failed');
    assert.equal((await srv.api(`/sos/${r1.json.data.incident._id}/acknowledge`, { method: 'PATCH', token: safety.token })).status, 200);
    assert.equal((await M.SOS.findById(r1.json.data.incident._id)).delivery.email.status, 'stopped');
    const callsBefore = mail.calls();
    await M.Sos.retryFailedAlertEmails(new Date(Date.now() + 60 * 60_000));
    assert.equal(mail.calls(), callsBefore, 'no CRITICAL email after staff acknowledged');

    const r2 = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'other' } });
    assert.equal((await emailOf(r2.json.data.incident._id)).status, 'failed');
    delete process.env.ADMIN_ALERT_EMAIL;
    await M.Sos.retryFailedAlertEmails(new Date(Date.now() + 60 * 60_000));
    assert.equal((await M.SOS.findById(r2.json.data.incident._id)).delivery.email.status, 'gave_up');
  } finally {
    mail.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('review #17/#24: the reporter never receives staff names or internal mail errors', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const mail = stubMailer(() => {
    throw new Error('SMTP 535 secret-host.internal rejected credentials (synthetic)');
  });
  try {
    const token = await student();
    const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
    await emailOf(r.json.data.incident._id);
    const safety = await adminToken(srv, 'safety_operator');
    await srv.api(`/sos/${r.json.data.incident._id}/acknowledge`, { method: 'PATCH', token: safety.token });
    const own = await srv.api(`/sos/${r.json.data.incident._id}`, { token });
    assert.equal(own.status, 200);
    const raw = JSON.stringify(own.json) + JSON.stringify(r.json);
    assert.ok(!raw.includes('secret-host.internal'), 'no provider error text');
    assert.ok(!raw.includes('Admin safety_operator'), 'no staff name');
    assert.equal(own.json.data.delivery.email.lastError, undefined);
  } finally {
    mail.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('acknowledged and resolved appear only after a Safety Operator acts; closed alerts age out of "mine"', async () => {
  const safety = await adminToken(srv, 'safety_operator');
  const token = await student();
  const reporterSocket = await connect(token);
  const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
  const id = r.json.data.incident._id;
  assert.equal(r.json.data.incident.acknowledgedAt ?? null, null);

  const acked = new Promise<any>((resolve) => reporterSocket.once('sos_status_updated', resolve));
  assert.equal((await srv.api(`/sos/${id}/acknowledge`, { method: 'PATCH', token: safety.token })).status, 200);
  assert.ok((await acked).acknowledgedAt, 'acknowledgement pushed to the reporter');

  const resolved = await srv.api(`/sos/${id}/resolve`, { method: 'PATCH', token: safety.token, body: { resolutionNotes: 'Called the student; safe (synthetic)', status: 'resolved' } });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.json));
  const mine = await srv.api('/sos/mine', { token });
  assert.equal(mine.json.data.incident.emergencyStatus, 'resolved');
  await M.SOS.updateOne({ _id: id }, { $set: { resolvedAt: new Date(Date.now() - 25 * 3600_000) } });
  assert.equal((await srv.api('/sos/mine', { token })).json.data.incident, null);
});

// --- re-review (sos-and-harnesses) ---

/** Holds every alert email in flight until the test releases it. */
function holdEmails() {
  const original = M.Email.sendEmergencyAlert;
  const pending: { resolve: (v: any) => void; reject: (e: any) => void }[] = [];
  M.Email.sendEmergencyAlert = () => new Promise((resolve, reject) => pending.push({ resolve, reject }));
  return { pending, restore: () => (M.Email.sendEmergencyAlert = original) };
}
const settle = () => new Promise((r) => setTimeout(r, 400));

test('review #23: an alert email that ends after staff responded never overwrites "stopped"', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const held = holdEmails();
  try {
    const safety = await adminToken(srv, 'safety_operator');
    const r = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'other' } });
    const id = r.json.data.incident._id;
    assert.equal(held.pending.length, 1, 'the email is in flight');
    assert.equal((await srv.api(`/sos/${id}/acknowledge`, { method: 'PATCH', token: safety.token })).status, 200);
    assert.equal((await M.SOS.findById(id)).delivery.email.status, 'stopped');
    held.pending[0].reject(new Error('SMTP timeout (synthetic)'));
    await settle();
    const email = (await M.SOS.findById(id)).delivery.email;
    assert.equal(email.status, 'stopped', 'a late failure does not bring back "failed; retrying"');
    assert.equal(email.nextAttemptAt, undefined, 'no retry is scheduled');

    // A late success is still recorded: the email really went out.
    const r2 = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'other' } });
    const id2 = r2.json.data.incident._id;
    await srv.api(`/sos/${id2}/acknowledge`, { method: 'PATCH', token: safety.token });
    held.pending[1].resolve({ status: 'accepted', messageId: '<late@greenride.test>' });
    await settle();
    assert.equal((await M.SOS.findById(id2)).delivery.email.status, 'accepted');
  } finally {
    held.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('a "sending" claim left by a crash is reclaimed as a failed attempt and retried', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const held = holdEmails();
  try {
    const token = await student();
    const reporterSocket = await connect(token);
    const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
    const id = r.json.data.incident._id;
    assert.equal((await M.SOS.findById(id)).delivery.email.status, 'sending');
    // The process "died" mid-send: nothing will ever write this attempt's result. Age the claim.
    const old = new Date(Date.now() - 10 * 60_000);
    await M.SOS.collection.updateOne({ _id: (await M.SOS.findById(id))._id }, { $set: { 'delivery.email.claimedAt': old } });
    held.restore();
    const mail = stubMailer(() => ({ messageId: '<recovered@greenride.test>' }));
    const pushed = new Promise<any>((resolve) =>
      reporterSocket.on('sos_status_updated', (x: any) => x._id === id && x.delivery?.email?.status === 'accepted' && resolve(x)),
    );
    try {
      await M.Sos.retryFailedAlertEmails(new Date());
      const email = (await M.SOS.findById(id)).delivery.email;
      assert.equal(email.status, 'accepted', 'the stuck email was retried');
      assert.equal(email.attempts, 2, 'the interrupted attempt counts as a failed one');
      assert.equal(mail.calls(), 1);
      assert.equal((await pushed).delivery.email.status, 'accepted', 'the reporter no longer sees "Sending..."');
      // The interrupted attempt's result, if it ever arrives, changes nothing.
      held.pending[0]?.reject(new Error('late (synthetic)'));
      await settle();
      assert.equal((await M.SOS.findById(id)).delivery.email.status, 'accepted');
    } finally {
      mail.restore();
    }

    // A claim that was the last allowed attempt ends as "could not be sent".
    const held2 = holdEmails();
    try {
      const r2 = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'other' } });
      const doc2 = await M.SOS.findById(r2.json.data.incident._id);
      await M.SOS.collection.updateOne({ _id: doc2._id }, { $set: { 'delivery.email.attempts': 4, 'delivery.email.claimedAt': old } });
      await M.Sos.retryFailedAlertEmails(new Date());
      const email2 = (await M.SOS.findById(doc2._id)).delivery.email;
      assert.equal(email2.status, 'gave_up');
      assert.equal(email2.attempts, 5);
    } finally {
      held2.restore();
    }
  } finally {
    held.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('every recorded change carries a higher version (an older response never wins on the page)', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  try {
    const safety = await adminToken(srv, 'safety_operator');
    const token = await student();
    const reporterSocket = await connect(token);
    const simulated = new Promise<any>((resolve) =>
      reporterSocket.on('sos_status_updated', (x: any) => x.delivery?.email?.status === 'simulated' && resolve(x)),
    );
    const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
    const v1 = r.json.data.incident.version;
    assert.equal(typeof v1, 'number', 'the reporter view carries a version');
    const pushed = await simulated;
    assert.equal(pushed._id, r.json.data.incident._id);
    assert.ok(pushed.version > v1, `email outcome (v${pushed.version}) is newer than the trigger response (v${v1})`);
    const acked = new Promise<any>((resolve) => reporterSocket.on('sos_status_updated', (x: any) => x.acknowledgedAt && resolve(x)));
    await srv.api(`/sos/${r.json.data.incident._id}/acknowledge`, { method: 'PATCH', token: safety.token });
    assert.ok((await acked).version > pushed.version, 'acknowledgement is newer still');
  } finally {
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('review #26: an alert whose staff alerts are not recorded yet has no email verdict', async () => {
  const token = await student();
  const me = (await srv.api('/auth/me', { token })).json.data.user;
  // Created, but alertResponders has not written the delivery evidence yet (the alerting window).
  const doc = await M.SOS.create({ userId: me._id, actorRole: 'passenger', emergencyType: 'other', emergencyStatus: 'triggered' });
  const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.isDuplicate, true);
  assert.equal(r.json.data.incident._id, String(doc._id));
  assert.equal(r.json.data.incident.delivery.recordedAt, undefined);
  assert.notEqual(r.json.data.incident.delivery.email.status, 'not_configured', 'not "not set up" before anything was tried');
});

test('review #27: an open alert is shown before a newer closed one', async () => {
  const token = await student();
  const open = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
  const ownerId = (await M.SOS.findById(open.json.data.incident._id)).userId;
  const mongoose = (await import('mongoose')).default;
  // A newer ride SOS (raised from the track page) that staff already resolved.
  await M.SOS.create({
    userId: ownerId,
    rideId: new mongoose.Types.ObjectId(),
    actorRole: 'passenger',
    emergencyType: 'other',
    emergencyStatus: 'resolved',
    resolvedAt: new Date(),
    createdAt: new Date(Date.now() + 60_000),
  });
  const mine = await srv.api('/sos/mine', { token });
  assert.equal(mine.json.data.incident._id, open.json.data.incident._id, 'the open alert stays on screen');
  assert.equal(mine.json.data.incident.emergencyStatus, 'triggered');
});

test('review #40: Notification and email both failing still records the SOS and the email failure', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const originalCreate = M.Notification.create;
  const originalSend = M.Email.sendEmergencyAlert;
  let emailCalls = 0;
  M.Notification.create = async () => {
    throw new Error('SIMULATED NOTIFICATION OUTAGE');
  };
  M.Email.sendEmergencyAlert = async () => {
    emailCalls += 1;
    throw new Error('SIMULATED SMTP OUTAGE');
  };
  try {
    const r = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'harassment' } });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.data.incident.emergencyStatus, 'triggered');
    assert.equal(r.json.data.incident.delivery.staffNotified.count, 0, 'no in-app alert could be stored');
    const email = await emailOf(r.json.data.incident._id);
    assert.equal(emailCalls, 1, 'the failing email step really ran');
    assert.equal(email.status, 'failed');
    assert.equal(email.attempts, 1);
    assert.ok(email.nextAttemptAt, 'and is retried later');
  } finally {
    M.Notification.create = originalCreate;
    M.Email.sendEmergencyAlert = originalSend;
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

// --- round 3: the alert email's outcome is never lost ---

/** The first write of an alert's delivery evidence fails once (synthetic database outage). */
function failDeliveryWriteOnce() {
  const original = M.SOS.findOneAndUpdate;
  let failed = 0;
  M.SOS.findOneAndUpdate = function (this: unknown, ...args: any[]) {
    const update = args[1];
    if (!failed && update?.$set && 'delivery' in update.$set) {
      failed += 1;
      return Promise.reject(new Error('SIMULATED DELIVERY WRITE OUTAGE'));
    }
    return original.apply(this, args);
  };
  return { failed: () => failed, restore: () => (M.SOS.findOneAndUpdate = original) };
}

test('round 3: an alert whose delivery evidence could not be written is still emailed, and the outcome recorded', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const originalSend = M.Email.sendEmergencyAlert;
  const emailed: string[] = [];
  M.Email.sendEmergencyAlert = async (_to: string, actorName: string) => {
    emailed.push(actorName);
    return { status: 'accepted', messageId: '<unrecorded-recovered@greenride.test>' };
  };
  const outage = failDeliveryWriteOnce();
  try {
    const token = await student();
    const name = `Synthetic Reporter ${n}`;
    const reporterSocket = await connect(token);
    const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
    outage.restore();
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(outage.failed(), 1, 'the delivery evidence write really failed');
    const id = r.json.data.incident._id;
    await settle();

    const pushed = new Promise<any>((resolve) =>
      reporterSocket.on('sos_status_updated', (x: any) => x._id === id && x.delivery?.email?.status === 'accepted' && resolve(x)),
    );
    // The scheduled job finds the email stage that was never recorded and sends it.
    await M.Sos.retryFailedAlertEmails(new Date(Date.now() + 5 * 60_000));
    const email = (await M.SOS.findById(id)).delivery.email;
    assert.equal(email.status, 'accepted', 'the outcome is recorded, not lost');
    assert.equal(email.attempts, 1);
    assert.equal(email.messageId, '<unrecorded-recovered@greenride.test>');
    assert.equal((await pushed).delivery.email.status, 'accepted', 'the reporter sees the outcome');

    await M.Sos.retryFailedAlertEmails(new Date(Date.now() + 60 * 60_000));
    assert.equal(emailed.filter((x) => x === name).length, 1, 'the alert is emailed exactly once');
  } finally {
    outage.restore();
    M.Email.sendEmergencyAlert = originalSend;
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('round 3: unanswered alerts more than a day old with no recorded email stage are not emailed in a burst', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const held = holdEmails();
  try {
    const token = await student();
    const me = (await srv.api('/auth/me', { token })).json.data.user;
    const doc = await M.SOS.create({ userId: me._id, actorRole: 'passenger', emergencyType: 'other', emergencyStatus: 'triggered' });
    await M.SOS.collection.updateOne({ _id: doc._id }, { $set: { createdAt: new Date(Date.now() - 2 * 24 * 3600_000) } });
    await M.Sos.retryFailedAlertEmails(new Date());
    assert.equal(held.pending.length, 0, 'nothing sent');
    assert.equal((await M.SOS.findById(doc._id)).delivery?.email?.status ?? null, null);
  } finally {
    held.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('round 3: an alert the retry job already took over is not emailed twice when its evidence is written late', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const held = holdEmails();
  try {
    const token = await student();
    const me = (await srv.api('/auth/me', { token })).json.data.user;
    const user = await M.User.findById(me._id);
    const doc = await M.SOS.create({ userId: user._id, actorRole: 'passenger', emergencyType: 'other', emergencyStatus: 'triggered' });
    // The job claimed the unrecorded email stage first; its attempt is in flight...
    await M.SOS.collection.updateOne(
      { _id: doc._id },
      { $set: { 'delivery.email': { status: 'sending', attempts: 0, claimedAt: new Date() } } },
    );
    // ...when the slow alert step finally writes its evidence.
    await M.Sos.alertResponders(user, 'passenger', doc, 'with no ride and no GPS location', null);
    await settle();
    assert.equal(held.pending.length, 0, 'no second email for the same alert');
    const stored = (await M.SOS.findById(doc._id)).delivery;
    assert.ok(stored.recordedAt, 'the staff alert evidence is still recorded');
    assert.equal(stored.staffNotified.count, await staffCount());
    assert.equal(stored.email.status, 'sending', "the job's attempt keeps its claim");
  } finally {
    held.restore();
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});
