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
  const note = await M.Notification.findOne({ userId: incident.userId, type: 'SOS_ALERT' }).sort({ createdAt: -1 });
  assert.match(note.message, /Sent to \d+ GreenRide safety staff\. If you are in danger, call 112\./);
  assert.doesNotMatch(note.message, /campus security/i);
});

test('with no mail provider the alert email is "simulated", never reported as sent (N14)', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  try {
    const r = await srv.api('/sos', { method: 'POST', token: await student(), body: { emergencyType: 'medical' } });
    assert.equal(r.json.data.incident.delivery.email.status, 'simulated');
    assert.equal(r.json.data.incident.delivery.email.messageId, undefined);
  } finally {
    delete process.env.ADMIN_ALERT_EMAIL;
  }
});

test('a failed alert email is retried and recovers; the reporter sees each attempt', async () => {
  process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
  const sent: string[] = [];
  let calls = 0;
  const original = (M.Email as any).getTransporter;
  (M.Email as any).getTransporter = () => ({
    async sendMail(mail: { to: string }) {
      sent.push(mail.to);
      calls += 1;
      if (calls === 1) throw new Error('provider unavailable (synthetic)');
      return { messageId: '<synthetic-1@greenride.test>' };
    },
  });
  try {
    const token = await student();
    const reporterSocket = await connect(token);
    const r = await srv.api('/sos', { method: 'POST', token, body: { emergencyType: 'other' } });
    const first = r.json.data.incident.delivery.email;
    assert.equal(first.status, 'failed');
    assert.equal(first.attempts, 1);
    assert.ok(first.nextAttemptAt, 'retry scheduled');

    const update = new Promise<any>((resolve) => reporterSocket.once('sos_status_updated', resolve));
    const tried = await M.Sos.retryFailedAlertEmails(new Date(Date.now() + 5 * 60_000));
    assert.ok(tried >= 1);
    const after = await M.SOS.findById(r.json.data.incident._id);
    assert.equal(after.delivery.email.status, 'accepted');
    assert.equal(after.delivery.email.messageId, '<synthetic-1@greenride.test>');
    assert.equal(after.delivery.email.attempts, 2);
    assert.equal((await update).delivery.email.status, 'accepted', 'reporter sees the recovery');
    assert.deepEqual([...new Set(sent)], ['safety-inbox@greenride.test'], 'only the configured (synthetic) inbox');
  } finally {
    (M.Email as any).getTransporter = original;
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
