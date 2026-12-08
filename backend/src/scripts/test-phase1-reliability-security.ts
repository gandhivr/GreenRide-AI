import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import os from 'os';
import http from 'http';
import app from '../app.js';
import { User, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { RideRequest } from '../models/rideRequest.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { GreenPoints, GreenPointReason } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { RideBookingService } from '../services/rideBooking.service.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { AuthService } from '../services/auth.service.js';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt.util.js';
import { validateMagicBytes } from '../middleware/upload.middleware.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();
// Uploads live under UPLOAD_ROOT (with-test-replica.mjs gives each run its own temp folder); the
// server reads documents there, and this script must never write into backend/private_uploads.
if (!process.env.UPLOAD_ROOT) process.env.UPLOAD_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-phase1-uploads-'));

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
    process.exitCode = 1;
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('Phase 1 Core Reliability & Security Verification');
  console.log('====================================================\n');

  // Start HTTP server on dynamic port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/greenride_phase1_test';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
    }

    // Clean test collections
    await Promise.all([
      User.deleteMany({ email: /@phase1test\.com$/ }),
      DriverProfile.deleteMany({}),
      Vehicle.deleteMany({}),
      Ride.deleteMany({}),
      RideRequest.deleteMany({}),
      Booking.deleteMany({}),
      GreenPoints.deleteMany({}),
      CarbonSaving.deleteMany({}),
    ]);

    // Ensure unique indexes are initialized
    await Promise.all([
      User.init(),
      DriverProfile.init(),
      Vehicle.init(),
      Ride.init(),
      RideRequest.init(),
      Booking.init(),
      GreenPoints.init(),
      CarbonSaving.init(),
    ]);

    // ----------------------------------------------------
    // TEST 1: Health & Readiness Endpoint Verification
    // ----------------------------------------------------
    console.log('Test Group 1: Health & Readiness Reporting');
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthJson: any = await healthRes.json();
    assert(healthRes.status === 200 && healthJson.data?.status === 'ok', '/health endpoint returns 200 OK with status ok');

    const readinessRes = await fetch(`${baseUrl}/readiness`);
    const readinessJson: any = await readinessRes.json();
    assert(
      readinessRes.status === 200 && readinessJson.data?.database === 'connected' && readinessJson.data?.transactions === 'supported',
      '/readiness endpoint confirms database connection & transaction capability'
    );

    // ----------------------------------------------------
    // TEST 2: Multi-Document Transaction Fail-Closed Behavior
    // ----------------------------------------------------
    console.log('\nTest Group 2: Multi-Document Fail-Closed Behavior');
    const originalConnTransaction = mongoose.connection.transaction;
    // Mock transaction to simulate non-replica set environment error (Code 20)
    (mongoose.connection as any).transaction = async () => {
      const err: any = new Error('Transaction numbers are only allowed on a replica set member or mongos');
      err.code = 20;
      throw err;
    };

    try {
      let failClosed = false;
      try {
        await RideBookingService.submit('507f1f77bcf86cd799439011', '507f1f77bcf86cd799439022', { seatsRequested: 1 });
      } catch (err: any) {
        if (err.statusCode === 503) {
          failClosed = true;
        }
      }
      assert(failClosed, 'RideBookingService fails closed with 503 Service Unavailable when transactions are unavailable');
    } finally {
      // Restore original transaction implementation
      (mongoose.connection as any).transaction = originalConnTransaction;
    }

    // ----------------------------------------------------
    // TEST 3: Create Synthetic Test Users & Driver
    // ----------------------------------------------------
    console.log('\nTest Group 3: Setup Synthetic Entities');

    const studentUserA = await User.create({
      fullName: 'Alice Student',
      email: 'alice@phase1test.com',
      password: 'Password123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const studentUserB = await User.create({
      fullName: 'Bob Student',
      email: 'bob@phase1test.com',
      password: 'Password123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const driverUser = await User.create({
      fullName: 'Charlie Driver',
      email: 'charlie@phase1test.com',
      password: 'Password123!',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      vehicleUploaded: true,
    });

    const adminUser = await User.create({
      fullName: 'Admin User',
      email: 'admin@phase1test.com',
      password: 'Password123!',
      role: UserRole.ADMIN,
      adminRole: AdminRole.SYSTEM_ADMIN,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: 'GJ01202599999',
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
      studentVerificationStatus: 'STUDENT_VERIFIED',
      licenseVerificationStatus: 'VALID',
      vehicleVerified: true,
    });

    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: driverUser._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata',
      model: 'Nexon EV',
      registrationNumber: 'GJ01AB1234',
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
    });

    const tokenUserA = generateAccessToken({ userId: studentUserA._id.toString(), role: studentUserA.role });
    const tokenUserB = generateAccessToken({ userId: studentUserB._id.toString(), role: studentUserB.role });
    const tokenDriver = generateAccessToken({ userId: driverUser._id.toString(), role: driverUser.role });
    const tokenAdmin = generateAccessToken({ userId: adminUser._id.toString(), role: adminUser.role });

    assert(Boolean(tokenUserA && tokenUserB && tokenDriver && tokenAdmin), 'Auth JWT tokens generated for test roles');

    // ----------------------------------------------------
    // TEST 4: Concurrency & Overbooking Safety Test
    // ----------------------------------------------------
    console.log('\nTest Group 4: Final Seat Concurrency Safety');

    // Create ride with EXACTLY 1 seat available
    const ride = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Campus A', location: { type: 'Point', coordinates: [72.5, 23.0] } },
      destination: { address: 'Campus B', location: { type: 'Point', coordinates: [72.6, 23.1] } },
      departureTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
      availableSeats: 1,
      bookedSeats: 0,
      pricePerSeat: 0, // rides are free (the model rejects any price)
      rideStatus: RideStatus.SCHEDULED,
      rideVisibility: 'public',
    });

    // Submit requests for User A and User B
    const reqA = await RideBookingService.submit(ride._id.toString(), studentUserA._id.toString(), { seatsRequested: 1 });
    const reqB = await RideBookingService.submit(ride._id.toString(), studentUserB._id.toString(), { seatsRequested: 1 });

    assert(Boolean(reqA && reqB), 'Both passengers successfully submitted pending requests');

    // Concurrently attempt to ACCEPT both requests for the single available seat
    const [resA, resB] = await Promise.allSettled([
      RideBookingService.decide((reqA as any)._id.toString(), driverUser._id.toString(), 'accept'),
      RideBookingService.decide((reqB as any)._id.toString(), driverUser._id.toString(), 'accept'),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === 'fulfilled');
    const rejected = [resA, resB].filter((r) => r.status === 'rejected');

    assert(fulfilled.length === 1, 'Exactly one concurrent driver accept operation succeeded');
    assert(rejected.length === 1, 'The second concurrent driver accept operation was rejected deterministically');

    const updatedRide = await Ride.findById(ride._id);
    assert(updatedRide?.bookedSeats === 1, 'Booked seats count is exactly 1 (no overbooking occurred)');

    // ----------------------------------------------------
    // TEST 5: Idempotent Completion & Duplicate Rewards Test
    // ----------------------------------------------------
    console.log('\nTest Group 5: Ride Completion & Reward Idempotency');

    updatedRide!.rideStatus = RideStatus.ONGOING;
    await updatedRide!.save();

    // Mark booking as ONGOING / boarded
    const confirmedBooking = await Booking.findOne({ rideId: ride._id, bookingStatus: BookingStatus.CONFIRMED });
    if (confirmedBooking) {
      confirmedBooking.bookingStatus = BookingStatus.ONGOING;
      confirmedBooking.otpVerified = true;
      await confirmedBooking.save();
    }

    const completion1 = await RideExecutionService.completeRide(driverUser._id.toString(), ride._id.toString());
    assert(completion1.ride.rideStatus === RideStatus.COMPLETED, 'Ride successfully completed on first invocation');

    const passengerPointsCount = await GreenPoints.countDocuments({ rideId: ride._id, reason: GreenPointReason.RIDE_COMPLETED });
    assert(passengerPointsCount === 2, 'Green Points created for driver and passenger (1 record per user per ride)');

    const carbonRecordsCount = await CarbonSaving.countDocuments({ rideId: ride._id });
    assert(carbonRecordsCount === 1, 'Carbon Savings record created for passenger (1 record per ride)');

    // Second completion attempt should fail cleanly with 400 status (cannot complete already completed ride)
    let secondCompletionFailed = false;
    try {
      await RideExecutionService.completeRide(driverUser._id.toString(), ride._id.toString());
    } catch (err: any) {
      if (err.statusCode === 400) {
        secondCompletionFailed = true;
      }
    }
    assert(secondCompletionFailed, 'Second completion attempt on already completed ride fails with 400 Bad Request');

    const pointsCountAfter = await GreenPoints.countDocuments({ rideId: ride._id, reason: GreenPointReason.RIDE_COMPLETED });
    assert(pointsCountAfter === 2, 'No duplicate Green Points created on second completion attempt');

    // ----------------------------------------------------
    // TEST 6: Document Protection & Authorization
    // ----------------------------------------------------
    console.log('\nTest Group 6: Private Document Storage & Authorization');

    const privateUploadDir = path.join(process.env.UPLOAD_ROOT!, 'private_uploads');
    if (!fs.existsSync(privateUploadDir)) fs.mkdirSync(privateUploadDir, { recursive: true });

    // Create a real JPEG test file with valid magic bytes (FF D8 FF E0 ...)
    const testFileName = `doc_${Date.now()}_testfile.jpg`;
    const testFilePath = path.join(privateUploadDir, testFileName);
    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    fs.writeFileSync(testFilePath, jpegHeader);

    assert(validateMagicBytes(testFilePath), 'Magic bytes validator correctly verifies JPEG header signature');

    // Associate document with Student User A
    studentUserA.idCardFront = `/api/documents/serve?file=${testFileName}`;
    await studentUserA.save();

    // 6a. Authorized Owner access -> 200 OK
    const ownerAccess = await fetch(`${baseUrl}/api/documents/serve?file=${testFileName}`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert(ownerAccess.status === 200, 'Document owner (User A) is granted access to their private document (200 OK)');

    // 6b. Authorized Admin access -> 200 OK (an admin names whose document it is: `subject`)
    const adminAccess = await fetch(`${baseUrl}/api/documents/serve?file=${testFileName}&subject=${studentUserA._id}`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert(adminAccess.status === 200, 'Admin user is granted access to private document (200 OK)');

    // 6c. Unauthorized Cross-User access -> 404 Not Found (disguised to prevent enumeration)
    const crossUserAccess = await fetch(`${baseUrl}/api/documents/serve?file=${testFileName}`, {
      headers: { Authorization: `Bearer ${tokenUserB}` },
    });
    assert(crossUserAccess.status === 404, 'Cross-user access (User B) is denied with 404 Not Found without leaking existence');

    // 6d. Unauthenticated access -> 401 Unauthorized
    const unauthAccess = await fetch(`${baseUrl}/api/documents/serve?file=${testFileName}`);
    assert(unauthAccess.status === 401, 'Unauthenticated access is denied with 401 Unauthorized');

    // ----------------------------------------------------
    // TEST 7: File Upload Validation & Security
    // ----------------------------------------------------
    console.log('\nTest Group 7: File Upload Security & Validation');

    // 7a. Test Path Traversal
    const traversalAccess = await fetch(`${baseUrl}/api/documents/serve?file=../package.json`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert(traversalAccess.status === 400 || traversalAccess.status === 404, 'Path traversal attempt in file parameter is rejected');

    // Clean temporary test file
    if (fs.existsSync(testFilePath)) fs.unlinkSync(testFilePath);

    // ----------------------------------------------------
    // TEST 8: Suspended User Access Revocation
    // ----------------------------------------------------
    console.log('\nTest Group 8: Suspended User Access Control');

    // Suspend User A
    studentUserA.accountStatus = AccountStatus.SUSPENDED;
    await studentUserA.save();

    // Attempt API access with existing token for suspended user -> 403 Forbidden
    const suspendedAccess = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    assert(suspendedAccess.status === 403, 'Suspended user holding valid token is denied with 403 Forbidden');

    // Attempt Refresh Token for suspended user -> 403 Forbidden
    const userARefreshToken = generateRefreshToken({ userId: studentUserA._id.toString(), role: studentUserA.role });
    studentUserA.refreshToken = userARefreshToken;
    await studentUserA.save();

    let refreshFailed = false;
    try {
      await AuthService.refreshTokens(userARefreshToken);
    } catch (err: any) {
      if (err.statusCode === 403) {
        refreshFailed = true;
      }
    }
    assert(refreshFailed, 'Token refresh for suspended account is rejected with 403 Forbidden');

    // Clean up test data
    await Promise.all([
      User.deleteMany({ email: /@phase1test\.com$/ }),
      DriverProfile.deleteMany({ _id: driverProfile._id }),
      Vehicle.deleteMany({ _id: vehicle._id }),
      Ride.deleteMany({ _id: ride._id }),
      RideRequest.deleteMany({}),
      Booking.deleteMany({}),
      GreenPoints.deleteMany({}),
      CarbonSaving.deleteMany({}),
    ]);

    console.log('\n====================================================');
    console.log(`Results: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================\n');
  } finally {
    server.close();
  }

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Test execution crash:', err);
  process.exit(1);
});
