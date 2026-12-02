import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { makeDriver, adminToken } from './admin-fixtures.js';

let server: TestServer;
let AuditLog: any;
// Legacy (pre-GridFS) files live under the run's own UPLOAD_ROOT, never the developer's folder.
const uploadDir = path.join(process.env.UPLOAD_ROOT || process.cwd(), 'private_uploads');
const created: string[] = [];

function tempFile(name: string, body = 'fake-image-bytes') {
  fs.mkdirSync(uploadDir, { recursive: true });
  const p = path.join(uploadDir, name);
  fs.writeFileSync(p, body);
  created.push(p);
}

let ownerEmail: string;
let ownerId: string;
let otherId: string;
let file: string;
let ownerToken: string;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ AuditLog } = await import('../src/models/auditLog.model.js'));
  file = `test-doc-${Date.now()}.jpg`;
  tempFile(file);
  const owner = await makeDriver({ docs: { licensePhotoFront: `/api/documents/serve?file=${file}` } });
  const other = await makeDriver();
  ownerEmail = owner.user.email;
  ownerId = owner.user._id.toString();
  otherId = other.user._id.toString();
  ({ token: ownerToken } = await server.login(ownerEmail, 'FixturePassword123!'));
});

after(async () => {
  for (const p of created) fs.rmSync(p, { force: true });
  await server.close();
  await disconnectDb();
});

const serve = async (token: string, qs: string) => {
  const res = await fetch(`${server.baseUrl}/api/documents/serve?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  return { status: res.status, text, type: res.headers.get('content-type'), cache: res.headers.get('cache-control'), pragma: res.headers.get('pragma') };
};
const views = (subject: string) => AuditLog.countDocuments({ action: 'DOCUMENT_VIEWED', targetId: subject });

test('owner can read their own file without a subject', async () => {
  const r = await serve(ownerToken, `file=${file}`);
  assert.equal(r.status, 200);
  assert.equal(r.text, 'fake-image-bytes');
  assert.equal(r.type, 'image/jpeg');
});

test('another student gets 404', async () => {
  const { token } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  assert.equal((await serve(token, `file=${file}`)).status, 404);
});

test('admin without subject gets 404', async () => {
  const { token } = await adminToken(server, 'system_admin');
  assert.equal((await serve(token, `file=${file}`)).status, 404);
});

test('admin with the wrong subject gets 404', async () => {
  const { token } = await adminToken(server, 'verification_reviewer');
  assert.equal((await serve(token, `file=${file}&subject=${otherId}`)).status, 404);
  assert.equal((await serve(token, `file=${file}&subject=not-an-id`)).status, 404);
});

test('support_operator and safety_operator admins get 404 even with the right subject', async () => {
  for (const role of ['support_operator', 'safety_operator', undefined]) {
    const { token } = await adminToken(server, role);
    assert.equal((await serve(token, `file=${file}&subject=${ownerId}`)).status, 404, String(role));
  }
  assert.equal(await views(ownerId), 0);
});

test('reviewer and system admin read with the right subject; audited once per 10 minutes', async () => {
  const { token, user } = await adminToken(server, 'verification_reviewer');
  const r1 = await serve(token, `file=${file}&subject=${ownerId}&audit=1`);
  assert.equal(r1.status, 200);
  assert.equal(await views(ownerId), 1);
  const row = await AuditLog.findOne({ action: 'DOCUMENT_VIEWED', targetId: ownerId });
  assert.equal(row.targetType, 'USER');
  assert.equal(row.adminId.toString(), user._id.toString());
  assert.equal(row.metadata.file, file);
  assert.equal(row.metadata.kind, 'license_front');

  assert.equal((await serve(token, `file=${file}&subject=${ownerId}&audit=1`)).status, 200);
  assert.equal(await views(ownerId), 1, 'second view inside 10 minutes adds no row');

  const sys = await adminToken(server, 'system_admin');
  assert.equal((await serve(sys.token, `file=${file}&subject=${ownerId}&audit=1`)).status, 200);
  assert.equal(await views(ownerId), 2, 'a different admin is audited separately');
});

test('missing file and unauthorized file return identical 404 bodies', async () => {
  const { token } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  const unauthorized = await serve(token, `file=${file}`);
  const missing = await serve(token, `file=does-not-exist-${Date.now()}.jpg`);
  assert.equal(unauthorized.status, 404);
  assert.equal(missing.status, 404);
  assert.equal(missing.text, unauthorized.text);
  const { token: adminTok } = await adminToken(server, 'system_admin');
  const adminMissing = await serve(adminTok, `file=does-not-exist.jpg&subject=${ownerId}`);
  assert.equal(adminMissing.text, unauthorized.text);
});

test('detail documents list reflects stored URLs as basenames', async () => {
  const { documentsForUser } = await import('../src/utils/documentFile.util.js');
  const docs = await documentsForUser(ownerId);
  assert.deepEqual(docs.find((d) => d.kind === 'license_front'), { kind: 'license_front', label: 'Driving licence (front)', file });
});

test('profileImage cannot be used to claim another user\'s document', async () => {
  const { token } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  const bad = [
    `/api/documents/serve?file=${file}`,
    `http://localhost/api/documents/serve?file=${file}`,
    `../private_uploads/${file}`,
    `/etc/passwd`,
    `javascript:alert(1)`,
    `/uploads/${file}`,
  ];
  for (const profileImage of bad) {
    const r = await server.api('/auth/settings', { method: 'PATCH', token, body: { profileImage } });
    assert.equal(r.status, 400, `rejects ${profileImage}`);
  }
  assert.equal((await serve(token, `file=${file}`)).status, 404);

  // Even if a bad value is already stored (written directly), the owner check must not honour it.
  const { User } = await import('../src/models/user.model.js');
  await User.updateOne({ email: TEST_ACCOUNTS.student.email }, { $set: { profileImage: `/api/documents/serve?file=${file}` } });
  assert.equal((await serve(token, `file=${file}`)).status, 404);
  await User.updateOne({ email: TEST_ACCOUNTS.student.email }, { $set: { profileImage: '' } });

  const ok = await server.api('/auth/settings', { method: 'PATCH', token, body: { profileImage: 'https://cdn.example.com/a.png' } });
  assert.equal(ok.status, 200);
  await User.updateOne({ email: TEST_ACCOUNTS.student.email }, { $set: { profileImage: '' } });
});

test('served documents are never cached', async () => {
  const r = await serve(ownerToken, `file=${file}`);
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  assert.equal(r.pragma, 'no-cache');
});

test('every admin view is audited, thumbnails included (N26); deduped; driver history shows it', async () => {
  const d = await makeDriver({ docs: { licensePhotoFront: `/api/documents/serve?file=${file}` } });
  const subject = d.user._id.toString();
  const { token } = await adminToken(server, 'system_admin');
  assert.equal((await serve(token, `file=${file}&subject=${subject}`)).status, 200);
  assert.equal(await views(subject), 1, 'a thumbnail view is an identity-document view too');
  assert.equal((await serve(token, `file=${file}&subject=${subject}&audit=1`)).status, 200);
  assert.equal((await serve(token, `file=${file}&subject=${subject}&audit=1`)).status, 200);
  assert.equal(await views(subject), 1, 'one row, deduped');
  const detail = await server.api(`/admin/drivers/${subject}`, { token });
  assert.equal(detail.status, 200);
  assert.ok(detail.json.data.history.some((h: any) => h.action === 'DOCUMENT_VIEWED'), 'history includes view');
});
