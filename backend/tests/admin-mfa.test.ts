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

// --- Re-review of the fix commits (mfa-identity area) ---

const verifyStep2 = (mfaToken: string, c: string) => srv.api('/admin/mfa/verify', { method: 'POST', body: { mfaToken, code: c } });

test('re-review #5: with two-factor on, re-enrolment needs a current code or an unused recovery code, and ends other sessions', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { secret, enrolStep, recoveryCodes, token: verified } = await enrol(token);

  // A second signed-in device.
  const other = await signIn(user.email);
  const otherOk = await verifyStep2(other.data.mfaToken, codeAt(secret, enrolStep + 1));
  assert.equal(otherOk.status, 200, JSON.stringify(otherOk.json));
  const otherToken = otherOk.json.data.accessToken as string;

  const noProof = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified });
  assert.equal(noProof.status, 409, JSON.stringify(noProof.json));
  const wrongProof = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified, body: { code: 'AAAAA-AAAAA' } });
  assert.equal(wrongProof.status, 400, JSON.stringify(wrongProof.json));

  const setup = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified, body: { code: recoveryCodes[1] } });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  const left = await M.User.findById(user._id).select('+mfaRecoveryCodes');
  assert.equal(left.mfaRecoveryCodes.length, 7, 'the recovery code used as proof is used up');
  assert.equal(left.mfaEnabled, true, 'the old authenticator keeps working until the new one is confirmed');
  const replay = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified, body: { code: recoveryCodes[1] } });
  assert.equal(replay.status, 400, 'a used recovery code is no proof');

  const { secret: newSecret, recoveryCodes: newCodes } = setup.json.data;
  const done = await srv.api('/admin/mfa/verify', { method: 'POST', token: verified, body: { code: codeAt(newSecret, stepNow()) } });
  assert.equal(done.status, 200, JSON.stringify(done.json));
  const fresh = done.json.data.accessToken as string;
  assert.equal((await srv.api('/auth/me', { token: fresh })).status, 200, 'the re-enrolling session continues with new tokens');
  assert.equal((await srv.api('/auth/me', { token: otherToken })).status, 401, 'other sessions end');
  assert.equal((await srv.api('/auth/me', { token: verified })).status, 401, 'tokens issued before the change end');
  assert.ok(await M.AuditLog.exists({ action: 'ADMIN_MFA_REENROLLED', targetId: String(user._id) }), 'audited');

  const login = await signIn(user.email);
  assert.equal((await verifyStep2(login.data.mfaToken, recoveryCodes[2])).status, 400, 'old recovery codes stop working');
  const ok = await verifyStep2(login.data.mfaToken, newCodes[0]);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
});

test('re-review #5: a current 6-digit code is accepted as proof once', async () => {
  const { token } = await adminToken(srv, 'system_admin');
  const { secret, enrolStep, token: verified } = await enrol(token);
  const proof = codeAt(secret, enrolStep + 1);
  const setup = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified, body: { code: proof } });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  const again = await srv.api('/admin/mfa/setup', { method: 'POST', token: verified, body: { code: proof } });
  assert.equal(again.status, 400, 'the same code is not proof twice');
});

