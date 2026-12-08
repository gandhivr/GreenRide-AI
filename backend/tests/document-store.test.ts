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
let ocrThrowsOnce = false;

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
    if (ocrThrowsOnce) {
      ocrThrowsOnce = false;
      throw new Error('synthetic OCR crash');
    }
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

  const root = process.env.UPLOAD_ROOT!;
  const tmp = path.join(root, 'private_uploads', 'tmp');
  const leftovers = fs.existsSync(tmp) ? fs.readdirSync(tmp) : [];
  assert.equal(leftovers.length, 0, 'no copy left on the host disk');

  // Equivalent of "restart with the disk wiped", WITHOUT deleting anything: no copy of this file exists
  // in any local upload folder, so whatever the reviewer receives can only come from private database
  // storage. (Never rmSync a real folder here: tests run in backend/, where developers' own local
  // uploads live. An earlier version of this test did that.)
  for (const dir of [path.join('private_uploads', 'tmp'), 'private_uploads', 'uploads']) {
    assert.equal(fs.existsSync(path.join(root, dir, name)), false, `no copy in ${dir}`);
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
  // The replaced file is deleted before the response is sent (no fixed sleep needed).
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

// ---- review fixes #6-#12 ----
async function uploadParts(token: string, parts: { field: string; body: Buffer; type: string; name: string }[]) {
  const form = new FormData();
  for (const p of parts) form.append(p.field, new Blob([p.body], { type: p.type }), p.name);
  const res = await fetch(`${srv.baseUrl}/api/driver/verification/license`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const filesColl = () => M.mongoose.connection.db.collection('documents.files');
const decidedAt = async (name: string) => (await filesColl().findOne({ filename: name }))?.metadata?.decidedAt;

test('review #6/#7: a decision stamps only that record; a correction request reopens it', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  assert.equal((await uploadLicence(token, await phonePhoto())).status, 200);
  const licence = fileOf((await M.DriverProfile.findOne({ userId: d.user._id })).licensePhotoFront);
  // The same person's passenger ID card is a separate review and must not inherit this decision.
  const idCard = await M.Store.persist({ path: await tmpImage(), mimetype: 'image/png' }, { userId: d.user._id, kind: 'id_card_front' });
  await M.User.updateOne({ _id: d.user._id }, { $set: { idCardFront: idCard } });

  const { token: sys } = await adminToken(srv, 'system_admin');
  const profile = await M.DriverProfile.findOne({ userId: d.user._id });
  const review = (action: string) => srv.api('/driver/verification/admin/review', { method: 'POST', token: sys, body: { driverProfileId: String(profile._id), action, reason: 'Synthetic review reason' } });
  assert.ok([200, 201].includes((await review('reject')).status));
  assert.ok(await decidedAt(licence), 'licence decided');
  assert.equal(await decidedAt(fileOf(idCard)), undefined, 'the passenger ID card is not stamped');
  assert.ok([200, 201].includes((await review('request_correction')).status));
  assert.equal(await decidedAt(licence), undefined, 'back under review: the clock stops');
});

test('review #8: re-uploading only the front reopens the kept back side too', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  const photo = await phonePhoto();
  const both = await uploadParts(token, [
    { field: 'licenseFront', body: photo, type: 'image/jpeg', name: 'f.jpg' },
    { field: 'licenseBack', body: photo, type: 'image/jpeg', name: 'b.jpg' },
  ]);
  assert.equal(both.status, 200, JSON.stringify(both.json));
  const back = fileOf((await M.DriverProfile.findOne({ userId: d.user._id })).licensePhotoBack);
  await M.Store.markDecided([`/api/documents/serve?file=${back}`]);
  assert.ok(await decidedAt(back));
  assert.equal((await uploadLicence(token, photo)).status, 200);
  assert.equal(await decidedAt(back), undefined, 'the kept back side follows the new review');
});

test('review #9/#12: a failed second file leaves no orphan; PDFs are refused', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  const owned = () => filesColl().countDocuments({ 'metadata.ownerId': d.user._id });
  const before = await owned();
  const garbage = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048, 7)]); // JPEG header, not an image
  const r = await uploadParts(token, [
    { field: 'licenseFront', body: await phonePhoto(), type: 'image/jpeg', name: 'f.jpg' },
    { field: 'licenseBack', body: garbage, type: 'image/jpeg', name: 'b.jpg' },
  ]);
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal(await owned(), before, 'the stored front was removed when the back failed');
  const pdf = Buffer.from(['%PDF-1.4', '1 0 obj<<>>endobj', 'trailer<<>>', '%%EOF'].join(String.fromCharCode(10)));
  const p = await uploadParts(token, [{ field: 'licenseFront', body: pdf, type: 'application/pdf', name: 'licence.pdf' }]);
  assert.equal(p.status, 415, JSON.stringify(p.json));
});

