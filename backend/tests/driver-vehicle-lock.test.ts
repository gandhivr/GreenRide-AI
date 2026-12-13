import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';

/**
 * M7 (failing-first for N51): once a vehicle is approved, a new RC upload or /rc/confirm cannot silently
 * change its registration number or seat capacity. The driver must have it re-opened for review first.
 */
let server: TestServer;
const M: Record<string, any> = {};
const EMAIL = 'vehicle.lock.driver@greenride.test';
const PASSWORD = 'VehicleLock-Pass-1';

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.DriverProfile = (await import('../src/models/driverProfile.model.js')).DriverProfile;
  M.Vehicle = (await import('../src/models/vehicle.model.js')).Vehicle;
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function seedApprovedDriver() {
  await M.User.deleteOne({ email: EMAIL });
  const user = await M.User.create({
    fullName: 'Synthetic Lock Driver',
    email: EMAIL,
    password: PASSWORD,
    role: 'Driver',
    isVerified: true,
    accountStatus: 'active',
  });
  const profile = await M.DriverProfile.create({
    userId: user._id,
    drivingLicenseNumber: `DL-LOCK-${Date.now()}`,
    licenseExpiry: new Date(Date.now() + 365 * 86400000),
    verificationStatus: 'VERIFIED',
  });
  const vehicle = await M.Vehicle.create({
    driverProfileId: profile._id,
    userId: user._id,
    vehicleType: 'four_wheeler',
    company: 'Honda',
    model: 'City',
    registrationNumber: `GJ01LOCK${Date.now() % 10000}`,
    seatCapacity: 4,
    fuelType: 'petrol',
    verificationStatus: 'approved',
    rcVerificationStatus: 'approved',
  });
  return { user, profile, vehicle };
}

test('rc/confirm on an approved vehicle returns 409 VEHICLE_APPROVED_LOCKED and leaves seats/plate unchanged', async () => {
  const { vehicle } = await seedApprovedDriver();
  const { token } = await server.login(EMAIL, PASSWORD);

  const r = await server.api('/driver/verification/rc/confirm', {
    method: 'POST',
    token,
    body: { seatCapacity: 8, registrationNumber: 'GJ01ZZ0000' },
  });

  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json?.code, 'VEHICLE_APPROVED_LOCKED', JSON.stringify(r.json));

  const saved = await M.Vehicle.findById(vehicle._id);
  assert.equal(saved.seatCapacity, 4, 'seat capacity must be unchanged on a locked vehicle');
  assert.equal(saved.registrationNumber, vehicle.registrationNumber, 'registration must be unchanged on a locked vehicle');
});
