import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { makeDriver, adminToken } from './admin-fixtures.js';

let server: TestServer;
let sysTok: string;
let DriverProfile: any, AuditLog: any;
const tag = `Zq${Date.now().toString(36)}`;
const byStatus: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ DriverProfile } = await import('../src/models/driverProfile.model.js'));
  ({ AuditLog } = await import('../src/models/auditLog.model.js'));
  sysTok = (await adminToken(server, 'system_admin')).token;

  const spec: Array<[string, string, boolean?]> = [
    ['pending', 'PENDING_DOCUMENTS'],
    ['ocr', 'OCR_PROCESSING'],
    ['confirm', 'DETAILS_CONFIRMATION'],
    ['manual', 'MANUAL_REVIEW'],
    ['under', 'UNDER_REVIEW'],
    ['verified', 'VERIFIED'],
    ['rejected', 'REJECTED'],
    ['expired', 'LICENSE_EXPIRED'],
    ['studfail', 'STUDENT_VERIFICATION_FAILED'],
    ['docfail', 'DOCUMENT_VERIFICATION_FAILED'],
    ['revokedrow', 'REJECTED', true],
  ];
  for (const [key, status, revoked] of spec) {
    byStatus[key] = await makeDriver({ status, name: `${tag} ${key}`, revoked });
  }
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const list = (qs: string, token = sysTok) => server.api(`/admin/drivers?${qs}`, { token });
const ids = (r: any) => (r.json.data.drivers as any[]).map((d) => d.user.fullName.replace(`${tag} `, '')).sort();

test('each status filter returns exactly the right drivers', async () => {
  const expectations: Record<string, string[]> = {
    pending_documents: ['confirm', 'ocr', 'pending'],
    in_review: ['manual', 'under'],
    verified: ['verified'],
    rejected: ['docfail', 'expired', 'rejected', 'studfail'],
    revoked: ['revokedrow'],
  };
  for (const [status, expected] of Object.entries(expectations)) {
    const r = await list(`status=${status}&q=${tag}`);
    assert.equal(r.status, 200, status);
    assert.deepEqual(ids(r), expected, status);
  }
});

test('response shape: safe user fields, vehicle, pagination meta', async () => {
  const r = await list(`status=verified&q=${tag}&limit=10`);
  const d = r.json.data;
  assert.equal(d.page, 1);
  assert.equal(d.limit, 10);
  assert.equal(d.total, 1);
  assert.equal(d.pages, 1);
  const row = d.drivers[0];
  assert.equal(row.driverProfile.verificationStatus, 'VERIFIED');
  assert.ok(row.vehicle.registrationNumber);
  assert.ok(row.user.email);
  assert.equal(row.user.password, undefined);
  assert.equal(row.user.refreshToken, undefined);
  assert.equal(row.user.mfaSecret, undefined);
});

test('invalid status is 400; limit is capped at 100', async () => {
  assert.equal((await list('status=bogus')).status, 400);
  const r = await list(`limit=5000&q=${tag}`);
  assert.equal(r.json.data.limit, 100);
});

test('q matches name, email, licence number, student id and registration number', async () => {
  const t = byStatus.verified;
  const byName = await list(`q=${encodeURIComponent(`${tag} VERIFIED`)}`);
  assert.deepEqual(ids(byName), ['verified']);
  const byEmail = await list(`q=${encodeURIComponent(t.user.email.toUpperCase())}`);
  assert.equal(byEmail.json.data.total, 1);
  const byLicense = await list(`q=${encodeURIComponent(t.profile.drivingLicenseNumber.toLowerCase())}`);
  assert.equal(byLicense.json.data.total, 1);
  assert.equal(byLicense.json.data.drivers[0].user.fullName, `${tag} verified`);
  const byReg = await list(`q=${encodeURIComponent(t.vehicle.registrationNumber)}`);
  assert.equal(byReg.json.data.total, 1);
  assert.equal(byReg.json.data.drivers[0].user.fullName, `${tag} verified`);
  const byStudent = await list(`q=${encodeURIComponent(t.profile.studentId)}`);
  assert.equal(byStudent.json.data.total, 1);
});

test('q is escaped (regex characters do not match everything)', async () => {
  const r = await list('q=.*');
  assert.equal(r.status, 200);
  assert.equal(r.json.data.total, 0);
});