test('review #10: temp uploads are removed when OCR fails', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS' });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  ocrThrowsOnce = true;
  const r = await uploadLicence(token, await phonePhoto());
  assert.ok(r.status >= 500, String(r.status));
  const tmp = path.join(process.env.UPLOAD_ROOT!, 'private_uploads', 'tmp');
  let left = fs.existsSync(tmp) ? fs.readdirSync(tmp).length : 0;
  for (let i = 0; i < 40 && left > 0; i++) {
    await new Promise((res) => setTimeout(res, 50));
    left = fs.readdirSync(tmp).length;
  }
  assert.equal(left, 0, 'no identity photo left in the temp folder');
});

test('review #11: a legacy disk document is deleted 30 days after its decision, like a stored one', async () => {
  const legacyDir = path.join(process.env.UPLOAD_ROOT!, 'private_uploads');
  fs.mkdirSync(legacyDir, { recursive: true });
  const name = `doc_legacy_${Date.now()}.jpg`;
  fs.writeFileSync(path.join(legacyDir, name), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  await M.Store.markDecided([`/api/documents/serve?file=${name}`]);
  await M.Store.purgeExpired(new Date(Date.now() + 31 * 86_400_000));
  assert.equal(fs.existsSync(path.join(legacyDir, name)), false);
  assert.equal(await M.Store.state(name), 'not_retained');
});

// ---- re-review of the #6-#13 fixes ----
const synthEmail = (tag: string) => `retention.${tag}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@greenride.test`;

test('re-review #9: two uploads of the same document at the same time leave one stored file, the one the record points to', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: synthEmail('race') });
  const { token } = await srv.login(d.user.email, 'FixturePassword123!');
  const photo = await phonePhoto();
  // A double tap while OCR runs: both requests have read the profile before either stores its file.
  const realPersist = M.Store.persist;
  const waiting: (() => void)[] = [];
  M.Store.persist = async (...args: any[]) => {
    await new Promise<void>((release) => {
      waiting.push(release);
      if (waiting.length >= 2) waiting.forEach((r) => r());
      else setTimeout(release, 5000); // never hang the suite if only one request gets here
    });
    return realPersist.apply(M.Store, args);
  };
  let results: { status: number; json: any }[];
  try {
    results = await Promise.all([uploadLicence(token, photo), uploadLicence(token, photo)]);
  } finally {
    M.Store.persist = realPersist;
  }
  for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.json));
  const ref = fileOf((await M.DriverProfile.findOne({ userId: d.user._id })).licensePhotoFront);
  const owned = await filesColl().find({ 'metadata.ownerId': d.user._id, 'metadata.kind': 'license_front' }).toArray();
  assert.deepEqual(
    owned.map((f: any) => f.filename),
    [ref],
    'no stored licence photo is left that the record does not point to (it would never be deleted)'
  );
});

