/**
 * M5 / A4: one reviewer exceptions queue (ID review, driver review, campus access, re-upload), for
 * System Admins and Verification Reviewers only, with no documents or OCR data in it.
 */
import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, type TestServer } from './helpers.js';
import { adminToken, makeDriver } from './admin-fixtures.js';
import { makeActiveDriver } from './affiliation-fixtures.js';

let server: TestServer;
const M: Record<string, any> = {};
const fixtures: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  const u = Date.now().toString(36);
  // One of each kind, each carrying document fields the queue must never return.
  fixtures.idReview = await M.User.create({
    fullName: 'Queue Id Review',
    email: `q.id.${u}@greenride.test`,
    password: 'QueueFixture123!',
    isVerified: true,
    idCardFront: 'doc:secret-id-front',
    ocrData: { rawTextFront: 'SECRET OCR TEXT' },
    studentVerification: { status: 'pending', at: new Date() },
  });
  fixtures.driver = await makeDriver({ status: 'MANUAL_REVIEW', docs: { licensePhotoFront: 'doc:secret-licence', studentIdCardFront: 'doc:secret-student-card' } });
  fixtures.reupload = await makeDriver({ status: 'DETAILS_CONFIRMATION' });
  await fixtures.reupload.profile.updateOne({ rejectionReason: 'Licence photo is blurred, upload again' });
  fixtures.studentRejected = await M.User.create({
    fullName: 'Queue Rejected Student',
    email: `q.rej.${u}@greenride.test`,
    password: 'QueueFixture123!',
    isVerified: true,
    studentVerification: { status: 'rejected', reason: 'Card unreadable', at: new Date() },
  });
  fixtures.pending = await makeActiveDriver(server);
  const save = await server.api('/rides', {
    method: 'POST',
    token: fixtures.pending.token,
    body: {
      vehicleId: String(fixtures.pending.vehicle._id),
      source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] }, gateId: 'lj-main-gate' },
      destination: { address: 'Iscon Cross Roads', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
      departureTime: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
      availableSeats: 2,
      pricePerSeat: 0,
    },
  });
  assert.equal(save.status, 409, JSON.stringify(save.json));
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test('only System Admins and Verification Reviewers can read the queue', async () => {
  for (const role of ['system_admin', 'verification_reviewer']) {
    const { token } = await adminToken(server, role);
    const r = await server.api('/admin/exceptions', { token });
    assert.equal(r.status, 200, `${role}: ${JSON.stringify(r.json)}`);
  }
  for (const role of ['safety_operator', 'support_operator']) {
    const { token } = await adminToken(server, role);
    const r = await server.api('/admin/exceptions', { token });
    assert.equal(r.status, 403, `${role}: ${JSON.stringify(r.json)}`);
  }
  const student = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  assert.equal((await server.api('/admin/exceptions', { token: student.token })).status, 403);
});

