import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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