test('re-review #9: the purge job deletes stored files that no record points to once they are a day old', async () => {
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: synthEmail('orphan') });
  // Left by a crash between storing and saving, or by the old code: referenced by nothing.
  const orphan = fileOf(await M.Store.persist({ path: await tmpImage(), mimetype: 'image/png' }, { userId: d.user._id, kind: 'license_front' }));
  const kept = await M.Store.persist({ path: await tmpImage(), mimetype: 'image/png' }, { userId: d.user._id, kind: 'license_front' });
  await M.DriverProfile.updateOne({ userId: d.user._id }, { $set: { licensePhotoFront: kept } });

  await M.Store.purgeExpired(new Date(Date.now() + 60_000));
  assert.ok(await filesColl().findOne({ filename: orphan }), 'a fresh file is left alone (its upload may still be finishing)');
  await M.Store.purgeExpired(new Date(Date.now() + 2 * 86_400_000));
  assert.equal(await filesColl().findOne({ filename: orphan }), null, 'the unreferenced file is deleted');
  assert.ok(await filesColl().findOne({ filename: fileOf(kept) }), 'a file a record points to stays until its decision clock runs out');
});

test('re-review #11: legacy disk documents of records decided before this deployment get the 30-day clock (migration)', async () => {
  const { registerLegacyDocumentDecisions } = await import('../src/scripts/register-legacy-document-decisions.js');
  const legacyDir = path.join(process.env.UPLOAD_ROOT!, 'uploads');
  fs.mkdirSync(legacyDir, { recursive: true });
  const stamp = Date.now();
  const idName = `doc_${stamp}_legacyid.jpg`;
  const licName = `doc_${stamp}_legacylicence.jpg`;
  const openName = `doc_${stamp}_legacyopen.jpg`;
  for (const n of [idName, licName, openName]) fs.writeFileSync(path.join(legacyDir, n), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const decided = new Date(Date.now() - 40 * 86_400_000);

  // A passenger whose ID card a reviewer approved before this deployment.
  const rider = await M.User.create({
    fullName: 'Synthetic Legacy Rider',
    email: synthEmail('legacyrider'),
    password: 'FixturePassword123!',
    isVerified: true,
    idCardFront: `/uploads/${idName}`,
    studentVerification: { status: 'admin_verified', at: decided },
  });
  // A driver a reviewer rejected before this deployment.
  const rejected = await makeDriver({ status: 'REJECTED', email: synthEmail('legacyrejected'), docs: { licensePhotoFront: `/uploads/${licName}` } });
  await M.DriverProfile.updateOne({ _id: rejected.profile._id }, { $set: { reviewedAt: decided, adminRejectedAt: decided } });
  // Still waiting for a reviewer: no clock.
  await makeDriver({ status: 'MANUAL_REVIEW', email: synthEmail('legacyopen'), docs: { licensePhotoFront: `/uploads/${openName}` } });

  const rows = () => M.mongoose.connection.db.collection('document_legacy');
  const dry = await registerLegacyDocumentDecisions(false);
  assert.ok(dry.registered >= 2, JSON.stringify(dry));
  assert.equal(await rows().countDocuments({ file: { $in: [idName, licName, openName] } }), 0, 'a dry run changes nothing');

  const applied = await registerLegacyDocumentDecisions(true);
  assert.equal(applied.registered, dry.registered);
  assert.equal((await rows().findOne({ file: idName }))?.decidedAt?.getTime(), decided.getTime(), 'clock starts at the ID decision');
  assert.equal((await rows().findOne({ file: licName }))?.decidedAt?.getTime(), decided.getTime(), 'clock starts at the driver decision');
  assert.equal(await rows().findOne({ file: openName }), null, 'a record still under review keeps its documents');
  assert.equal((await registerLegacyDocumentDecisions(true)).registered, 0, 'running it again changes nothing');

  await M.Store.purgeExpired(new Date());
  assert.equal(fs.existsSync(path.join(legacyDir, idName)), false, 'decided 40 days ago: deleted');
  assert.equal(fs.existsSync(path.join(legacyDir, licName)), false);
  assert.equal(fs.existsSync(path.join(legacyDir, openName)), true, 'open case: kept');
  assert.equal(await M.Store.state(idName), 'not_retained');
  assert.ok(rider);
});

test('re-review #11: the migration refuses a non-local database unless CONFIRM_DB names it', async () => {
  const { migrationRefusal } = await import('../src/scripts/register-legacy-document-decisions.js');
  assert.equal(migrationRefusal({ MONGO_URI: 'mongodb://127.0.0.1:27017/greenride_db' }), null);
  assert.match(String(migrationRefusal({ MONGO_URI: 'mongodb+srv://u:p@cluster0.example.net/greenride' })), /CONFIRM_DB=greenride/);
  assert.equal(migrationRefusal({ MONGO_URI: 'mongodb+srv://u:p@cluster0.example.net/greenride', CONFIRM_DB: 'greenride' }), null);
  assert.match(String(migrationRefusal({ MONGO_URI: 'mongodb+srv://u:p@cluster0.example.net/greenride', CONFIRM_DB: 'other' })), /Refusing/);
});

test('re-review #7: a final automatic outcome (licence expired, student or document check failed) starts the clock; manual review stops it', async () => {
  const { DriverVerificationService: DV } = await import('../src/services/driverVerification.service.js');
  const cases = [
    { expect: 'LICENSE_EXPIRED', studentId: 'S1', reg: undefined as string | null | undefined, set: { validUntil: new Date(Date.now() - 86_400_000) } },
    { expect: 'DOCUMENT_VERIFICATION_FAILED', studentId: 'S1', reg: null, set: {} },
    { expect: 'STUDENT_VERIFICATION_FAILED', studentId: 'S1', reg: undefined, set: { college: 'Synthetic College' } }, // college defaults to LJ
    { expect: 'MANUAL_REVIEW', studentId: 'S1234567890', reg: undefined, set: {} },
  ];
  for (const c of cases) {
    const d = await makeDriver({ status: 'PENDING_DOCUMENTS', name: 'Synthetic Qzxv Retention', email: synthEmail(c.expect.toLowerCase()), studentId: c.studentId, reg: c.reg });
    const ref = await M.Store.persist({ path: await tmpImage(), mimetype: 'image/png' }, { userId: d.user._id, kind: 'license_front' });
    await M.DriverProfile.updateOne({ _id: d.profile._id }, { $set: { licensePhotoFront: ref, ...c.set } });
    // An earlier automatic REJECTED had started the clock (the driver may resubmit after one).
    await M.Store.markDecided([ref], new Date(Date.now() - 5 * 86_400_000));
    const r = await DV.evaluateDriverVerification(String(d.user._id));
    assert.equal(r.verificationStatus, c.expect);
    const at = await decidedAt(fileOf(ref));
    if (c.expect === 'MANUAL_REVIEW') assert.equal(at, undefined, 'back with a reviewer: the clock stops');
    else assert.ok(at && at.getTime() > Date.now() - 60_000, `${c.expect} is a decision: the clock (re)starts now, it is not cleared`);
  }
});

test('re-review: a driver a reviewer rejected, or whose access was revoked, cannot stop the deletion clock by uploading again', async () => {
  const { OcrService } = await import('../src/services/ocr.service.js');
  const realOcr = { rc: (OcrService as any).extractRCData, id: (OcrService as any).extractIdCardData };
  (OcrService as any).extractRCData = async () => ({ rawText: '' });
  (OcrService as any).extractIdCardData = async () => ({ rawTextFront: '' });
  try {
    const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: synthEmail('rejectedupload') });
    const { token } = await srv.login(d.user.email, 'FixturePassword123!');
    const photo = await phonePhoto();
    assert.equal((await uploadLicence(token, photo)).status, 200);
    const licenceRef = (await M.DriverProfile.findOne({ userId: d.user._id })).licensePhotoFront;
    const licence = fileOf(licenceRef);

    const { token: sys } = await adminToken(srv, 'system_admin');
    const reject = await srv.api('/driver/verification/admin/review', { method: 'POST', token: sys, body: { driverProfileId: String(d.profile._id), action: 'reject', reason: 'Synthetic rejection reason' } });
    assert.ok([200, 201].includes(reject.status), JSON.stringify(reject.json));
    const owned = () => filesColl().countDocuments({ 'metadata.ownerId': d.user._id });
    const storedBefore = await owned();

    const post = async (route: string, field: string) => {
      const form = new FormData();
      form.append(field, new Blob([photo], { type: 'image/jpeg' }), 'doc.jpg');
      const res = await fetch(`${srv.baseUrl}/api/driver/verification/${route}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      return { status: res.status, json: await res.json().catch(() => null) };
    };
    const tryAll = async (why: string) => {
      for (const [route, field] of [['license', 'licenseFront'], ['student-id', 'front'], ['rc', 'rcFront']]) {
        const r = await post(route, field);
        assert.equal(r.status, 403, `${why}: ${route} upload refused (${JSON.stringify(r.json)})`);
        assert.match(r.json?.message || '', /Contact support/);
      }
      const p = await M.DriverProfile.findOne({ userId: d.user._id });
      assert.equal(p.licensePhotoFront, licenceRef, `${why}: the decided record is unchanged`);
      assert.ok(await decidedAt(licence), `${why}: the decision clock keeps running`);
      assert.equal(await owned(), storedBefore, `${why}: nothing new is stored`);
    };

    await tryAll('rejected by a reviewer');
    assert.equal((await M.DriverProfile.findOne({ userId: d.user._id })).verificationStatus, 'REJECTED', 'the reviewer can still see and reopen the decision');

    await M.DriverProfile.updateOne({ _id: d.profile._id }, { $set: { revokedAt: new Date() }, $unset: { adminRejectedAt: 1 } });
    await tryAll('access revoked');

    // A reviewer's correction request reopens the case: uploads work again and the clock stops.
    await M.DriverProfile.updateOne({ _id: d.profile._id }, { $unset: { revokedAt: 1 } });
    const reopen = await srv.api('/driver/verification/admin/review', { method: 'POST', token: sys, body: { driverProfileId: String(d.profile._id), action: 'request_correction', reason: 'Synthetic: please re-upload' } });
    assert.ok([200, 201].includes(reopen.status), JSON.stringify(reopen.json));
    assert.equal((await uploadLicence(token, photo)).status, 200);
    assert.equal(await filesColl().findOne({ filename: licence }), null, 'the replaced photo is deleted');
  } finally {
    (OcrService as any).extractRCData = realOcr.rc;
    (OcrService as any).extractIdCardData = realOcr.id;
  }
});

test('re-review #9 (regression): RC and student ID uploads still store, point the record at the new file and delete the replaced one', async () => {
  const { OcrService } = await import('../src/services/ocr.service.js');
  const { Vehicle } = await import('../src/models/vehicle.model.js');
  const realOcr = { rc: (OcrService as any).extractRCData, id: (OcrService as any).extractIdCardData };
  (OcrService as any).extractRCData = async () => ({ rawText: '', ownerName: 'Synthetic Owner', vehicleModel: 'Synthetic Model' });
  (OcrService as any).extractIdCardData = async () => ({ rawTextFront: '', enrollmentNumber: 'SYN12345678' });
  try {
    const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: synthEmail('rcid') });
    const { token } = await srv.login(d.user.email, 'FixturePassword123!');
    const photo = await phonePhoto();
    const post = async (route: string, field: string) => {
      const form = new FormData();
      form.append(field, new Blob([photo], { type: 'image/jpeg' }), 'doc.jpg');
      const res = await fetch(`${srv.baseUrl}/api/driver/verification/${route}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      return { status: res.status, json: await res.json().catch(() => null) };
    };

    const rc1 = await post('rc', 'rcFront');
    assert.equal(rc1.status, 200, JSON.stringify(rc1.json));
    const v1 = await Vehicle.findById(d.vehicle._id).lean();
    assert.equal(rc1.json.data.vehicle.rcDocumentFront, v1!.rcDocumentFront, 'the response shows what was saved');
    assert.equal(v1!.ownerName, 'Synthetic Owner');
    assert.equal((v1 as any).model, 'Synthetic Model');
    const firstRc = fileOf(v1!.rcDocumentFront!);
    assert.ok(await filesColl().findOne({ filename: firstRc }));
    assert.equal((await post('rc', 'rcFront')).status, 200);
    const v2 = await Vehicle.findById(d.vehicle._id).lean();
    assert.notEqual(fileOf(v2!.rcDocumentFront!), firstRc);
    assert.equal(await filesColl().findOne({ filename: firstRc }), null, 'the replaced RC photo is deleted');

    const id = await post('student-id', 'front');
    assert.equal(id.status, 200, JSON.stringify(id.json));
    const p = await M.DriverProfile.findOne({ userId: d.user._id }).lean();
    assert.equal(id.json.data.studentIdCardFront, p.studentIdCardFront);
    assert.equal(p.studentId, 'SYN12345678');
    assert.equal(p.verificationStatus, 'OCR_PROCESSING');
    assert.ok(await filesColl().findOne({ filename: fileOf(p.studentIdCardFront) }));
  } finally {
    (OcrService as any).extractRCData = realOcr.rc;
    (OcrService as any).extractIdCardData = realOcr.id;
  }
});

