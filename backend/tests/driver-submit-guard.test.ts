import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';

/**
 * M2 (failing-first for N3, N5): an admin's revocation or rejection cannot be undone by the driver
 * re-submitting, and automatic verification needs evidence actually read from the documents —
 * placeholder licence/RC numbers, a missing expiry date or unread names earn nothing.
 */
let server: TestServer;
const M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.DriverProfile = (await import('../src/models/driverProfile.model.js')).DriverProfile;
  M.Vehicle = (await import('../src/models/vehicle.model.js')).Vehicle;
  M.DV = (await import('../src/services/driverVerification.service.js')).DriverVerificationService;
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function driverProfile() {
  const user = await M.User.findOne({ email: TEST_ACCOUNTS.driver.email });
  return { user, profile: await M.DriverProfile.findOne({ userId: user._id }) };
}

test('a revoked driver cannot re-verify themselves by submitting again', async () => {
  const { profile } = await driverProfile();
  await M.DriverProfile.updateOne({ _id: profile._id }, { $set: { revokedAt: new Date(), verificationStatus: 'REJECTED' } });
  try {
    const { token } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password);
    const r = await server.api('/driver/verification/submit', { method: 'POST', token, body: {} });
    assert.equal(r.status, 403, JSON.stringify(r.json));
    assert.notEqual((await M.DriverProfile.findById(profile._id)).verificationStatus, 'VERIFIED');
  } finally {
    await M.DriverProfile.updateOne({ _id: profile._id }, { $set: { verificationStatus: 'VERIFIED' }, $unset: { revokedAt: 1 } });
  }
});

test('a driver a reviewer rejected cannot re-verify themselves; a correction request reopens it', async () => {
  const { profile } = await driverProfile();
  const admin = await M.User.findOne({ email: TEST_ACCOUNTS.admin.email });
  await M.DV.reviewDriverVerification(profile._id.toString(), admin._id.toString(), 'reject', 'Synthetic test: licence photo unreadable');
  try {
    await assert.rejects(() => M.DV.evaluateDriverVerification(profile.userId.toString()), (e: any) => e?.statusCode === 403);
    await M.DV.reviewDriverVerification(profile._id.toString(), admin._id.toString(), 'request_correction', 'Synthetic test: please re-upload');
    const reopened = await M.DriverProfile.findById(profile._id);
    assert.equal(reopened.adminRejectedAt, undefined, 'a correction request reopens the application');
  } finally {
    await M.DV.reviewDriverVerification(profile._id.toString(), admin._id.toString(), 'approve', 'Synthetic test cleanup');
  }
});

test('placeholder licence/RC numbers, a missing expiry and unread names earn no points and never auto-verify', async () => {
  const email = 'placeholder.driver@greenride.test';
  await M.User.deleteOne({ email });
  const user = await M.User.create({
    fullName: 'Synthetic Placeholder Driver',
    email,
    password: 'Placeholder-Pass-1',
    role: 'Driver',
    isVerified: true,
    accountStatus: 'active',
  });
  const profile = await M.DriverProfile.create({
    userId: user._id,
    drivingLicenseNumber: `PENDING_${Date.now()}`,
    licenseExpiry: new Date(Date.now() + 365 * 86400000),
    verificationStatus: 'PENDING_DOCUMENTS',
  });
  await M.Vehicle.create({
    driverProfileId: profile._id,
    userId: user._id,
    vehicleType: 'two_wheeler',
    company: 'Synthetic',
    model: 'Test',
    registrationNumber: `UNREAD-${Date.now()}`,
    seatCapacity: 1,
    fuelType: 'petrol',
  });

  const result = await M.DV.evaluateDriverVerification(user._id.toString());
  const saved = await M.DriverProfile.findById(profile._id);
  assert.equal(saved.verificationChecks.licensePresent, false, 'a placeholder is not a licence number');
  assert.equal(saved.verificationChecks.rcPresent, false, 'an unread RC is not a registration number');
  assert.equal(saved.verificationChecks.licenseNotExpired, false, 'no expiry date read means no expiry points');
  assert.equal(saved.verificationChecks.identityConsistent, false, 'unread names cannot prove identity');
  assert.ok(saved.verificationScore <= 30, `only the student check can score here (got ${saved.verificationScore})`);
  assert.notEqual(saved.verificationStatus, 'VERIFIED');
  assert.ok(result);
});
