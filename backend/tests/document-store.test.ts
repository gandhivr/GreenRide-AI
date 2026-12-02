import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken, makeDriver } from './admin-fixtures.js';

/**
 * M3 (failing-first for D1/S3/N26 + owner decision on images): uploaded documents are re-encoded
 * (≤ ~250 KB, no EXIF/GPS) and kept in private database storage, so they survive the host disk being
 * wiped; OCR reads the temp file before it is stored; every admin view is audited; files are deleted
 * 30 days after the review decision and the reviewer is told why; total storage is capped.
 */
let srv: TestServer;
const M: Record<string, any> = {};
const ocrSawFile: boolean[] = [];

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.DriverProfile = (await import('../src/models/driverProfile.model.js')).DriverProfile;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
  M.Store = (await import('../src/services/documentStore.service.js')).DocumentStore;
  M.mongoose = (await import('mongoose')).default;
  const { OcrService } = await import('../src/services/ocr.service.js');
  // OCR is stubbed (no network/tesseract in tests) but records whether the upload was still on disk.
  (OcrService as any).extractLicenseData = async (front: string) => {
    ocrSawFile.push(fs.existsSync(front));
    return { licenseNumber: '', licenseName: '', rawText: '' };
  };
});
after(async () => {
  delete process.env.DOCUMENT_STORE_CAP_MB;
  await srv.close();
  await disconnectDb();
});

/** A large noisy photo carrying EXIF (incl. a fake GPS-like comment) - like a phone camera image. */
async function phonePhoto(): Promise<Buffer> {
  const w = 2400;
  const h = 1800;
  const raw = Buffer.alloc(w * h * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .withExif({ IFD0: { Make: 'SyntheticPhone', Model: 'GPS-23.0273N-72.5075E', Copyright: 'synthetic' } })
    .jpeg({ quality: 95 })
    .toBuffer();
}

async function uploadLicence(token: string, image: Buffer) {
  const form = new FormData();
  form.append('licenseFront', new Blob([image], { type: 'image/jpeg' }), 'licence.jpg');
  const res = await fetch(`${srv.baseUrl}/api/driver/verification/license`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const serve = async (token: string, qs: string) => {
  const res = await fetch(`${srv.baseUrl}/api/documents/serve?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') };
};
const fileOf = (ref: string) => new URL(ref, 'http://x').searchParams.get('file')!;

test('an upload is re-encoded, stripped of EXIF, stored privately, and readable after the disk is wiped', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  const original = await phonePhoto();
  assert.ok(original.length > 600 * 1024, `fixture is a big photo (${original.length} bytes)`);

  const up = await uploadLicence(token, original);
  assert.equal(up.status, 200, JSON.stringify(up.json));
  assert.deepEqual(ocrSawFile, [true], 'OCR read the uploaded file before it was stored');

  const profile = await M.DriverProfile.findOne({ userId: d.user._id });
  const name = fileOf(profile.licensePhotoFront);
  const stored = await M.mongoose.connection.db.collection('documents.files').findOne({ filename: name });
  assert.ok(stored, 'kept in private database storage');
  assert.ok(stored.length <= 260 * 1024, `compressed to ${stored.length} bytes`);
  assert.equal(String(stored.metadata.ownerId), String(d.user._id));

  const tmp = path.join(process.cwd(), 'private_uploads', 'tmp');
  const leftovers = fs.existsSync(tmp) ? fs.readdirSync(tmp) : [];
  assert.equal(leftovers.length, 0, 'no copy left on the host disk');

  // Equivalent of "restart with the disk wiped", WITHOUT deleting anything: no copy of this file exists
  // in any local upload folder, so whatever the reviewer receives can only come from private database
  // storage. (Never rmSync a real folder here: tests run in backend/, where developers' own local
  // uploads live. An earlier version of this test did that.)
  for (const dir of [path.join('private_uploads', 'tmp'), 'private_uploads', 'uploads']) {
    assert.equal(fs.existsSync(path.join(process.cwd(), dir, name)), false, `no copy in ${dir}`);
  }
  const { token: reviewer } = await adminToken(srv, 'verification_reviewer');
  const view = await serve(reviewer, `file=${name}&subject=${d.user._id}`);
  assert.equal(view.status, 200);
  assert.equal(view.type, 'image/jpeg');
  const meta = await sharp(view.body).metadata();
  assert.equal(meta.exif, undefined, 'no EXIF in what is stored and served');
  assert.ok(await M.AuditLog.exists({ action: 'DOCUMENT_VIEWED', targetId: String(d.user._id), 'metadata.file': name }), 'thumbnail view audited');

  const { token: support } = await adminToken(srv, 'support_operator');
  assert.equal((await serve(support, `file=${name}&subject=${d.user._id}`)).status, 404, 'support cannot read identity documents');

  // A newer upload replaces the old file (no orphan kept).
  const again = await uploadLicence(token, original);
  assert.equal(again.status, 200);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await M.mongoose.connection.db.collection('documents.files').countDocuments({ filename: name }), 0, 'replaced file deleted');
});

test('30 days after the decision the photo is deleted and reviewers are told why', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  assert.equal((await uploadLicence(token, await phonePhoto())).status, 200);
  const name = fileOf((await M.DriverProfile.findOne({ userId: d.user._id })).licensePhotoFront);

  const { token: sys } = await adminToken(srv, 'system_admin');
  const profile = await M.DriverProfile.findOne({ userId: d.user._id });
  const reject = await srv.api('/driver/verification/admin/review', { method: 'POST', token: sys, body: { driverProfileId: String(profile._id), action: 'reject', reason: 'Licence photo unreadable' } });
  assert.ok([200, 201].includes(reject.status), JSON.stringify(reject.json));
  const stored = await M.mongoose.connection.db.collection('documents.files').findOne({ filename: name });
  assert.ok(stored.metadata.decidedAt, 'decision starts the retention clock');

  assert.equal(await M.Store.purgeExpired(new Date(Date.now() + 29 * 86_400_000)), 0, 'kept for 30 days');
  assert.ok((await M.Store.purgeExpired(new Date(Date.now() + 31 * 86_400_000))) >= 1);
  const gone = await serve(sys, `file=${name}&subject=${d.user._id}`);
  assert.equal(gone.status, 410);
  assert.match(gone.body.toString(), /deleted 30 days after the review decision/);
  const detail = await srv.api(`/admin/drivers/${d.user._id}`, { token: sys });
  const doc = detail.json.data.documents.find((x: any) => x.file === name);
  assert.equal(doc?.state, 'not_retained');
});

test('uploads pause with a clear message when private storage is full, and System Admins are told', async () => {
  const { user: sysUser } = await adminToken(srv, 'system_admin');
  process.env.DOCUMENT_STORE_CAP_MB = '0.01';
  try {
    const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
    const { token } = await srv.login(d.user.email, 'FixturePassword123!');
    const r = await uploadLicence(token, await phonePhoto());
    assert.equal(r.status, 503);
    assert.match(r.json.message, /paused because private storage is full/);
    const { Notification } = await import('../src/models/notification.model.js');
    assert.ok(await Notification.exists({ userId: sysUser._id, title: /Document uploads paused/ }));
  } finally {
    delete process.env.DOCUMENT_STORE_CAP_MB;
  }
});