test('re-review #3/#5: after a key change the admin signs in with a recovery code and re-enrols proving another one', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { recoveryCodes } = await enrol(token);
  await M.User.updateOne({ _id: user._id }, { $set: { mfaSecret: 'enc:v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAA' } });
  const login = await signIn(user.email);
  const totp = await verifyStep2(login.data.mfaToken, '123456');
  assert.equal(totp.status, 409);
  assert.match(totp.json.message, /recovery code/i);
  assert.doesNotMatch(totp.json.message, /another System Admin/i, 'no dead end for a lone System Admin');
  const rec = await verifyStep2(login.data.mfaToken, recoveryCodes[0]);
  assert.equal(rec.status, 200, JSON.stringify(rec.json));
  const session = rec.json.data.accessToken as string;

  const setup = await srv.api('/admin/mfa/setup', { method: 'POST', token: session, body: { code: recoveryCodes[1] } });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  const done = await srv.api('/admin/mfa/verify', { method: 'POST', token: session, body: { code: codeAt(setup.json.data.secret, stepNow()) } });
  assert.equal(done.status, 200, JSON.stringify(done.json));

  const next = await signIn(user.email);
  const ok = await verifyStep2(next.data.mfaToken, codeAt(setup.json.data.secret, stepNow() + 1));
  assert.equal(ok.status, 200, 'the new authenticator works');
  const stored = await M.User.findById(user._id).select('+mfaRecoveryCodes');
  assert.ok(stored.mfaRecoveryCodes.every((h: string) => h.startsWith('rc1:')));
});

test('re-review #5: the self-reset refusal points at the path that works', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { token: verified } = await enrol(token);
  const self = await srv.api(`/admin/users/${user._id}/mfa/reset`, { method: 'POST', token: verified, body: { reason: 'Lost my phone' } });
  assert.equal(self.status, 400);
  assert.doesNotMatch(self.json.message, /Security settings/i, JSON.stringify(self.json));
  assert.match(self.json.message, /recovery code/i, JSON.stringify(self.json));
});

test('re-review #2: a recovery code used up atomically is never written back by a later save', async () => {
  const { token, user } = await adminToken(srv, 'safety_operator');
  const { recoveryCodes } = await enrol(token);
  const id = String(user._id);
  const first = await M.Mfa.verifyLogin(id, recoveryCodes[0]);
  await M.Mfa.verifyLogin(id, recoveryCodes[1]);
  // What a caller does with the returned account (the controller used to save it with the refresh token).
  first.user.refreshToken = 'synthetic-refresh';
  await first.user.save();
  const stored = await M.User.findById(user._id).select('+mfaRecoveryCodes');
  assert.equal(stored.mfaRecoveryCodes.length, 6, 'both used codes stay used');
});

test('re-review #2: two sign-ins with two different recovery codes at once both succeed and both codes are used up', async () => {
  const { token, user } = await adminToken(srv, 'support_operator');
  const { recoveryCodes } = await enrol(token);
  const a = await signIn(user.email);
  const b = await signIn(user.email);
  const results = await Promise.all([verifyStep2(a.data.mfaToken, recoveryCodes[2]), verifyStep2(b.data.mfaToken, recoveryCodes[3])]);
  assert.deepEqual(results.map((r) => r.status), [200, 200], JSON.stringify(results.map((r) => r.json)));
  const stored = await M.User.findById(user._id).select('+mfaRecoveryCodes');
  assert.equal(stored.mfaRecoveryCodes.length, 6, 'neither code came back');
  const c = await signIn(user.email);
  assert.equal((await verifyStep2(c.data.mfaToken, recoveryCodes[3])).status, 400);
});

// --- identity area: replayed codes, operator break-glass ---

