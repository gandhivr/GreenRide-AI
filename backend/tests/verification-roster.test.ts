import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.StudentMaster = (await import('../src/models/studentMaster.model.js')).StudentMaster;
  M.Verify = (await import('../src/services/verification.service.js')).VerificationService;
  M.Ocr = (await import('../src/services/ocr.service.js')).OcrService;
  originalOcr = M.Ocr.extractIdCardData;
  M.Ocr.extractIdCardData = async () => ocrResult;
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
  await submit(a);
  const ok = await srv.api(`/verification/approve/${a._id}`, { method: 'POST', token });
  assert.equal(ok.status, 200);
  const approved = await M.User.findById(a._id);
  assert.equal(approved.studentVerification.status, 'admin_verified');
  assert.equal(String(approved.studentVerification.reviewedBy), String(reviewer._id));

  const b = await student('review.reject@greenride.test', 'Synthetic Reject Person');
  await submit(b);
  const no = await srv.api(`/verification/reject/${b._id}`, { method: 'POST', token, body: { reason: 'Photo is blurred' } });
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
  const none = await srv.api(`/verification/approve/${u._id}`, { method: 'POST', token });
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