test('the queue counts and lists all four kinds, with what a reviewer needs and no documents', async () => {
  const { token } = await adminToken(server, 'verification_reviewer');
  const r = await server.api('/admin/exceptions?kind=all&limit=100', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const { counts, items } = r.json.data;
  for (const k of ['id_review', 'driver_review', 'affiliation_pending', 'reupload_required']) assert.ok(counts[k] >= 1, `${k}: ${JSON.stringify(counts)}`);
  const find = (kind: string, userId: unknown) => items.find((i: any) => i.kind === kind && i.userId === String(userId));
  assert.ok(find('id_review', fixtures.idReview._id));
  assert.ok(find('driver_review', fixtures.driver.user._id));
  assert.ok(find('reupload_required', fixtures.reupload.user._id));
  assert.ok(find('reupload_required', fixtures.studentRejected._id));
  const aff = find('affiliation_pending', fixtures.pending.user._id);
  assert.ok(aff);
  assert.equal(aff.detail.requested.gateName, 'LJ Campus Main Gate');
  assert.equal(aff.detail.requested.via, 'ride');
  assert.equal(aff.detail.status, 'pending');

  const text = JSON.stringify(r.json);
  for (const leak of ['idCardFront', 'ocrData', 'licensePhotoFront', 'studentIdCardFront', 'doc:secret', 'SECRET OCR TEXT', 'password']) {
    assert.ok(!text.includes(leak), `queue must not contain ${leak}`);
  }

  const only = await server.api('/admin/exceptions?kind=affiliation_pending', { token });
  assert.equal(only.status, 200);
  assert.ok(only.json.data.items.every((i: any) => i.kind === 'affiliation_pending'));
  assert.equal((await server.api('/admin/exceptions?kind=nope', { token })).status, 400);
});

test('rejecting a pending campus request: unassigned, audited with the reason, out of the queue', async () => {
  const reviewer = await adminToken(server, 'verification_reviewer');
  const reason = 'Not on the campus list for this term';
  const r = await server.api(`/admin/users/${fixtures.pending.user._id}/affiliation`, { method: 'DELETE', token: reviewer.token, body: { reason } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const a = (await M.User.findById(fixtures.pending.user._id).lean()).affiliation;
  assert.equal(a.status, 'unassigned');
  assert.equal(a.requested, undefined);
  const audit = await M.AuditLog.findOne({ action: 'AFFILIATION_REQUEST_REJECTED', targetId: String(fixtures.pending.user._id) }).lean();
  assert.ok(audit);
  assert.equal(audit.reason, reason);
  const q = await server.api('/admin/exceptions?kind=affiliation_pending', { token: reviewer.token });
  assert.ok(!q.json.data.items.some((i: any) => i.userId === String(fixtures.pending.user._id)));
});

test("rejecting only a confirmed driver's request for another campus keeps what they are confirmed for", async () => {
  const reviewer = await adminToken(server, 'verification_reviewer');
  const verified = await makeActiveDriver(server, {
    affiliation: { status: 'verified', campusIds: ['lj-main'], source: 'admin', reason: 'test fixture confirmed', at: new Date() },
  });
  const requested = { campusId: 'other-campus', gateId: 'other-gate', via: 'template', at: new Date() };
  await M.User.updateOne({ _id: verified.user._id }, { $set: { 'affiliation.requested': requested } });
  const listed = await server.api('/admin/exceptions?kind=affiliation_pending&limit=100', { token: reviewer.token });
  const row = listed.json.data.items.find((i: any) => i.userId === String(verified.user._id));
  assert.equal(row?.detail.status, 'verified', 'a confirmed driver with a request is in the queue');

  const reason = 'Timetable shows no classes at that campus';
  const r = await server.api(`/admin/users/${verified.user._id}/affiliation`, {
    method: 'DELETE',
    token: reviewer.token,
    body: { reason, scope: 'request' },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const a = (await M.User.findById(verified.user._id).lean()).affiliation;
  assert.equal(a.status, 'verified');
  assert.deepEqual(a.campusIds, ['lj-main']);
  assert.equal(a.requested, undefined);
  const audit = await M.AuditLog.findOne({ action: 'AFFILIATION_REQUEST_REJECTED', targetId: String(verified.user._id) }).lean();
  assert.equal(audit?.reason, reason);
  assert.equal(audit?.metadata?.scope, 'request');

  const again = await server.api(`/admin/users/${verified.user._id}/affiliation`, {
    method: 'DELETE',
    token: reviewer.token,
    body: { reason, scope: 'request' },
  });
  assert.equal(again.status, 400);
  assert.equal(again.json.code, 'NO_PENDING_REQUEST');
  const badScope = await server.api(`/admin/users/${verified.user._id}/affiliation`, {
    method: 'DELETE',
    token: reviewer.token,
    body: { reason, scope: 'everything' },
  });
  assert.equal(badScope.status, 400);
  assert.equal((await M.User.findById(verified.user._id).lean()).affiliation.status, 'verified');
});

test('campus access cannot be assigned to an admin account', async () => {
  const reviewer = await adminToken(server, 'verification_reviewer');
  const other = await adminToken(server, 'support_operator');
  const r = await server.api(`/admin/users/${other.user._id}/affiliation`, {
    method: 'PUT',
    token: reviewer.token,
    body: { campusIds: ['lj-main'], reason: 'Trying to assign an admin account' },
  });
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_TARGET_INVALID');
});

test('the user directory shows campus access to admins', async () => {
  const { token } = await adminToken(server, 'system_admin');
  const r = await server.api(`/admin/users/${fixtures.pending.user._id}`, { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const user = r.json.data.user ?? r.json.data;
  assert.equal(user.affiliation?.status, 'unassigned');
});