test('re-enrolling with the code just used to sign in says so and does not count toward the lockout', async () => {
  const { token, user } = await adminToken(srv, 'system_admin');
  const { secret: base32 } = await enrol(token);
  // Fix the timeline: the last used step is s-1, so codes for s and s+1 are both new.
  const s = stepNow();
  await M.User.updateOne({ _id: user._id }, { $set: { mfaLastUsedStep: s - 1 } });

  const login = await signIn(user.email);
  const signInCode = codeAt(base32, s);
  const ok = await verifyStep2(login.data.mfaToken, signInCode);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  const session = ok.json.data.accessToken as string;

  // "Set up a new authenticator" right away, typing the same code: more times than the lockout allows.
  for (let i = 0; i < 6; i++) {
    const r = await srv.api('/admin/mfa/setup', { method: 'POST', token: session, body: { code: signInCode } });
    assert.equal(r.status, 400, `attempt ${i + 1}: ${JSON.stringify(r.json)}`);
    assert.equal(r.json.code, 'MFA_CODE_ALREADY_USED');
    assert.match(r.json.message, /already used/i);
    assert.match(r.json.message, /next code/i);
  }
  let account = await M.User.findById(user._id).select('+mfaAttempts +mfaLockoutUntil');
  assert.equal(account.mfaAttempts ?? 0, 0, 'a code that was right but already used is not a wrong guess');
  assert.equal(account.mfaLockoutUntil, undefined, 'no lockout');

  // The same replay at sign-in (a second device) gets the same answer, also without counting.
  const other = await signIn(user.email);
  const replay = await verifyStep2(other.data.mfaToken, signInCode);
  assert.equal(replay.status, 400);
  assert.equal(replay.json.code, 'MFA_CODE_ALREADY_USED');

  // A wrong code still counts.
  const wrongCode = codeAt(base32, s + 1) === '000000' ? '111111' : '000000';
  const wrong = await srv.api('/admin/mfa/setup', { method: 'POST', token: session, body: { code: wrongCode } });
  assert.equal(wrong.status, 400);
  assert.notEqual(wrong.json.code, 'MFA_CODE_ALREADY_USED');
  assert.match(wrong.json.message, /4 attempts remaining/);
  account = await M.User.findById(user._id).select('+mfaAttempts');
  assert.equal(account.mfaAttempts, 1);

  // The next code is accepted as proof.
  const next = await srv.api('/admin/mfa/setup', { method: 'POST', token: session, body: { code: codeAt(base32, s + 1) } });
  assert.equal(next.status, 200, JSON.stringify(next.json));
});

test('break-glass: the operator script resets a lone System Admin with no authenticator, ends sessions and is audited', async () => {
  const { resetAdminMfaBreakGlass } = await import('../src/scripts/reset-admin-mfa.js');
  const { token, user } = await adminToken(srv, 'system_admin');
  const { recoveryCodes, token: verified } = await enrol(token);
  // Lost phone, and only one recovery code left: no second factor for "Set up a new authenticator".
  await M.User.updateOne({ _id: user._id }, { $set: { mfaSecret: 'enc:v1:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAA==:AAAA' } });
  const one = await M.User.findById(user._id).select('+mfaRecoveryCodes');
  await M.User.updateOne({ _id: user._id }, { $set: { mfaRecoveryCodes: one.mfaRecoveryCodes.slice(0, 1) } });
  const before = await M.User.findById(user._id).select('+mfaSecret +mfaRecoveryCodes +mfaLastUsedStep');
  const reason = 'Lost phone and recovery codes; identity confirmed in person by the owner';

  const dry = await resetAdminMfaBreakGlass({ email: user.email, reason, apply: false });
  assert.equal(dry.applied, false);
  assert.equal(dry.hadTwoFactor, true);
  assert.equal(dry.recoveryCodesLeft, 1);
  const unchanged = await M.User.findById(user._id).select('+mfaSecret');
  assert.equal(unchanged.mfaEnabled, true, 'a dry run changes nothing');
  assert.equal(unchanged.tokenVersion, before.tokenVersion);
  assert.equal(await M.AuditLog.countDocuments({ action: 'ADMIN_MFA_BREAK_GLASS_RESET', targetId: String(user._id) }), 0);

  const done = await resetAdminMfaBreakGlass({ email: `  ${user.email.toUpperCase()} `, reason, apply: true });
  assert.equal(done.applied, true);
  const after = await M.User.findById(user._id).select('+mfaSecret +mfaRecoveryCodes +mfaLastUsedStep +mfaPendingSecret +refreshToken');
  assert.equal(after.mfaEnabled, false);
  assert.equal(after.mfaSecret, undefined);
  assert.ok(!after.mfaRecoveryCodes || after.mfaRecoveryCodes.length === 0, 'recovery codes cleared');
  assert.equal(after.mfaLastUsedStep, undefined);
  assert.equal(after.mfaPendingSecret, undefined);
  assert.equal(after.refreshToken, undefined);
  assert.equal(after.tokenVersion, (before.tokenVersion || 0) + 1, 'every session ends');
  assert.equal((await srv.api('/auth/me', { token: verified })).status, 401, 'the old session no longer works');

  const log = await M.AuditLog.findOne({ action: 'ADMIN_MFA_BREAK_GLASS_RESET', targetId: String(user._id) });
  assert.ok(log, 'audited');
  assert.equal(log.reason, reason);
  assert.equal(log.metadata.actor, 'operator-script');
  assert.equal(log.metadata.wasEnabled, true);

  // Nothing secret in what the script returns (it is printed on the operator's terminal).
  const printed = JSON.stringify(done) + JSON.stringify(log.metadata);
  for (const secretish of [before.mfaSecret, ...(before.mfaRecoveryCodes || []), ...recoveryCodes]) {
    assert.ok(!printed.includes(String(secretish)), 'no secret or recovery code in the output');
  }

  // At the next sign-in the admin must set up two-factor again (ADMIN_MFA_REQUIRED in this file).
  const login = await signIn(user.email);
  assert.equal(login.data.mfaEnrollmentRequired, true);
  assert.notEqual(login.data.mfaRequired, true, 'no authenticator code is asked for: there is none');
});

