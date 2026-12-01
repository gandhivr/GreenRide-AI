import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { makeDriver } from './admin-fixtures.js';

let server: TestServer;
let adminTok: string;
let adminUser: any;
let AuditLog: any, DriverProfile: any, Vehicle: any, User: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: adminTok } = await server.login(TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password));
  ({ AuditLog } = await import('../src/models/auditLog.model.js'));
  ({ DriverProfile } = await import('../src/models/driverProfile.model.js'));
  ({ Vehicle } = await import('../src/models/vehicle.model.js'));
  ({ User } = await import('../src/models/user.model.js'));
  adminUser = await User.findOne({ email: TEST_ACCOUNTS.admin.email });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const review = (body: any) => server.api('/driver/verification/admin/review', { method: 'POST', token: adminTok, body });

test('reject without a reason is 400 and changes nothing', async () => {
  const { profile } = await makeDriver();
  const r = await review({ driverProfileId: profile._id.toString(), action: 'reject' });
  assert.equal(r.status, 400);
  const r2 = await review({ driverProfileId: profile._id.toString(), action: 'request_correction', reason: 'abc' });
  assert.equal(r2.status, 400);
  const fresh = await DriverProfile.findById(profile._id);
  assert.equal(fresh.verificationStatus, 'MANUAL_REVIEW');
});

test('unknown action is 400', async () => {
  const { profile } = await makeDriver();
  const r = await review({ driverProfileId: profile._id.toString(), action: 'delete', reason: 'long enough reason' });
  assert.equal(r.status, 400);
  assert.ok(await DriverProfile.findById(profile._id));
});

test('approve writes a DRIVER_REVIEW_APPROVE audit row', async () => {
  const { profile, user } = await makeDriver();
  const r = await review({ driverProfileId: profile._id.toString(), action: 'approve' });
  assert.equal(r.status, 200);
  const rows = await AuditLog.find({ action: 'DRIVER_REVIEW_APPROVE', targetId: user._id.toString() });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].targetType, 'DRIVER');
  assert.equal(rows[0].adminId.toString(), adminUser._id.toString());
});

test('reject writes an audit row carrying the reason', async () => {
  const { profile, user } = await makeDriver();
  const r = await review({ driverProfileId: profile._id.toString(), action: 'reject', reason: 'Licence photo unreadable' });
  assert.equal(r.status, 200);
  const rows = await AuditLog.find({ action: 'DRIVER_REVIEW_REJECT', targetId: user._id.toString() });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reason, 'Licence photo unreadable');
});

test('approving a rejected profile reinstates it without touching the vehicle', async () => {
  const { profile, vehicle } = await makeDriver({ status: 'REJECTED', revoked: true });
  const r = await review({ driverProfileId: profile._id.toString(), action: 'approve' });
  assert.equal(r.status, 200);
  const fresh = await DriverProfile.findById(profile._id);
  assert.equal(fresh.verificationStatus, 'VERIFIED');
  assert.equal(fresh.revokedAt, undefined);
  const v = await Vehicle.findById(vehicle._id);
  assert.equal(v.verificationStatus, 'pending');
});

test('reject -> approve (no revocation) approves the vehicle like before', async () => {
  const { profile, vehicle } = await makeDriver({ status: 'MANUAL_REVIEW' });
  assert.equal((await review({ driverProfileId: profile._id.toString(), action: 'reject', reason: 'Licence photo unreadable' })).status, 200);
  assert.equal((await Vehicle.findById(vehicle._id)).verificationStatus, 'rejected');
  assert.equal((await review({ driverProfileId: profile._id.toString(), action: 'approve' })).status, 200);
  const v = await Vehicle.findById(vehicle._id);
  assert.equal(v.verificationStatus, 'approved');
  assert.equal(v.rcVerificationStatus, 'approved');
});

// Previously this asserted that a revoked driver could re-verify themselves automatically (N3).
// A revocation is an admin decision: only an admin approval lifts it.
test('automatic verification never lifts an admin revocation', async () => {
  const { DriverVerificationService } = await import('../src/services/driverVerification.service.js');
  const { StudentMaster } = await import('../src/models/studentMaster.model.js');
  const d = await makeDriver({ status: 'MANUAL_REVIEW', revoked: true, studentId: 'LJ2024AUTO01' });
  await DriverProfile.updateOne({ _id: d.profile._id }, { $set: { revokedBy: adminUser._id } });
  await StudentMaster.create({ enrollmentNumber: 'LJ2024AUTO01', studentName: d.user.fullName, universityName: 'LJ University' });
  await assert.rejects(
    () => DriverVerificationService.evaluateDriverVerification(d.user._id.toString()),
    (e: any) => e?.statusCode === 403,
  );
  const fresh = await DriverProfile.findById(d.profile._id);
  assert.ok(fresh.revokedAt, 'revocation stays in place');
  assert.ok(fresh.revokedBy);
  assert.notEqual(fresh.verificationStatus, 'VERIFIED');
});

test('revoking a driver who is not currently VERIFIED is 409', async () => {
  const { user, profile } = await makeDriver({ status: 'MANUAL_REVIEW' });
  const r = await server.api(`/admin/drivers/${user._id}/revoke`, { method: 'POST', token: adminTok, body: { reason: 'Not a verified driver' } });
  assert.equal(r.status, 409);
  assert.equal((await DriverProfile.findById(profile._id)).revokedAt, undefined);
  assert.equal((await DriverProfile.findById(profile._id)).verificationStatus, 'MANUAL_REVIEW');
});

test('directory: a VERIFIED driver with a stale revokedAt is verified, not revoked', async () => {
  const { user } = await makeDriver({ status: 'VERIFIED', revoked: true, name: 'Stale Revoked Zed' });
  const q = encodeURIComponent('Stale Revoked Zed');
  const list = (s: string) => server.api(`/admin/drivers?status=${s}&q=${q}`, { token: adminTok });
  assert.equal((await list('revoked')).json.data.total, 0);
  const v = await list('verified');
  assert.equal(v.json.data.total, 1);
  assert.equal(v.json.data.drivers[0].user._id, user._id.toString());
});
