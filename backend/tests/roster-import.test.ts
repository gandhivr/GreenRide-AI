/**
 * N13 / M5: the roster CSV is accepted on its own route, its headers are recognised, institute codes
 * are stored, the import is audited with counts only, and roster-linked accounts get their campus -
 * never over a reviewer's decision. Synthetic DEMO-* rows only.
 */
import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';
import { makeActiveDriver } from './affiliation-fixtures.js';

let server: TestServer;
const M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.StudentMaster = (await import('../src/models/studentMaster.model.js')).StudentMaster;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
  M.Csv = (await import('../src/services/csvImport.service.js')).CsvImportService;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function upload(token: string, body: string | Buffer, name: string, type: string, fields: Record<string, string> = {}) {
  const form = new FormData();
  form.append('file', new Blob([body], { type }), name);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await fetch(`${server.baseUrl}/api/student-master/import`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty */
  }
  return { status: res.status, json };
}

const uniq = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`.toUpperCase();

test('processRecords: "Enrollment_No" and "Enrollment No." headers are recognised and a serial ID column does not win', async () => {
  const a = `DEMOA${uniq()}`;
  const b = `DEMOB${uniq()}`;
  const s1 = await M.Csv.processRecords([{ ID: '1', Enrollment_No: a, 'Student Name': 'Demo Alias One' }], 'alias.csv');
  assert.equal(s1.inserted, 1, JSON.stringify(s1));
  assert.ok(await M.StudentMaster.exists({ enrollmentNumber: a }), 'the enrollment column, not the ID column');
  assert.ok(!(await M.StudentMaster.exists({ enrollmentNumber: '1' })));
  const s2 = await M.Csv.processRecords([{ 'Enrollment No.': b, Name: 'Demo Alias Two', College: 'DEMO-INST' }], 'alias.csv');
  assert.equal(s2.inserted, 1, JSON.stringify(s2));
  const rec = await M.StudentMaster.findOne({ enrollmentNumber: b }).lean();
  assert.equal(rec.instituteCode, 'DEMO-INST');
  assert.equal(rec.universityName, 'LJ University', 'institute/college never becomes the university name');
});

test('a System Admin CSV import is accepted: institute stored, unknown institutes reported, audited with counts only', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const e1 = `DEMOC${uniq()}`;
  const e2 = `DEMOD${uniq()}`;
  const csv = `Enrollment No.,Student Name,Institute\n${e1},Demo Csv Student,DEMO-INST\n${e2},Demo Csv Other,DEMO-UNKNOWN\n`;
  const r = await upload(token, csv, 'roster.csv', 'text/csv');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.summary.inserted, 2);
  assert.equal(r.json.data.summary.withInstitute, 1);
  assert.deepEqual(r.json.data.summary.unknownInstitutes, { 'DEMO-UNKNOWN': 1 });
  assert.equal((await M.StudentMaster.findOne({ enrollmentNumber: e1 }).lean()).instituteCode, 'DEMO-INST');
  assert.equal((await M.StudentMaster.findOne({ enrollmentNumber: e2 }).lean()).instituteCode, undefined);

  const audit = await M.AuditLog.findOne({ action: 'ROSTER_IMPORTED' }).sort({ createdAt: -1 }).lean();
  assert.ok(audit, 'import audited');
  assert.equal(audit.targetType, 'SYSTEM');
  assert.equal(audit.metadata.inserted, 2);
  const text = JSON.stringify(audit);
  for (const secret of [e1, e2, 'Demo Csv Student', 'Demo Csv Other']) assert.ok(!text.includes(secret), `audit must not hold ${secret}`);
});

test('a default institute applies to rows without one; an unknown default is refused', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const e1 = `DEMOE${uniq()}`;
  const ok = await upload(token, `Enrollment No.,Student Name\n${e1},Demo Default Inst\n`, 'r.csv', 'text/csv', { instituteCode: 'demo-inst' });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal((await M.StudentMaster.findOne({ enrollmentNumber: e1 }).lean()).instituteCode, 'DEMO-INST');
  const bad = await upload(token, `Enrollment No.,Student Name\nDEMOX${uniq()},Demo Bad\n`, 'r.csv', 'text/csv', { instituteCode: 'NOPE' });
  assert.equal(bad.status, 400, JSON.stringify(bad.json));
  assert.equal(bad.json.code, 'UNKNOWN_INSTITUTE');
});

test("the upload's default institute never replaces a record's existing institute", async () => {
  const { token } = await adminToken(server, 'system_admin');
  const e1 = `DEMOK${uniq()}`;
  await M.StudentMaster.create({ enrollmentNumber: e1, studentName: 'Demo Kept Inst', universityName: 'LJ University', instituteCode: 'OTHER-INST' });
  const r = await upload(token, `Enrollment No.,Student Name\n${e1},Demo Kept Inst\n`, 'r.csv', 'text/csv', { instituteCode: 'DEMO-INST' });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((await M.StudentMaster.findOne({ enrollmentNumber: e1 }).lean()).instituteCode, 'OTHER-INST');
});

test('non-text or wrong-type roster files are refused with 400 ROSTER_FILE_REJECTED (not a 500)', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const nul = await upload(token, Buffer.from([0x45, 0x6e, 0x00, 0x01, 0x02]), 'roster.csv', 'text/csv');
  assert.equal(nul.status, 400, JSON.stringify(nul.json));
  assert.equal(nul.json.code, 'ROSTER_FILE_REJECTED');
  const exe = await upload(token, 'MZ', 'roster.exe', 'application/octet-stream');
  assert.equal(exe.status, 400, JSON.stringify(exe.json));
  assert.equal(exe.json.code, 'ROSTER_FILE_REJECTED');
  const fakePdf = await upload(token, 'not a pdf', 'roster.pdf', 'application/pdf');
  assert.equal(fakePdf.status, 400, JSON.stringify(fakePdf.json));
  assert.equal(fakePdf.json.code, 'ROSTER_FILE_REJECTED');
});

test('a Verification Reviewer cannot import the roster (403)', async () => {
  const { token } = await adminToken(server, 'verification_reviewer');
  const r = await upload(token, `Enrollment No.,Student Name\nDEMOR${uniq()},Demo Reviewer Try\n`, 'r.csv', 'text/csv');
  assert.equal(r.status, 403, JSON.stringify(r.json));
});

test('no roster file is left in the temp folder afterwards', async () => {
  const dir = path.join(process.env.UPLOAD_ROOT!, 'private_uploads', 'tmp');
  const left = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith('roster_')) : [];
  assert.deepEqual(left, []);
});

test('re-import confirms a roster-linked account, but never overrides a reviewer decision', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const e1 = `DEMOF${uniq()}`;
  const e2 = `DEMOG${uniq()}`;
  const r1 = await M.StudentMaster.create({ enrollmentNumber: e1, studentName: 'Demo Linked One', universityName: 'LJ University' });
  const r2 = await M.StudentMaster.create({ enrollmentNumber: e2, studentName: 'Demo Linked Two', universityName: 'LJ University' });
  const linked = await makeActiveDriver(server, { extra: { studentVerification: { status: 'roster_verified', rosterRecordId: r1._id, at: new Date() } } });
  const decided = await makeActiveDriver(server, {
    extra: { studentVerification: { status: 'admin_verified', rosterRecordId: r2._id, at: new Date() } },
    affiliation: { status: 'unassigned', campusIds: [], source: 'admin', reason: 'Withdrawn by a reviewer earlier', at: new Date() },
  });
  const r = await upload(token, `Enrollment No.,Student Name,Institute\n${e1},Demo Linked One,DEMO-INST\n${e2},Demo Linked Two,DEMO-INST\n`, 'r.csv', 'text/csv');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.summary.affiliationsUpdated, 1);
  const a1 = (await M.User.findById(linked.user._id).lean()).affiliation;
  assert.equal(a1.status, 'verified');
  assert.equal(a1.source, 'roster');
  assert.equal(String(a1.rosterRecordId), String(r1._id));
  const a2 = (await M.User.findById(decided.user._id).lean()).affiliation;
  assert.equal(a2.status, 'unassigned', 'the reviewer decision stands');
  assert.equal(a2.source, 'admin');
});
