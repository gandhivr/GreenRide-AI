import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

/**
 * M2 (failing-first for S1): automatic student-ID approval needs independent roster evidence —
 * a roster record found by the enrollment number read from the card, whose name is on the card and
 * matches the account. Self-typed numbers or a stray name token never auto-approve.
 */
const M: Record<string, any> = {};
let ocrResult: any = {};
let originalOcr: any;
let srv: TestServer;
/** Runs once while the (stubbed) OCR is "reading the card": something the user does meanwhile. */
let duringOcr: null | (() => Promise<void>) = null;

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.StudentMaster = (await import('../src/models/studentMaster.model.js')).StudentMaster;
  M.Verify = (await import('../src/services/verification.service.js')).VerificationService;
  M.Ocr = (await import('../src/services/ocr.service.js')).OcrService;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  originalOcr = M.Ocr.extractIdCardData;
  M.Ocr.extractIdCardData = async () => {
    const hook = duringOcr;
    duringOcr = null;
    if (hook) await hook();
    return ocrResult;
  };
});

after(async () => {
  M.Ocr.extractIdCardData = originalOcr;
  await srv.close();
  await disconnectDb();
});

async function student(email: string, fullName: string, enrollmentNumber?: string) {
  await M.User.deleteOne({ email });
  return M.User.create({ fullName, email, password: 'Roster-Test-1', role: 'Student', isVerified: true, accountStatus: 'active', enrollmentNumber });
}

/** A real (blank, synthetic) image: storage re-encodes the upload, so the file must exist. */
async function syntheticCard() {
  const p = path.join(os.tmpdir(), `gr-card-${Date.now()}-${Math.random().toString(36).slice(2)}.png`);
  await sharp({ create: { width: 640, height: 400, channels: 3, background: '#e5e7eb' } }).png().toFile(p);
  return p;
}

const card = (enrollmentNumber: string, text: string) => ({
  enrollmentNumber,
  studentName: '',
  universityName: 'LJ University',
  mobileNumber: '',
  rawTextFront: text,
  rawTextBack: '',
});

test('a self-typed enrollment number with no roster record is never auto-approved', async () => {
  const u = await student('self.typed@greenride.test', 'Synthetic Selftyped Person', 'SELF123456');
  ocrResult = card('SELF123456', 'LJ UNIVERSITY STUDENT CARD Synthetic Selftyped Person SELF123456');
  await M.Verify.verifyStudentIdCard(u._id.toString(), await syntheticCard());
  const saved = await M.User.findById(u._id);
  assert.equal(saved.verifiedByAI, false, 'no independent record: a reviewer decides');
  assert.equal(saved.studentVerification.status, 'pending');
});

test('a name found somewhere in the roster no longer forces approval', async () => {
  await M.StudentMaster.deleteMany({ enrollmentNumber: 'DEMO-NAME1' });
  await M.StudentMaster.create({ enrollmentNumber: 'DEMO-NAME1', studentName: 'Synthetic Namesake Person', universityName: 'LJ University' });
  const u = await student('namesake@greenride.test', 'Synthetic Namesake Person');
  ocrResult = card('', 'STUDENT CARD Synthetic Namesake Person');
  await M.Verify.verifyStudentIdCard(u._id.toString(), await syntheticCard());
  const saved = await M.User.findById(u._id);
  assert.equal(saved.verifiedByAI, false);
  assert.equal(saved.studentVerification.status, 'pending');
});

test('card enrollment + name on card + matching account name is roster-verified', async () => {
  await M.StudentMaster.deleteMany({ enrollmentNumber: 'DEMO-T01' });
  const roster = await M.StudentMaster.create({ enrollmentNumber: 'DEMO-T01', studentName: 'Synthetic Match Person', universityName: 'LJ University' });
  const u = await student('roster.match@greenride.test', 'Synthetic Match Person');
  ocrResult = card('DEMO-T01', 'LJ UNIVERSITY Synthetic Match Person ENROLLMENT DEMO-T01');
  await M.Verify.verifyStudentIdCard(u._id.toString(), await syntheticCard());
  const saved = await M.User.findById(u._id);
  assert.equal(saved.verifiedByAI, true);
  assert.equal(saved.studentVerification.status, 'roster_verified');
  assert.equal(String(saved.studentVerification.rosterRecordId), String(roster._id));
  assert.equal(saved.enrollmentNumber, 'DEMO-T01');
});

