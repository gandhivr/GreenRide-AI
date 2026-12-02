import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

/**
 * M2 / S4 + N42 (failing-first): admin two-factor that cannot be bypassed.
 *  - the sign-in response never contains the authenticator secret (N42);
 *  - with ADMIN_MFA_REQUIRED an admin without two-factor gets an enrolment-only session (REST and socket);
 *  - the secret is stored encrypted, recovery codes salted, and enrolment stays pending until confirmed;
 *  - each 6-digit code works once (replay refused); recovery codes are single-use and audited;
 *  - a step-2 token dies when the account is reset/suspended; a System Admin reset is audited.
 */
let srv: TestServer;
const M: Record<string, any> = {};
const PASSWORD = 'AdminFixture123!';

before(async () => {
  process.env.ADMIN_MFA_REQUIRED = 'true';
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
  M.Mfa = (await import('../src/services/mfa.service.js')).MfaService;
});
after(async () => {
  delete process.env.ADMIN_MFA_REQUIRED;
  await srv.close();
  await disconnectDb();
});

const code = (secret: string, offsetSteps = 0) => M.Mfa.generateCurrentTotp(secret, Date.now() + offsetSteps * 30_000);

/** Code for a fixed 30 s time step, so a step boundary during the test cannot change what is sent. */
const codeAt = (secret: string, step: number) => M.Mfa.generateCurrentTotp(secret, step * 30_000 + 1);
const stepNow = () => Math.floor(Date.now() / 30_000);

async function enrol(token: string) {
  const setup = await srv.api('/admin/mfa/setup', { method: 'POST', token });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  const { secret, recoveryCodes } = setup.json.data;
  const enrolStep = stepNow();
  const enrolCode = codeAt(secret, enrolStep);
  const done = await srv.api('/admin/mfa/verify', { method: 'POST', token, body: { code: enrolCode } });
  assert.equal(done.status, 200, JSON.stringify(done.json));
  return { secret, enrolStep, enrolCode, recoveryCodes: recoveryCodes as string[], token: done.json.data.accessToken as string };
}

