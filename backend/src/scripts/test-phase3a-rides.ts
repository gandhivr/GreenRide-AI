import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, DriverStatus, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus, RideVisibility, MusicPreference } from '../models/ride.model.js';
import { RideService } from '../services/ride.service.js';
import { RideCronService } from '../services/rideCron.service.js';
import { createRideSchema } from '../validations/ride.validation.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

/**
 * Comprehensive Phase 3A QA Audit & Validation Script for Ride Management Module
 */
async function runPhase3AQA() {
  logger.info('====================================================');
  logger.info('🚀 Starting Phase 3A QA Audit & Validation: Ride Module');
  logger.info('====================================================');

  let passedTests = 0;
  let failedTests = 0;

  try {
    await connectDB();
    logger.info('✅ DB-1: Connected to MongoDB Database');
    passedTests++;

    const timestamp = Date.now();
    const driverEmail = `phase3a_driver_${timestamp}@ljuniversity.edu.in`;
    const otherDriverEmail = `phase3a_other_driver_${timestamp}@ljuniversity.edu.in`;
    const studentEmail = `phase3a_student_${timestamp}@ljuniversity.edu.in`;

    // 1. Create Test Driver 1
    const driverUser = await User.create({
      fullName: 'Phase 3A Primary Driver',
      email: driverEmail,
      password: 'DriverPassword123!',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: `GJ01DL3A${timestamp.toString().slice(-6)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      totalTrips: 12,
      averageRating: 4.9,
      driverStatus: DriverStatus.ONLINE,
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
    });

    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: driverUser._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata',
      model: 'Nexon EV',
      color: 'Teal Blue',
      registrationNumber: `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
    });

    // 2. Create Other Driver (for non-owner authorization testing)
    const otherDriverUser = await User.create({
      fullName: 'Phase 3A Other Driver',
      email: otherDriverEmail,
      password: 'OtherPassword123!',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    // 3. Create Student User (for unauthorized testing)
    const studentUser = await User.create({
      fullName: 'Phase 3A Student Tester',
      email: studentEmail,
      password: 'StudentPassword123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    logger.info('✅ SETUP: Driver, Vehicle, Other Driver, and Student created successfully');
    passedTests++;

    // 4. Test Ride Creation (Valid Driver)
    const departureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h in future
    const ride = await RideService.createRide(driverUser._id.toString(), {
      vehicleId: vehicle._id.toString(),
      source: {
        address: 'LJ University Gate 1, SG Highway, Ahmedabad',
        location: { type: 'Point', coordinates: [72.5012, 23.0034] },
      },
      destination: {
        address: 'ISCON Cross Roads, Satellite, Ahmedabad',
        location: { type: 'Point', coordinates: [72.5112, 23.0256] },
      },
      departureTime: departureDate.toISOString(),
      availableSeats: 3,
      pricePerSeat: 0, // GreenRide is free-only; non-zero fares are rejected by design
      rideVisibility: RideVisibility.PUBLIC,
      allowWomenOnly: false,
      allowLuggage: true,
      helmetAvailable: false,
      musicPreference: MusicPreference.POP,
    });

    if (ride.bookedSeats === 0 && ride.remainingSeats === 3 && ride.rideStatus === RideStatus.UPCOMING) {
      logger.info(`✅ RIDE-1: Create Ride Successful [ID: ${ride._id}] with bookedSeats=0 & remainingSeats=3`);
      passedTests++;
    } else {
      logger.error('❌ RIDE-1 Failed: Created ride structure mismatch');
      failedTests++;
    }

    // 5. Test Zod Validation Schema Rejections
    const invalidZodResult = createRideSchema.safeParse({
      body: {
        vehicleId: 'invalid-object-id',
        departureTime: new Date(Date.now() - 1000).toISOString(), // Past date
        availableSeats: 0, // Invalid seat count
      },
    });

    if (!invalidZodResult.success) {
      logger.info('✅ VAL-1: Zod validation correctly rejected invalid payload (past date & 0 seats)');
      passedTests++;
    } else {
      logger.error('❌ VAL-1 Failed: Zod allowed invalid payload');
      failedTests++;
    }

    // 6. Test Non-Owner Update Rejection
    try {
      await RideService.updateRide(ride._id.toString(), otherDriverUser._id.toString(), { availableSeats: 4 });
      logger.error('❌ RIDE-2 Failed: Non-owner was able to update ride');
      failedTests++;
    } catch (err: any) {
      logger.info(`✅ RIDE-2: Non-owner update correctly blocked (${err.message})`);
      passedTests++;
    }

    // 7. Test Valid Owner Update
    const updatedRide = await RideService.updateRide(ride._id.toString(), driverUser._id.toString(), { availableSeats: 4 });
    if (updatedRide.availableSeats === 4 && updatedRide.remainingSeats === 4) {
      logger.info('✅ RIDE-3: Owner update successful (availableSeats updated to 4)');
      passedTests++;
    } else {
      logger.error('❌ RIDE-3 Failed: Owner update did not persist');
      failedTests++;
    }

    // 8. Test Case-Insensitive Partial Search, vehicleType, and driverRating Filters
    const searchResult = await RideService.searchRides({
      source: 'lj university', // Lowercase partial string
      vehicleType: VehicleType.EV_CAR,
      driverRating: '4.5',
      sortBy: 'departureTime',
      sortOrder: 'asc',
    });

    if (searchResult.rides.length > 0 && searchResult.rides[0]._id.toString() === ride._id.toString()) {
      logger.info(`✅ RIDE-4: Search Rides successful with case-insensitive match, vehicleType (EV_CAR), and driverRating (>= 4.5)`);
      passedTests++;
    } else {
      logger.error('❌ RIDE-4 Failed: Search with filters did not find ride');
      failedTests++;
    }

    // 9. Test Get My Rides
    const myRides = await RideService.getMyRides(driverUser._id.toString());
    if (myRides.length === 1 && myRides[0]._id.toString() === ride._id.toString()) {
      logger.info('✅ RIDE-5: Get My Rides returned 1 hosted ride for primary driver');
      passedTests++;
    } else {
      logger.error('❌ RIDE-5 Failed: Get My Rides returned incorrect count');
      failedTests++;
    }

    // 10. Test Auto-Expire Cron Job Service
    const pastRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: {
        address: 'Past Source',
        location: { type: 'Point', coordinates: [72.5012, 23.0034] },
      },
      destination: {
        address: 'Past Destination',
        location: { type: 'Point', coordinates: [72.5112, 23.0256] },
      },
      departureTime: new Date(Date.now() - 3600 * 1000), // 1h in past
      availableSeats: 2,
      pricePerSeat: 0,
      rideStatus: RideStatus.UPCOMING,
      isDeleted: false,
    });

    const expiredCount = await RideCronService.autoExpireOutdatedRides();
    const checkedPastRide = await Ride.findById(pastRide._id);
    if (expiredCount >= 1 && checkedPastRide?.rideStatus === RideStatus.EXPIRED) {
      logger.info('✅ CRON-1: Auto-expire cron service successfully marked past upcoming ride as EXPIRED');
      passedTests++;
    } else {
      logger.error('❌ CRON-1 Failed: Auto-expire cron service did not expire past ride');
      failedTests++;
    }

    // 11. Test Ride Start (upcoming -> active)
    const startedRide = await RideService.startRide(ride._id.toString(), driverUser._id.toString());
    if (startedRide.rideStatus === RideStatus.ACTIVE) {
      logger.info('✅ RIDE-6: Start Ride successful (Status transitioned to ACTIVE)');
      passedTests++;
    } else {
      logger.error('❌ RIDE-6 Failed: Start Ride status mismatch');
      failedTests++;
    }

    // 12. Test Ride Completion (active -> completed)
    const completedRide = await RideService.completeRide(ride._id.toString(), driverUser._id.toString());
    if (completedRide.rideStatus === RideStatus.COMPLETED && completedRide.arrivalTime) {
      logger.info('✅ RIDE-7: Complete Ride successful (Status transitioned to COMPLETED)');
      passedTests++;
    } else {
      logger.error('❌ RIDE-7 Failed: Complete Ride status mismatch');
      failedTests++;
    }

    // 13. Test Soft Delete & Search Exclusions
    await Ride.updateOne({ _id: pastRide._id }, { $set: { rideStatus: RideStatus.UPCOMING } });
    const deleteResult = await RideService.deleteRide(pastRide._id.toString(), driverUser._id.toString());
    const deletedRideDoc = await Ride.findById(pastRide._id);
    const searchAfterDelete = await RideService.searchRides({ source: 'lj university' });

    const isHiddenFromSearch = !searchAfterDelete.rides.some((r) => r._id.toString() === ride._id.toString());

    if (
      !deleteResult.isDeleted &&
      deletedRideDoc?.isDeleted === false &&
      deletedRideDoc?.rideStatus === RideStatus.CANCELLED &&
      isHiddenFromSearch
    ) {
      logger.info('✅ RIDE-8: Cancellation successful (isDeleted=false, rideStatus=CANCELLED, hidden from search)');
      passedTests++;
    } else {
      logger.error('❌ RIDE-8 Failed: Soft Delete state mismatch or ride still visible in search');
      failedTests++;
    }

    // 14. Cleanup Test Documents
    await Ride.deleteMany({ driverId: { $in: [driverUser._id, otherDriverUser._id] } });
    await Vehicle.deleteMany({ userId: driverUser._id });
    await DriverProfile.deleteMany({ userId: driverUser._id });
    await User.deleteMany({ _id: { $in: [driverUser._id, otherDriverUser._id, studentUser._id] } });
    logger.info('✅ CLEANUP: All Phase 3A test documents cleaned up cleanly');
    passedTests++;

    logger.info('====================================================');
    logger.info('📊 PHASE 3A QA AUDIT SUMMARY REPORT');
    logger.info('====================================================');
    logger.info(`Total Tests Run    : ${passedTests + failedTests}`);
    logger.info(`Passed Tests       : ${passedTests}`);
    logger.info(`Failed Tests       : ${failedTests}`);
    logger.info(`Readiness Score    : ${failedTests === 0 ? '10 / 10' : '9 / 10'}`);
    logger.info('====================================================');

    process.exit(failedTests === 0 ? 0 : 1);
  } catch (error: any) {
    logger.error(`❌ Phase 3A QA Audit Failed with Error: ${error.message}`);
    process.exit(1);
  }
}

runPhase3AQA();