test('a reviewer decision is recorded on the account, with who decided and why (N15)', async () => {
  const { token, user: reviewer } = await adminToken(srv, 'verification_reviewer');
  const { Notification } = await import('../src/models/notification.model.js');
  const submit = (u: any) => Notification.create({ userId: u._id, type: 'STUDENT_VERIFICATION', title: 't', message: 'm', status: 'pending', verifiedByAI: false });
  const a = await student('review.approve@greenride.test', 'Synthetic Approve Person');
  const na = await submit(a);
  const ok = await srv.api(`/verification/approve/${a._id}`, { method: 'POST', token, body: { notificationId: String(na._id) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  const approved = await M.User.findById(a._id);
  assert.equal(approved.studentVerification.status, 'admin_verified');
  assert.equal(String(approved.studentVerification.reviewedBy), String(reviewer._id));

  const b = await student('review.reject@greenride.test', 'Synthetic Reject Person');
  const nb = await submit(b);
  const no = await srv.api(`/verification/reject/${b._id}`, { method: 'POST', token, body: { reason: 'Photo is blurred', notificationId: String(nb._id) } });
  assert.equal(no.status, 200);
  const rejected = await M.User.findById(b._id);
  assert.equal(rejected.studentVerification.status, 'rejected');
  assert.equal(rejected.studentVerification.reason, 'Photo is blurred');
  assert.equal(rejected.isVerified, true, 'rejecting the optional ID never removes LJ-email access');
});

test('migration: reviewer approvals stay verified, old automatic approvals go back to a reviewer', async () => {
  const { migrateStudentVerification } = await import('../src/scripts/migrate-student-verification.js');
  const { Notification } = await import('../src/models/notification.model.js');
  const legacy = async (email: string, status: 'approved' | 'rejected' | 'pending', verifiedByAI: boolean) => {
    const u = await student(email, 'Synthetic Legacy Person');
    await M.User.updateOne({ _id: u._id }, { $unset: { studentVerification: 1 }, $set: { verifiedByAI, studentIdUploaded: true } });
    const n = await Notification.create({ userId: u._id, type: 'STUDENT_VERIFICATION', title: 'legacy', message: 'legacy', status, verifiedByAI, rejectionReason: status === 'rejected' ? 'Blurred' : undefined });
    return { u, n };
  };
  const byReviewer = await legacy('legacy.reviewer@greenride.test', 'approved', false);
  const byOldAi = await legacy('legacy.ai@greenride.test', 'approved', true);
  const rejected = await legacy('legacy.rejected@greenride.test', 'rejected', false);

  const dry = await migrateStudentVerification(false);
  assert.ok(dry.admin_verified >= 1 && dry.reopenedForReview >= 1 && dry.rejected >= 1);
  assert.equal((await M.User.findById(byOldAi.u._id).lean()).studentVerification, undefined, 'dry run changes nothing');

  await migrateStudentVerification(true);
  assert.equal((await M.User.findById(byReviewer.u._id)).studentVerification.status, 'admin_verified');
  const ai = await M.User.findById(byOldAi.u._id);
  assert.equal(ai.studentVerification.status, 'pending');
  assert.equal(ai.verifiedByAI, false);
  const reopened = await Notification.findById(byOldAi.n._id);
  assert.equal(reopened!.status, 'pending', 'back in the reviewer queue');
  const rej = await M.User.findById(rejected.u._id);
  assert.equal(rej.studentVerification.status, 'rejected');
  assert.equal(rej.studentVerification.reason, 'Blurred');
  assert.equal(rej.isVerified, true);
});

test('review #33: a decision needs an open submission; a new upload supersedes the older one', async () => {
  const { token } = await adminToken(srv, 'verification_reviewer');
  const { Notification } = await import('../src/models/notification.model.js');
  const u = await student('review.stale@greenride.test', 'Synthetic Stale Person');
  const none = await srv.api(`/verification/approve/${u._id}`, { method: 'POST', token, body: { notificationId: '0123456789abcdef01234567' } });
  assert.equal(none.status, 409, 'nothing waiting for review');
  ocrResult = card('', 'nothing readable');
  await M.Verify.verifyStudentIdCard(u._id.toString(), await syntheticCard());
  await M.Verify.verifyStudentIdCard(u._id.toString(), await syntheticCard());
  const subs = await Notification.find({ userId: u._id, type: 'STUDENT_VERIFICATION' }).sort({ createdAt: 1 });
  assert.deepEqual(subs.map((n: any) => n.status), ['superseded', 'pending']);
});

test('review #34/#36/#35: a claimed roster record, extra name words, and no roster data back to the uploader', async () => {
  await M.StudentMaster.deleteMany({ enrollmentNumber: 'DEMO-T02' });
  await M.StudentMaster.create({ enrollmentNumber: 'DEMO-T02', studentName: 'Synthetic Claim Person', universityName: 'LJ University', mobileNumber: '9000000002' });
  ocrResult = card('DEMO-T02', 'LJ UNIVERSITY Synthetic Claim Person DEMO-T02');
  const first = await student('claim.first@greenride.test', 'Synthetic Claim Person');
  const r1 = await M.Verify.verifyStudentIdCard(first._id.toString(), await syntheticCard());
  assert.equal(r1.verifiedByAI, true);
  assert.equal(r1.masterData, undefined, 'roster fields are never returned to the uploader');
  const second = await student('claim.second@greenride.test', 'Synthetic Claim Person');
  const r2 = await M.Verify.verifyStudentIdCard(second._id.toString(), await syntheticCard());
  assert.equal(r2.verifiedByAI, false, 'the same roster record cannot verify a second account');
  const extra = await student('claim.extra@greenride.test', 'Synthetic Claim Person Impostor');
  await M.User.updateMany({ email: { $in: ['claim.first@greenride.test'] } }, { $set: { 'studentVerification.status': 'pending' } });
  const r3 = await M.Verify.verifyStudentIdCard(extra._id.toString(), await syntheticCard());
  assert.equal(r3.verifiedByAI, false, 'an account name with words the roster lacks goes to a reviewer');
});

// --- Re-review of the fix commits (mfa-identity area) ---

async function cardPng() {
  return sharp({ create: { width: 640, height: 400, channels: 3, background: '#e5e7eb' } }).png().toBuffer();
}

/** Multipart POST /verification/upload-id as the student: text fields first, then the image fields named. */
async function uploadId(token: string, files: string[], fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  for (const field of files) form.append(field, new Blob([await cardPng()], { type: 'image/png' }), `${field}.png`);
  const res = await fetch(`${srv.baseUrl}/api/verification/upload-id`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, json: await res.json().catch(() => null) };
}

const tmpFiles = () => {
  const dir = path.join(process.env.UPLOAD_ROOT!, 'private_uploads', 'tmp');
  return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
};

async function roster(enrollmentNumber: string, studentName: string, mobileNumber?: string) {
  await M.StudentMaster.deleteMany({ enrollmentNumber });
  return M.StudentMaster.create({ enrollmentNumber, studentName, universityName: 'LJ University', ...(mobileNumber ? { mobileNumber } : {}) });
}

const decide = (token: string, kind: 'approve' | 'reject', userId: unknown, notificationId?: unknown) =>
  srv.api(`/verification/${kind}/${userId}`, {
    method: 'POST',
    token,
    body: { ...(notificationId ? { notificationId: String(notificationId) } : {}), ...(kind === 'reject' ? { reason: 'Photo is blurred' } : {}) },
  });

test('re-review #32: a rename while the card is being read never ends up verified under the new name', async () => {
  await roster('DEMO-T03', 'Synthetic Race Person');
  const u = await student('race.rename@greenride.test', 'Synthetic Race Person');
  ocrResult = card('DEMO-T03', 'LJ UNIVERSITY Synthetic Race Person DEMO-T03');
  const { AuthService } = await import('../src/services/auth.service.js');
  duringOcr = async () => {
    await AuthService.updateUserSettings(String(u._id), { fullName: 'Somebody Else Entirely' });
  };
  let error: any = null;
  try {
    await M.Verify.verifyStudentIdCard(String(u._id), await syntheticCard());
  } catch (err) {
    error = err;
  }
  const saved = await M.User.findById(u._id);
  assert.equal(saved.fullName, 'Somebody Else Entirely');
  assert.notEqual(saved.studentVerification?.status, 'roster_verified', 'the new name was never checked against the roster');
  assert.equal(saved.verifiedByAI, false);
  assert.equal(error?.statusCode, 409, 'the student is asked to upload again');
  assert.equal(await M.Notification.countDocuments({ userId: u._id, type: 'STUDENT_VERIFICATION' }), 0, 'nothing queued under a name nobody checked');
});

test('re-review #32: after a name change, approve is refused and points the reviewer at reject; reject works so the student can resubmit', async () => {
  const { token } = await adminToken(srv, 'verification_reviewer');
  const u = await student('snapshot.name@greenride.test', 'Synthetic Snapshot Person');
  const n = await M.Notification.create({
    userId: u._id,
    type: 'STUDENT_VERIFICATION',
    title: 't',
    message: 'm',
    status: 'pending',
    studentDetails: { fullName: 'Synthetic Snapshot Person', email: u.email, university: 'LJ University' },
  });
  // An audited correction by an admin (the student cannot rename a linked account themselves).
  await M.User.updateOne({ _id: u._id }, { $set: { fullName: 'Synthetic Renamed Person', 'studentVerification.status': 'pending' } });

  const approve = await decide(token, 'approve', u._id, n._id);
  assert.equal(approve.status, 409, JSON.stringify(approve.json));
  assert.match(approve.json.message, /reject/i, 'the reviewer is told what to do instead');
  assert.match(approve.json.message, /upload/i);
  assert.equal((await M.User.findById(u._id)).studentVerification.status, 'pending', 'the new name is never approved');
  assert.equal((await M.Notification.findById(n._id)).status, 'pending');

  const reason = 'The name on your account was corrected. Please upload your student ID again.';
  const reject = await srv.api(`/verification/reject/${u._id}`, { method: 'POST', token, body: { notificationId: String(n._id), reason } });
  assert.equal(reject.status, 200, JSON.stringify(reject.json));
  const rejected = await M.User.findById(u._id);
  assert.equal(rejected.studentVerification.status, 'rejected');
  assert.equal(rejected.studentVerification.reason, reason);
  assert.equal(rejected.fullName, 'Synthetic Renamed Person', 'the corrected name stays');
  const decided = await M.Notification.findById(n._id);
  assert.equal(decided.status, 'rejected');
  assert.equal(decided.rejectionReason, reason);

  // The student uploads again; the new submission carries the corrected name.
  ocrResult = card('', 'nothing readable');
  const again = await M.Verify.verifyStudentIdCard(String(u._id), await syntheticCard());
  assert.equal((await M.User.findById(u._id)).studentVerification.status, 'pending');
  assert.equal((await M.Notification.findById(again.notificationId)).studentDetails.fullName, 'Synthetic Renamed Person');
});

test('re-review #33: a decision names the reviewed submission; a replaced one cannot be decided, and only one decision applies', async () => {
  const { token } = await adminToken(srv, 'verification_reviewer');
  const u = await student('stale.dialog@greenride.test', 'Synthetic Dialog Person');
  ocrResult = card('', 'nothing readable');
  const first = await M.Verify.verifyStudentIdCard(String(u._id), await syntheticCard());
  const second = await M.Verify.verifyStudentIdCard(String(u._id), await syntheticCard()); // card B, nobody saw it yet

  const stale = await decide(token, 'approve', u._id, first.notificationId);
  assert.equal(stale.status, 409, JSON.stringify(stale.json));
  assert.equal((await M.User.findById(u._id)).studentVerification.status, 'pending', 'card B was not approved through the old dialog');
  assert.equal((await M.Notification.findById(second.notificationId)).status, 'pending');
  assert.equal((await decide(token, 'approve', u._id)).status, 400, 'the submission must be named');

  const other = await student('stale.other@greenride.test', 'Synthetic Other Person');
  const foreign = await M.Notification.create({ userId: other._id, type: 'STUDENT_VERIFICATION', title: 't', message: 'm', status: 'pending', studentDetails: { fullName: other.fullName } });
  assert.equal((await decide(token, 'approve', u._id, foreign._id)).status, 409, "another student's submission");

  const both = await Promise.all([decide(token, 'approve', u._id, second.notificationId), decide(token, 'reject', u._id, second.notificationId)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.json)));
  const decided = await M.Notification.findById(second.notificationId);
  const account = await M.User.findById(u._id);
  assert.equal(account.studentVerification.status, decided.status === 'approved' ? 'admin_verified' : 'rejected', 'the account and the submission agree');
});

test('re-review #33: an older pending item from before superseding cannot override a newer decision', async () => {
  const { token } = await adminToken(srv, 'verification_reviewer');
  const u = await student('legacy.order@greenride.test', 'Synthetic Order Person');
  const older = await M.Notification.create({ userId: u._id, type: 'STUDENT_VERIFICATION', title: 'old', message: 'old', status: 'pending', studentDetails: { fullName: u.fullName } });
  await M.Notification.create({ userId: u._id, type: 'STUDENT_VERIFICATION', title: 'new', message: 'new', status: 'approved', verifiedByAI: true, studentDetails: { fullName: u.fullName } });
  await M.User.updateOne({ _id: u._id }, { $set: { studentVerification: { status: 'roster_verified', at: new Date() } } });
  const r = await decide(token, 'reject', u._id, older._id);
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal((await M.User.findById(u._id)).studentVerification.status, 'roster_verified');
  assert.equal((await M.Notification.findById(older._id)).status, 'superseded', 'the stale item leaves the queue');
});

test('re-review #34: a typed enrollment number on another verified account does not block the real owner', async () => {
  await roster('DEMO-T04', 'Synthetic Owner Person');
  const blocker = await student('typed.blocker@greenride.test', 'Synthetic Blocker Person', 'DEMO-T04');
  await M.User.updateOne({ _id: blocker._id }, { $set: { studentVerification: { status: 'admin_verified', at: new Date() } } });
  const owner = await student('real.owner@greenride.test', 'Synthetic Owner Person');
  ocrResult = card('DEMO-T04', 'LJ UNIVERSITY Synthetic Owner Person DEMO-T04');
  const r = await M.Verify.verifyStudentIdCard(String(owner._id), await syntheticCard());
  assert.equal(r.verifiedByAI, true, 'only an account holding the roster record blocks it');
});

test('re-review #34: an upload without a card never changes the stored enrollment number', async () => {
  const u = await student('typed.nofile@greenride.test', 'Synthetic Nofile Person', 'KEEP-0001');
  const { token } = await srv.login(u.email, 'Roster-Test-1');
  const r = await uploadId(token, [], { enrollmentNumber: 'DEMO-T04' });
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal((await M.User.findById(u._id)).enrollmentNumber, 'KEEP-0001');
  await M.User.updateOne({ _id: u._id }, { $set: { studentVerification: { status: 'admin_verified', at: new Date() } } });
  ocrResult = card('', 'nothing readable');
  const up = await uploadId(token, ['front'], { enrollmentNumber: 'DEMO-T04' });
  assert.equal(up.status, 200, JSON.stringify(up.json));
  assert.equal((await M.User.findById(u._id)).enrollmentNumber, 'KEEP-0001', 'a verified account keeps its number');
});

test('re-review #34: a reviewer-approved card holds its roster record, so a second account still goes to a reviewer', async () => {
  const { token } = await adminToken(srv, 'verification_reviewer');
  await roster('DEMO-T06', 'Synthetic Held Person');
  ocrResult = card('DEMO-T06', 'LJ UNIVERSITY Synthetic Held Person DEMO-T06');
  const first = await student('held.first@greenride.test', 'Synthetic Held Person Middle');
  const r1 = await M.Verify.verifyStudentIdCard(String(first._id), await syntheticCard());
  assert.equal(r1.verifiedByAI, false, 'an extra name word goes to a reviewer');
  const ok = await decide(token, 'approve', first._id, r1.notificationId);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  const second = await student('held.second@greenride.test', 'Synthetic Held Person');
  const r2 = await M.Verify.verifyStudentIdCard(String(second._id), await syntheticCard());
  assert.equal(r2.verifiedByAI, false, 'the record is already held by the reviewer-approved account');
});

test('re-review #35: nothing the uploader can see tells whether a roster record matched a typed number', async () => {
  await roster('DEMO-T05', 'Synthetic Oracle Person', '9000000005');
  const u = await student('oracle.probe@greenride.test', 'Synthetic Prober Account');
  const { token } = await srv.login(u.email, 'Roster-Test-1');
  const views: string[] = [];
  const scores: unknown[] = [];
  for (const text of ['LJ UNIVERSITY Synthetic Oracle Person', 'LJ UNIVERSITY Unrelated Words Here']) {
    ocrResult = card('', text);
    const up = await uploadId(token, ['front'], { enrollmentNumber: 'DEMO-T05' });
    assert.equal(up.status, 200, JSON.stringify(up.json));
    const me = await srv.api('/auth/me', { token });
    const feed = await srv.api('/notifications', { token });
    assert.equal(feed.status, 200);
    views.push(JSON.stringify(up.json), JSON.stringify(me.json), JSON.stringify(feed.json));
    scores.push([up.json.data.verificationScore, up.json.data.user?.verificationScore, me.json.data.user?.verificationScore]);
  }
  assert.deepEqual(scores[0], scores[1], 'no score that changes with the roster match');
  for (const v of views) {
    assert.ok(!v.includes('9000000005'), 'no roster field reaches the uploader');
    assert.ok(!/AI Match|confidence|scored \d/i.test(v), 'no score in the texts the uploader sees');
  }
});

test('review #10 (re-review): a back-only ID upload leaves no photo in the temp folder', async () => {
  const u = await student('tmp.backonly@greenride.test', 'Synthetic Tmp Person');
  const { token } = await srv.login(u.email, 'Roster-Test-1');
  const before = new Set(tmpFiles());
  const r = await uploadId(token, ['back']);
  assert.equal(r.status, 400, JSON.stringify(r.json));
  let left = tmpFiles().filter((f) => !before.has(f));
  for (let i = 0; i < 40 && left.length > 0; i++) {
    await new Promise((res) => setTimeout(res, 50));
    left = tmpFiles().filter((f) => !before.has(f));
  }
  assert.deepEqual(left, [], 'the back-side photo is removed when the response ends');
});

// --- identity area: concurrent uploads, legacy roster holders ---

const storedName = (ref: unknown) => String(ref || '').split('file=')[1] || '';

test('two uploads of the student ID at the same time leave no stored photo that the account does not point to', async () => {
  const u = await student('race.upload@greenride.test', 'Synthetic Upload Race Person');
  ocrResult = card('', 'nothing readable');
  const photos = [await syntheticCard(), await syntheticCard(), await syntheticCard(), await syntheticCard()];
  // A second tab or device: both uploads have read the account before either stores its photos.
  const stub = M.Ocr.extractIdCardData;
  const waiting: (() => void)[] = [];
  M.Ocr.extractIdCardData = async () => {
    await new Promise<void>((release) => {
      waiting.push(release);
      if (waiting.length >= 2) waiting.forEach((r) => r());
      else setTimeout(release, 5000); // never hang the suite if only one upload gets here
    });
    return ocrResult;
  };
  let results: PromiseSettledResult<any>[];
  try {
    results = await Promise.allSettled([
      M.Verify.verifyStudentIdCard(String(u._id), photos[0], photos[1]),
      M.Verify.verifyStudentIdCard(String(u._id), photos[2], photos[3]),
    ]);
  } finally {
    M.Ocr.extractIdCardData = stub;
  }
  assert.ok(results.some((r) => r.status === 'fulfilled'), JSON.stringify(results));
  for (const r of results) {
    if (r.status === 'rejected') assert.equal(r.reason?.statusCode, 409, String(r.reason?.message || r.reason));
  }
  const account = await M.User.findById(u._id);
  const mongoose = (await import('mongoose')).default;
  const stored = await mongoose.connection.db!.collection('documents.files').find({ 'metadata.ownerId': u._id }).toArray();
  assert.deepEqual(
    stored.map((f: any) => f.filename).sort(),
    [storedName(account.idCardFront), storedName(account.idCardBack)].sort(),
    'every stored photo is one the account points to (an unreferenced one would never be deleted)'
  );
  const waitingItems = await M.Notification.find({ userId: u._id, type: 'STUDENT_VERIFICATION', status: 'pending' });
  assert.equal(waitingItems.length, 1, 'one submission waits for a reviewer');
  assert.equal(waitingItems[0].idCardImages.front, account.idCardFront, 'and it shows the card the account holds');
});

test('backfill: a reviewer-approved account from before rosterRecordId gets the one unclaimed record its number names', async () => {
  const { backfillRosterRecordIds } = await import('../src/scripts/migrate-student-verification.js');
  const r1 = await roster('DEMO-B01', 'Synthetic Backfill One');
  const r2 = await roster('DEMO-B02', 'Synthetic Backfill Two');
  await roster('DEMO-B03', 'Synthetic Backfill Three');
  await roster('DEMO-B04', 'Synthetic Backfill Four');
  const legacy = async (email: string, enrollmentNumber: string, extra: Record<string, unknown> = {}) => {
    const u = await student(email, 'Synthetic Backfill Person', enrollmentNumber);
    await M.User.updateOne({ _id: u._id }, { $set: { studentVerification: { status: 'admin_verified', at: new Date('2026-06-01T00:00:00Z') }, ...extra } });
    return u;
  };
  const plain = await legacy('backfill.plain@greenride.test', 'DEMO-B01');
  const holder = await student('backfill.holder@greenride.test', 'Synthetic Backfill Two');
  await M.User.updateOne({ _id: holder._id }, { $set: { studentVerification: { status: 'roster_verified', rosterRecordId: r2._id, at: new Date() } } });
  const claimed = await legacy('backfill.claimed@greenride.test', 'DEMO-B02');
  const twinA = await legacy('backfill.twin.a@greenride.test', 'DEMO-B03');
  const twinB = await legacy('backfill.twin.b@greenride.test', 'DEMO-B03');
  const noRecord = await legacy('backfill.none@greenride.test', 'DEMO-B99');
  const cardDiffers = await legacy('backfill.card@greenride.test', 'DEMO-B04', { ocrData: { enrollmentNumber: 'DEMO-B05' } });
  const notReviewed = await student('backfill.pending@greenride.test', 'Synthetic Backfill Person', 'DEMO-B01');
  await M.User.updateOne({ _id: notReviewed._id }, { $set: { studentVerification: { status: 'pending', at: new Date() } } });

  const outcome = (run: any, u: any) => run.report.find((x: any) => x.userId === String(u._id))?.outcome;
  const dry = await backfillRosterRecordIds(false);
  assert.equal(outcome(dry, plain), 'assigned');
  assert.equal((await M.User.findById(plain._id)).studentVerification.rosterRecordId, undefined, 'a dry run writes nothing');

  const run = await backfillRosterRecordIds(true);
  assert.equal(outcome(run, plain), 'assigned');
  assert.equal(outcome(run, claimed), 'claimed', 'a record another account holds is never given to a second one');
  assert.equal(outcome(run, twinA), 'ambiguous');
  assert.equal(outcome(run, twinB), 'ambiguous', 'two legacy accounts naming one record: neither gets it');
  assert.equal(outcome(run, noRecord), 'no_roster_record');
  assert.equal(outcome(run, cardDiffers), 'card_number_differs', 'the number read from the card disagrees: a person decides');
  assert.equal(outcome(run, notReviewed), undefined, 'only reviewer-approved accounts are considered');
  for (const u of [claimed, twinA, twinB, noRecord, cardDiffers]) {
    assert.equal((await M.User.findById(u._id)).studentVerification.rosterRecordId, undefined, `${u.email} unchanged`);
  }
  const after = await M.User.findById(plain._id);
  assert.equal(String(after.studentVerification.rosterRecordId), String(r1._id));
  assert.equal(after.studentVerification.status, 'admin_verified');
  assert.equal(after.studentVerification.at.toISOString(), '2026-06-01T00:00:00.000Z', 'the decision itself is not changed');
  assert.ok(run.counts.assigned >= 1 && run.counts.claimed >= 1 && run.counts.ambiguous >= 2, JSON.stringify(run.counts));

  const rerun = await backfillRosterRecordIds(true);
  assert.equal(outcome(rerun, plain), undefined, 'idempotent: an account that holds its record is not considered again');

  // What the backfill is for: the record now counts as held, so a second account goes to a reviewer.
  ocrResult = card('DEMO-B01', 'LJ UNIVERSITY Synthetic Backfill One DEMO-B01');
  const second = await student('backfill.second@greenride.test', 'Synthetic Backfill One');
  const r = await M.Verify.verifyStudentIdCard(String(second._id), await syntheticCard());
  assert.equal(r.verifiedByAI, false);
});