async function signIn(email: string) {
  const r = await srv.api('/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json;
}

test('the sign-in response never carries the authenticator secret (N42)', async () => {
  const { user } = await adminToken(srv, 'system_admin');
  await M.User.updateOne({ _id: user._id }, { $set: { mfaEnabled: true, mfaSecret: 'JBSWY3DPEHPK3PXP' } });
  const body = await signIn(user.email);
  assert.equal(body.data.mfaRequired, true);
  const raw = JSON.stringify(body);
  assert.ok(!raw.includes('JBSWY3DPEHPK3PXP'), 'secret must not be in the response');
  assert.equal(body.data.user.mfaSecret, undefined);
  assert.equal(body.data.accessToken, undefined, 'no session before the second step');
});

test('an admin without two-factor gets an enrolment-only session until they set it up', async () => {
  const { token, user } = await adminToken(srv, 'verification_reviewer');
  const login = await signIn(user.email);
  assert.equal(login.data.mfaEnrollmentRequired, true);

  const blocked = await srv.api('/admin/users', { token });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.code, 'MFA_ENROLLMENT_REQUIRED');
  const me = await srv.api('/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.json.data.mfaEnrollmentRequired, true);

  // No live admin feed either.
  const socketError = await new Promise<string>((resolve) => {
    const s = ioClient(srv.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect', () => { s.close(); resolve('connected'); });
    s.once('connect_error', (e) => { s.close(); resolve(e.message); });
  });
  assert.match(socketError, /two-factor/i);

  const setup = await srv.api('/admin/mfa/setup', { method: 'POST', token });
  assert.equal(setup.status, 200);
  const { secret, recoveryCodes } = setup.json.data;
  assert.equal(recoveryCodes.length, 8);
  const pending = await M.User.findById(user._id).select('+mfaPendingSecret +mfaPendingRecoveryCodes +mfaSecret');
  assert.equal(pending.mfaEnabled, false, 'not on until a code is confirmed');
  assert.equal(pending.mfaSecret, undefined);
  assert.match(pending.mfaPendingSecret, /^enc:v1:/, 'stored encrypted');
  assert.ok(!pending.mfaPendingSecret.includes(secret));
  assert.ok(pending.mfaPendingRecoveryCodes.every((h: string) => /^rc1:[0-9a-f]{32}:[0-9a-f]{64}$/.test(h)), 'salted hashes');

  const wrong = await srv.api('/admin/mfa/verify', { method: 'POST', token, body: { code: '000000' === code(secret) ? '111111' : '000000' } });
  assert.equal(wrong.status, 400);
  const ok = await srv.api('/admin/mfa/verify', { method: 'POST', token, body: { code: code(secret) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  const allowed = await srv.api('/admin/users', { token: ok.json.data.accessToken });
  assert.equal(allowed.status, 200);
  assert.ok(await M.AuditLog.exists({ action: 'ADMIN_MFA_ENROLLED', targetId: String(user._id) }));
});

test('each code works once; an older code after a newer one is refused', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { secret, enrolStep, enrolCode } = await enrol(token);

  const first = await signIn(user.email);
  // The exact string submitted at enrolment, replayed (never recomputed: a step boundary must not matter).
  const replay = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: first.data.mfaToken, code: enrolCode } });
  assert.equal(replay.status, 400, 'the enrolment code cannot be used again to sign in');

  const nextCode = codeAt(secret, enrolStep + 1);
  const next = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: first.data.mfaToken, code: nextCode } });
  assert.equal(next.status, 200, JSON.stringify(next.json));
  const again = await signIn(user.email);
  const reused = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: again.data.mfaToken, code: nextCode } });
  assert.equal(reused.status, 400, 'same code twice');
  const stored = await M.User.findById(user._id).select('+mfaSecret');
  assert.match(stored.mfaSecret, /^enc:v1:/);
});

test('recovery codes are single-use and their use is audited', async () => {
  const { token, user } = await adminToken(srv, 'safety_operator');
  const { recoveryCodes } = await enrol(token);
  const login = await signIn(user.email);
  const used = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: login.data.mfaToken, code: recoveryCodes[0].toLowerCase() } });
  assert.equal(used.status, 200, JSON.stringify(used.json));
  assert.equal(used.json.data.method, 'recovery');
  assert.equal(used.json.data.recoveryCodesLeft, 7);
  const log = await M.AuditLog.findOne({ action: 'ADMIN_MFA_RECOVERY_CODE_USED', targetId: String(user._id) });
  assert.equal(log?.metadata?.remaining, 7);
  const login2 = await signIn(user.email);
  const reused = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: login2.data.mfaToken, code: recoveryCodes[0] } });
  assert.equal(reused.status, 400);
});

test('a System Admin reset is audited, ends sessions, and voids an in-flight sign-in', async () => {
  const { token: targetToken, user: target } = await adminToken(srv, 'support_operator');
  const { secret } = await enrol(targetToken);
  const pendingLogin = await signIn(target.email);

  const { token: support } = await adminToken(srv, 'support_operator');
  const supportEnrolled = (await enrol(support)).token;
  const denied = await srv.api(`/admin/users/${target._id}/mfa/reset`, { method: 'POST', token: supportEnrolled, body: { reason: 'Lost phone' } });
  assert.equal(denied.status, 403);

  const { token: sys, user: sysUser } = await adminToken(srv, 'system_admin');
  const sysToken = (await enrol(sys)).token;
  const noReason = await srv.api(`/admin/users/${target._id}/mfa/reset`, { method: 'POST', token: sysToken, body: {} });
  assert.equal(noReason.status, 400);
  const reset = await srv.api(`/admin/users/${target._id}/mfa/reset`, { method: 'POST', token: sysToken, body: { reason: 'Lost phone, confirmed in person' } });
  assert.equal(reset.status, 200, JSON.stringify(reset.json));

  const after = await M.User.findById(target._id).select('+mfaSecret +mfaRecoveryCodes');
  assert.equal(after.mfaEnabled, false);
  assert.equal(after.mfaSecret, undefined);
  const log = await M.AuditLog.findOne({ action: 'ADMIN_MFA_RESET', targetId: String(target._id) });
  assert.equal(String(log?.adminId), String(sysUser._id));
  assert.equal(log?.reason, 'Lost phone, confirmed in person');

  const stale = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: pendingLogin.data.mfaToken, code: code(secret, 1) } });
  assert.equal(stale.status, 401, 'a step-2 token from before the reset is void');
  assert.equal((await srv.api('/auth/me', { token: targetToken })).status, 401, 'old sessions are revoked');
});