test('pagination totals', async () => {
  const t2 = `Pg${Date.now().toString(36)}`;
  for (let i = 0; i < 5; i++) await makeDriver({ status: 'VERIFIED', name: `${t2} ${i}` });
  const p1 = await list(`q=${t2}&limit=2&page=1`);
  assert.equal(p1.json.data.total, 5);
  assert.equal(p1.json.data.pages, 3);
  assert.equal(p1.json.data.drivers.length, 2);
  const p3 = await list(`q=${t2}&limit=2&page=3`);
  assert.equal(p3.json.data.drivers.length, 1);
  const seen = new Set<string>();
  for (const p of [1, 2, 3]) {
    const r = await list(`q=${t2}&limit=2&page=${p}`);
    for (const d of r.json.data.drivers) seen.add(d.user._id);
  }
  assert.equal(seen.size, 5);
});

test('revoke sets revokedAt, driver moves to revoked; approve clears it', async () => {
  const { user, profile } = await makeDriver({ status: 'VERIFIED', name: `${tag} cycle` });
  const q = encodeURIComponent(`${tag} cycle`);
  const rev = await server.api(`/admin/drivers/${user._id}/revoke`, { method: 'POST', token: sysTok, body: { reason: 'Fake documents found' } });
  assert.equal(rev.status, 200);
  const revoked = await DriverProfile.findById(profile._id);
  assert.ok(revoked.revokedAt instanceof Date);
  assert.ok(revoked.revokedBy);

  assert.equal((await list(`status=revoked&q=${q}`)).json.data.total, 1);
  assert.equal((await list(`status=rejected&q=${q}`)).json.data.total, 0, 'revoked drivers are excluded from rejected');

  const approve = await server.api('/driver/verification/admin/review', {
    method: 'POST',
    token: sysTok,
    body: { driverProfileId: profile._id.toString(), action: 'approve' },
  });
  assert.equal(approve.status, 200);
  assert.equal((await DriverProfile.findById(profile._id)).revokedAt, undefined);
  assert.equal((await list(`status=revoked&q=${q}`)).json.data.total, 0);
  assert.equal((await list(`status=verified&q=${q}`)).json.data.total, 1);
});

test('detail returns profile, user, vehicles, documents and history', async () => {
  const d = await makeDriver({
    status: 'MANUAL_REVIEW',
    name: `${tag} detail`,
    docs: { licensePhotoFront: '/api/documents/serve?file=lic.jpg', rcDocumentFront: '/uploads/rc.pdf' },
  });
  await server.api('/driver/verification/admin/review', {
    method: 'POST',
    token: sysTok,
    body: { driverProfileId: d.profile._id.toString(), action: 'request_correction', reason: 'Licence is blurry' },
  });
  const r = await server.api(`/admin/drivers/${d.user._id}`, { token: sysTok });
  assert.equal(r.status, 200);
  const data = r.json.data;
  assert.equal(data.user.email, d.user.email);
  assert.equal(data.driverProfile._id, d.profile._id.toString());
  assert.equal(data.vehicles.length, 1);
  assert.deepEqual(data.documents.map((x: any) => x.file).sort(), ['lic.jpg', 'rc.pdf']);
  assert.equal(data.history.length, 1);
  assert.equal(data.history[0].action, 'DRIVER_REVIEW_REQUEST_CORRECTION');
  assert.equal(data.history[0].reason, 'Licence is blurry');
  assert.equal(data.user.password, undefined);
  assert.equal((await server.api('/admin/drivers/507f1f77bcf86cd799439011', { token: sysTok })).status, 404);
  assert.equal((await server.api('/admin/drivers/nope', { token: sysTok })).status, 404);
  assert.ok(await AuditLog.countDocuments({ targetId: d.user._id.toString() }));
});

test('RBAC: reviewer and safety operator can read; support operator and drivers cannot', async () => {
  for (const role of ['verification_reviewer', 'safety_operator']) {
    const { token } = await adminToken(server, role);
    assert.equal((await list('limit=1', token)).status, 200, role);
  }
  const support = await adminToken(server, 'support_operator');
  assert.equal((await list('limit=1', support.token)).status, 403);
  assert.equal((await server.api(`/admin/drivers/${byStatus.verified.user._id}`, { token: support.token })).status, 403);
  const { token: driverTok } = await server.login(byStatus.verified.user.email, 'FixturePassword123!');
  assert.equal((await list('limit=1', driverTok)).status, 403);
  assert.equal((await server.api('/admin/drivers')).status, 401);
});

test('safety operator may list users', async () => {
  const { token } = await adminToken(server, 'safety_operator');
  assert.equal((await server.api('/admin/users', { token })).status, 200);
});
