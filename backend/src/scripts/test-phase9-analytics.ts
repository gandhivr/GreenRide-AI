import http from 'http';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB } from '../config/db.js';
import { User, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, DriverStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus, RideType, RideVisibility } from '../models/ride.model.js';
import { GreenPoints, GreenPointReason } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { logger } from '../config/logger.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runPhase9AnalyticsTest() {
  logger.info('============================================================');
  logger.info('STARTING GREENRIDE PHASE 9 ADMIN ANALYTICS TEST SUITE');
  logger.info('============================================================');

  let passed = 0;
  let failed = 0;
  let server!: http.Server;
  let serverPort = 0;

  try {
    await connectDB();

    server = http.createServer(app);
    await new Promise<void>((r) => {
      server.listen(0, () => {
        const addr = server.address();
        serverPort = typeof addr === 'object' && addr ? addr.port : 5000;
        logger.info(`Test server running on port ${serverPort}`);
        r();
      });
    });

    const timestamp = Date.now();
    const serverUrl = `http://127.0.0.1:${serverPort}`;

    // 1. Create Admin User
    const adminUser = await User.create({
      fullName: 'Analytics Admin',
      email: `analytics_admin_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9777777771',
      role: UserRole.ADMIN,
      adminRole: AdminRole.SYSTEM_ADMIN,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    // 2. Create Student User (Non-Admin)
    const studentUser = await User.create({
      fullName: 'Analytics Student',
      email: `analytics_student_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9777777772',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    // 3. Create Driver User
    const driverUser = await User.create({
      fullName: 'Analytics Driver',
      email: `analytics_driver_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9777777773',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: `DLANALYTICS${timestamp}`,
      licenseExpiry: new Date(Date.now() + 365 * 86400000),
      driverStatus: DriverStatus.ONLINE,
      vehicleVerified: true,
    });

    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: driverUser._id,
      vehicleType: VehicleType.FOUR_WHEELER,
      company: 'Tata',
      model: 'Tigor EV',
      registrationNumber: `GJ01AN${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
    });

    // Seed Completed Ride
    const completedRide = await Ride.create({
      driverProfileId: driverProfile._id,
      driverId: driverUser._id,
      vehicleId: vehicle._id,
      source: { address: 'Iscon Cross Roads', location: { type: 'Point', coordinates: [72.5085, 23.0275] } },
      destination: { address: 'LJ University Gate 1', location: { type: 'Point', coordinates: [72.4862, 22.9961] } },
      departureTime: new Date(Date.now() - 3600000),
      availableSeats: 3,
      pricePerSeat: 40,
      rideStatus: RideStatus.COMPLETED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 10,
    });

    // Seed GreenPoints & Carbon Savings
    await GreenPoints.create({
      userId: studentUser._id,
      earnedPoints: 120,
      spentPoints: 0,
      currentBalance: 120,
      reason: GreenPointReason.RIDE_COMPLETED,
      rideId: completedRide._id,
    });

    await CarbonSaving.create({
      userId: studentUser._id,
      rideId: completedRide._id,
      carbonSaved: 2.85,
      fuelSaved: 0.8,
      treesEquivalent: 0.14,
    });

    const adminToken = generateAccessToken({ userId: adminUser._id.toString(), role: adminUser.role });
    const studentToken = generateAccessToken({ userId: studentUser._id.toString(), role: studentUser.role });

    // TEST 1: Non-Admin Access Rejection (HTTP 403)
    const resForbidden = await fetch(`${serverUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });

    if (resForbidden.status === 403) {
      logger.info('  ✅ PASS [1]: GET /api/admin/analytics correctly rejects non-admin student (HTTP 403)');
      passed++;
    } else {
      logger.error(`  ❌ FAIL [1]: Non-admin request returned HTTP ${resForbidden.status}`);
      failed++;
    }

    // TEST 2: Admin Access & Aggregate Analytics Response Schema
    const resAdmin = await fetch(`${serverUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const jsonAdmin: any = await resAdmin.json();

    if (resAdmin.status === 200 && jsonAdmin.data.metrics) {
      const { metrics } = jsonAdmin.data;
      if (
        typeof metrics.totalStudents === 'number' &&
        typeof metrics.verifiedDrivers === 'number' &&
        typeof metrics.completedRides === 'number' &&
        metrics.completedRides >= 1 &&
        typeof metrics.totalGreenPoints === 'number' &&
        metrics.totalGreenPoints >= 120 &&
        typeof metrics.totalCarbonSavedKg === 'number' &&
        metrics.totalCarbonSavedKg >= 2.85
      ) {
        logger.info('  ✅ PASS [2]: Admin analytics calculates real database aggregate metrics (completedRides >= 1, points >= 120, CO2 >= 2.85)');
        passed++;
      } else {
        logger.error(`  ❌ FAIL [2]: Aggregate metrics calculation incorrect: ${JSON.stringify(metrics)}`);
        failed++;
      }
    } else {
      logger.error(`  ❌ FAIL [2]: Admin analytics query failed (${resAdmin.status})`);
      failed++;
    }

    // TEST 3: Origin / Destination Heatmap Locations Aggregation
    if (jsonAdmin.data.topSources && Array.isArray(jsonAdmin.data.topSources)) {
      logger.info(`  ✅ PASS [3]: Admin analytics returns real GeoJSON origin/destination heatmap points (${jsonAdmin.data.topSources.length} origins)`);
      passed++;
    } else {
      logger.error('  ❌ FAIL [3]: Heatmap points aggregation failed');
      failed++;
    }

    // Clean up
    await Promise.all([
      User.deleteMany({ _id: { $in: [adminUser._id, studentUser._id, driverUser._id] } }),
      DriverProfile.deleteOne({ _id: driverProfile._id }),
      Vehicle.deleteOne({ _id: vehicle._id }),
      Ride.deleteOne({ _id: completedRide._id }),
      GreenPoints.deleteOne({ userId: studentUser._id }),
      CarbonSaving.deleteOne({ userId: studentUser._id }),
    ]);

    server.close();
    await mongoose.disconnect();

    logger.info('============================================================');
    logger.info(`PHASE 9 ADMIN ANALYTICS SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    logger.info('============================================================');

    setTimeout(() => process.exit(failed === 0 ? 0 : 1), 100);
  } catch (err: any) {
    logger.error(`❌ Unexpected error during Phase 9 test: ${err.message}`);
    if (server!) server.close();
    process.exit(1);
  }
}

runPhase9AnalyticsTest();