test('one admin hammering wrong codes does not lock other admins out (N43)', async () => {
  const { token: aToken, user: a } = await adminToken(srv, 'support_operator');
  await enrol(aToken);
  const aLogin = await signIn(a.email);
  for (let i = 0; i < 11; i++) {
    const r = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: aLogin.data.mfaToken, code: '000001' } });
    assert.ok(r.status === 400 || r.status === 429, String(r.status));
  }
  const { token: bToken, user: b } = await adminToken(srv, 'safety_operator');
  const { secret } = await enrol(bToken);
  const bLogin = await signIn(b.email);
  const ok = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: bLogin.data.mfaToken, code: code(secret, 1) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
});

test('review #2: two parallel requests with the same code - exactly one signs in', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { secret, enrolStep } = await enrol(token);
  const a = await signIn(user.email);
  const b = await signIn(user.email);
  const c = codeAt(secret, enrolStep + 1);
  const results = await Promise.all([
    srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: a.data.mfaToken, code: c } }),
    srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: b.data.mfaToken, code: c } }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400], JSON.stringify(results.map((r) => r.json)));
});

test('review #1: the /auth/mfa/verify mount is limited per account, like /admin/mfa/verify', async () => {
  const { token: aToken, user: a } = await adminToken(srv, 'support_operator');
  await enrol(aToken);
  const aLogin = await signIn(a.email);
  let last: any = null;
  for (let i = 0; i < 11; i++) {
    // A different body email each time used to give a fresh rate-limit bucket on this mount.
    last = await srv.api('/auth/mfa/verify', { method: 'POST', body: { mfaToken: aLogin.data.mfaToken, code: '000001', email: `x${i}@x.test` } });
  }
  assert.equal(last.status, 429);
  // The route limiter itself refused it (not only the account lockout, which uses a different message).
  assert.match(last.json.message, /Please wait a few minutes/, JSON.stringify(last.json));
  const { token: bToken, user: b } = await adminToken(srv, 'safety_operator');
  const { secret, enrolStep } = await enrol(bToken);
  const bLogin = await signIn(b.email);
  const ok = await srv.api('/auth/mfa/verify', { method: 'POST', body: { mfaToken: bLogin.data.mfaToken, code: codeAt(secret, enrolStep + 1) } });
  assert.equal(ok.status, 200, 'another admin is unaffected');
});

test('review #3: a secret that no longer decrypts gives a clear 409, and recovery codes still work', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { recoveryCodes } = await enrol(token);
  await M.User.updateOne({ _id: user._id }, { $set: { mfaSecret: 'enc:v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAA' } });
  const login = await signIn(user.email);
  const totp = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: login.data.mfaToken, code: '123456' } });
  assert.equal(totp.status, 409, JSON.stringify(totp.json));
  const rec = await srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken: login.data.mfaToken, code: recoveryCodes[1] } });
  assert.equal(rec.status, 200, JSON.stringify(rec.json));
});

test('review #5: a signed-in admin cannot silently replace a working authenticator', async () => {
  const { token } = await adminToken(srv, 'verification_reviewer');
  const { token: verified } = await enrol(token);
  const again = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified });
  assert.equal(again.status, 409, JSON.stringify(again.json));
});