// ---- a decision that lands while an upload is being processed ----
async function postDocument(token: string, route: string, field: string, image: Buffer) {
  const form = new FormData();
  form.append(field, new Blob([image], { type: 'image/jpeg' }), 'doc.jpg');
  const res = await fetch(`${srv.baseUrl}/api/driver/verification/${route}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, json: await res.json().catch(() => null) };
}

/** Replaces the three OCR readers; `duringOcr` (if set) runs once while the next upload is being read. */
async function stubOcrWithHook() {
  const { OcrService } = await import('../src/services/ocr.service.js');
  const O = OcrService as any;
  const real = { license: O.extractLicenseData, id: O.extractIdCardData, rc: O.extractRCData };
  const hook: { duringOcr: null | (() => Promise<void>) } = { duringOcr: null };
  const reader = (result: Record<string, unknown>) => async () => {
    const run = hook.duringOcr;
    hook.duringOcr = null;
    if (run) await run();
    return result;
  };
  O.extractLicenseData = reader({ licenseNumber: '', licenseName: '', rawText: '' });
  O.extractIdCardData = reader({ rawTextFront: '' });
  O.extractRCData = reader({ rawText: '' });
  const restore = () => {
    O.extractLicenseData = real.license;
    O.extractIdCardData = real.id;
    O.extractRCData = real.rc;
  };
  return { hook, restore };
}

test('a Reject or Revoke that lands while OCR reads an upload: the new file is discarded, the decision and its clock stand', async () => {
  const { DriverVerificationService: DV } = await import('../src/services/driverVerification.service.js');
  const { AdminService } = await import('../src/services/admin.service.js');
  const { Vehicle } = await import('../src/models/vehicle.model.js');
  const { user: reviewer } = await adminToken(srv, 'system_admin');
  const { hook, restore } = await stubOcrWithHook();
  const cases = [
    { route: 'license', field: 'licenseFront', on: 'profile', ref: 'licensePhotoFront', decision: 'reject' },
    { route: 'student-id', field: 'front', on: 'profile', ref: 'studentIdCardFront', decision: 'revoke' },
    { route: 'rc', field: 'rcFront', on: 'vehicle', ref: 'rcDocumentFront', decision: 'reject' },
    { route: 'rc', field: 'rcFront', on: 'vehicle', ref: 'rcDocumentFront', decision: 'revoke' },
  ];
  try {
    const photo = await phonePhoto();
    for (const c of cases) {
      const why = `${c.decision} during ${c.route} OCR`;
      const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: synthEmail(`ocr${c.route.replace('-', '')}${c.decision}`) });
      const { token } = await srv.login(d.user.email, 'FixturePassword123!');
      const record = async (): Promise<any> => (c.on === 'profile' ? M.DriverProfile.findById(d.profile._id).lean() : Vehicle.findById(d.vehicle._id).lean());
      const first = await postDocument(token, c.route, c.field, photo);
      assert.equal(first.status, 200, `${why}: first upload ${JSON.stringify(first.json)}`);
      const reviewed = (await record())[c.ref];
      assert.ok(reviewed, `${why}: the first upload is attached`);
      // Only a verified driver can be revoked: approve first (that decision also starts the clock).
      if (c.decision === 'revoke') await DV.reviewDriverVerification(String(d.profile._id), String(reviewer._id), 'approve');
      const storedBefore = await filesColl().countDocuments({ 'metadata.ownerId': d.user._id });

      hook.duringOcr =
        c.decision === 'reject'
          ? async () => void (await DV.reviewDriverVerification(String(d.profile._id), String(reviewer._id), 'reject', 'Synthetic rejection during OCR'))
          : async () => void (await AdminService.revokeDriverEligibility(String(reviewer._id), String(d.user._id), 'Synthetic revocation during OCR'));
      const r = await postDocument(token, c.route, c.field, photo);
      assert.equal(hook.duringOcr, null, `${why}: the decision ran during OCR`);

      assert.equal(r.status, 403, `${why}: ${JSON.stringify(r.json)}`);
      assert.match(
        r.json?.message || '',
        c.decision === 'reject'
          ? /^A reviewer rejected this driver application \(Synthetic rejection during OCR\)\. Contact support to request a review\.$/
          : /^Your driver access was revoked by the GreenRide team\. Contact support to request a review\.$/,
        why
      );
      assert.equal((await record())[c.ref], reviewed, `${why}: the record still points at the reviewed file`);
      assert.ok(await filesColl().findOne({ filename: fileOf(reviewed) }), `${why}: the reviewed file is kept`);
      assert.equal(await filesColl().countDocuments({ 'metadata.ownerId': d.user._id }), storedBefore, `${why}: the new file is deleted`);
      const p = await M.DriverProfile.findById(d.profile._id).lean();
      assert.equal(p.verificationStatus, 'REJECTED', `${why}: the decided case is not reopened`);
      assert.ok(await decidedAt(fileOf(reviewed)), `${why}: the deletion clock keeps running`);
    }
  } finally {
    hook.duringOcr = null;
    restore();
  }
});

test('a Reject that lands right after the new file is attached still starts the deletion clock', async () => {
  const { DriverVerificationService: DV } = await import('../src/services/driverVerification.service.js');
  const { Vehicle } = await import('../src/models/vehicle.model.js');
  const { user: reviewer } = await adminToken(srv, 'system_admin');
  const { restore } = await stubOcrWithHook();
  const realAttach = M.Store.attach;
  try {
    const photo = await phonePhoto();
    for (const c of [
      { route: 'license', field: 'licenseFront', on: 'profile', ref: 'licensePhotoFront' },
      { route: 'rc', field: 'rcFront', on: 'vehicle', ref: 'rcDocumentFront' },
    ]) {
      const why = `reject after the ${c.route} file is attached`;
      const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: synthEmail(`late${c.route}`) });
      const { token } = await srv.login(d.user.email, 'FixturePassword123!');
      // The reviewer's whole Reject (including starting the clock) runs between the attach and the
      // rest of the upload request.
      M.Store.attach = async (...args: any[]) => {
        await realAttach.apply(M.Store, args);
        M.Store.attach = realAttach;
        await DV.reviewDriverVerification(String(d.profile._id), String(reviewer._id), 'reject', 'Synthetic rejection after attach');
      };
      const r = await postDocument(token, c.route, c.field, photo);
      assert.equal(r.status, 200, `${why}: the upload landed before the decision (${JSON.stringify(r.json)})`);
      const rec: any = c.on === 'profile' ? await M.DriverProfile.findById(d.profile._id).lean() : await Vehicle.findById(d.vehicle._id).lean();
      assert.ok(rec[c.ref], why);
      assert.equal((await M.DriverProfile.findById(d.profile._id).lean()).verificationStatus, 'REJECTED', `${why}: the decision stands`);
      assert.ok(await decidedAt(fileOf(rec[c.ref])), `${why}: the upload must not stop the clock the decision started`);
    }
  } finally {
    M.Store.attach = realAttach;
    restore();
  }
});

async function tmpImage() {
  const p = path.join(process.env.UPLOAD_ROOT!, `synthetic-${Date.now()}.png`);
  await sharp({ create: { width: 64, height: 64, channels: 3, background: '#cccccc' } }).png().toFile(p);
  return p;
}