test('break-glass refuses a missing reason, a non-admin, an unknown email, and a non-local database without CONFIRM_DB', async () => {
  const { resetAdminMfaBreakGlass, breakGlassRefusal, parseBreakGlassArgs } = await import('../src/scripts/reset-admin-mfa.js');
  const { user } = await adminToken(srv, 'system_admin');
  await assert.rejects(resetAdminMfaBreakGlass({ email: user.email, reason: '  ', apply: true }), /reason/i);
  await assert.rejects(resetAdminMfaBreakGlass({ email: user.email, reason: 'ok', apply: true }), /reason/i);
  await assert.rejects(resetAdminMfaBreakGlass({ email: 'nobody.here@greenride.test', reason: 'Lost phone, confirmed', apply: true }), /no account/i);
  const student = await M.User.create({ fullName: 'Synthetic Student', email: `bg.student.${Date.now()}@greenride.test`, password: PASSWORD, isVerified: true });
  await assert.rejects(resetAdminMfaBreakGlass({ email: student.email, reason: 'Lost phone, confirmed', apply: true }), /not an administrator/i);
  assert.equal(await M.AuditLog.countDocuments({ action: 'ADMIN_MFA_BREAK_GLASS_RESET', targetId: String(student._id) }), 0);

  assert.equal(breakGlassRefusal({ MONGO_URI: 'mongodb://127.0.0.1:27017/greenride' }), null);
  assert.match(String(breakGlassRefusal({ MONGO_URI: 'mongodb+srv://u:p@cluster0.example.net/greenride' })), /CONFIRM_DB=greenride/);
  assert.equal(breakGlassRefusal({ MONGO_URI: 'mongodb+srv://u:p@cluster0.example.net/greenride', CONFIRM_DB: 'greenride' }), null);
  assert.match(String(breakGlassRefusal({ MONGO_URI: 'mongodb://127.0.0.1:27017/greenride', NODE_ENV: 'production' })), /CONFIRM_DB/);
  assert.match(String(breakGlassRefusal({})), /MONGO_URI/);

  assert.deepEqual(parseBreakGlassArgs(['--email', 'a@greenride.test', '--reason', 'Lost phone']), { email: 'a@greenride.test', reason: 'Lost phone', apply: false });
  assert.equal(parseBreakGlassArgs(['--apply', '--email', 'a@greenride.test', '--reason', 'Lost phone']).apply, true);
  assert.throws(() => parseBreakGlassArgs(['--reason', 'Lost phone']), /--email/);
  assert.throws(() => parseBreakGlassArgs(['--email', 'a@greenride.test']), /--reason/);
});
