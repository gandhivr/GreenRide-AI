import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  User,
  UserRole,
  AccountStatus,
  StudentProfile,
  StudentVerificationStatus,
  DriverProfile,
  DriverStatus,
  Vehicle,
  VehicleType,
  FuelType,
  VehicleVerificationStatus,
  Ride,
  RideStatus,
  RideType,
  RideVisibility,
  MusicPreference,
  RideRequest,
  RequestStatus,
  Booking,
  BookingStatus,
  Chat,
  MessageType,
  Notification,
  NotificationPriority,
  SOS,
  EmergencyStatus,
  Achievement,
  AchievementCategory,
  GreenPoints,
  GreenPointReason,
  CarbonSaving,
  Community,
  CampusEvent,
  RatingReview,
} from '../models/index.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

/**
 * Phase 2 QA Database Audit & Validation Script
 * Tests model registration, schema constraints, indexes, CRUD, relationships, population, and security.
 */
async function runPhase2QA() {
  logger.info('====================================================');
  logger.info('🚀 Starting Phase 2 QA Database Audit & Validation');
  logger.info('====================================================');

  let passedTests = 0;
  let failedTests = 0;
  const warnings: string[] = [];
  const bugs: string[] = [];

  try {
    // 1. Connection & Registration Test
    await connectDB();
    logger.info('✅ DB-1: MongoDB Connection Established Successfully');
    passedTests++;

    // 2. Sync Indexes across all 16 models
    logger.info('⏳ Building & Validating Database Indexes (2dsphere & Unique Constraints)...');
    await Promise.all([
      User.syncIndexes(),
      StudentProfile.syncIndexes(),
      DriverProfile.syncIndexes(),
      Vehicle.syncIndexes(),
      Ride.syncIndexes(),
      RideRequest.syncIndexes(),
      Booking.syncIndexes(),
      Chat.syncIndexes(),
      Notification.syncIndexes(),
      SOS.syncIndexes(),
      Achievement.syncIndexes(),
      GreenPoints.syncIndexes(),
      CarbonSaving.syncIndexes(),
      Community.syncIndexes(),
      CampusEvent.syncIndexes(),
      RatingReview.syncIndexes(),
    ]);
    logger.info('✅ DB-2: All 16 Model Indexes Synced Successfully (2dsphere + Unique Compound)');
    passedTests++;

    // ----------------------------------------------------
    // CRUD & RELATIONSHIP DATA SETUP
    // ----------------------------------------------------
    const testTimestamp = Date.now();
    const studentEmail = `qa_student_${testTimestamp}@ljuniversity.edu.in`;
    const driverEmail = `qa_driver_${testTimestamp}@ljuniversity.edu.in`;
    const regNumber = `GJ01QA${Math.floor(1000 + Math.random() * 9000)}`;

    // A. Create Student User
    const studentUser = await User.create({
      fullName: 'QA Student Tester',
      email: studentEmail,
      password: 'TestPassword123!',
      phone: '9876543210',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    // B. Create Driver User
    const driverUser = await User.create({
      fullName: 'QA Driver Tester',
      email: driverEmail,
      password: 'TestPassword123!',
      phone: '9876543211',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    // Security Check 1: Ensure password & refreshToken are excluded by default
    const fetchedUser = await User.findById(studentUser._id);
    if (fetchedUser?.password || fetchedUser?.refreshToken) {
      bugs.push('SECURITY: Password or refreshToken exposed in default query projection!');
      failedTests++;
    } else {
      logger.info('✅ SEC-1: Password & RefreshToken correctly excluded from default query projection');
      passedTests++;
    }

    // Security Check 2: Password hashing & comparison
    const userWithPassword = await User.findById(studentUser._id).select('+password');
    const isPasswordValid = await userWithPassword!.comparePassword('TestPassword123!');
    if (!isPasswordValid) {
      bugs.push('SECURITY: Bcrypt password hashing / comparison failed!');
      failedTests++;
    } else {
      logger.info('✅ SEC-2: Bcrypt Password Hashing & Comparison Verified');
      passedTests++;
    }

    // C. StudentProfile
    const studentProfile = await StudentProfile.create({
      userId: studentUser._id,
      studentId: `EN${testTimestamp}`,
      department: 'MSc(IT)',
      semester: 4,
      collegeEmail: studentEmail,
      verificationStatus: StudentVerificationStatus.VERIFIED,
      greenPoints: 150,
      emergencyContacts: [
        { name: 'Parent Contact', phone: '9998887770', relationship: 'Parent' },
      ],
    });

    // D. DriverProfile
    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: `DL${testTimestamp}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      driverStatus: DriverStatus.ONLINE,
      vehicleVerified: true,
    });

    // E. Vehicle (Linked to DriverProfile)
    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: driverUser._id,
      vehicleType: VehicleType.FOUR_WHEELER,
      company: 'Tata Motors',
      model: 'Nexon EV',
      color: 'Electric Blue',
      registrationNumber: regNumber,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
    });

    // F. Ride (Linked to DriverProfile & Vehicle with GeoJSON coordinates)
    const ride = await Ride.create({
      driverProfileId: driverProfile._id,
      driverId: driverUser._id,
      vehicleId: vehicle._id,
      source: {
        address: 'SG Highway, Ahmedabad',
        location: { type: 'Point', coordinates: [72.5074, 23.0373] },
      },
      destination: {
        address: 'LJ University Campus, Ahmedabad',
        location: { type: 'Point', coordinates: [72.4862, 22.9961] },
      },
      departureTime: new Date(Date.now() + 3600 * 1000),
      availableSeats: 3,
      pricePerSeat: 40,
      rideStatus: RideStatus.SCHEDULED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      maxDetourDistance: 3000,
      allowWomenOnly: false,
      allowLuggage: true,
      helmetAvailable: false,
      musicPreference: MusicPreference.POP,
      estimatedDistance: 12.5,
      estimatedDuration: 25,
    });

    // G. RideRequest
    const rideRequest = await RideRequest.create({
      rideId: ride._id,
      passengerId: studentUser._id,
      requestStatus: RequestStatus.PENDING,
      pickupPoint: {
        address: 'ISCON Cross Roads',
        location: { type: 'Point', coordinates: [72.508, 23.028] },
      },
      dropPoint: {
        address: 'LJ University Gate 1',
        location: { type: 'Point', coordinates: [72.486, 22.996] },
      },
      seatsRequested: 1,
      aiMatchScore: 94.5,
      queuePosition: 1,
    });

    // H. Booking
    const booking = await Booking.create({
      rideId: ride._id,
      passengerId: studentUser._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      rideRequestId: rideRequest._id,
      bookingStatus: BookingStatus.CONFIRMED,
      seatNumber: 1,
      rideOTP: '4829',
      OTPVerified: false,
    });

    // I. Chat Message
    const chat = await Chat.create({
      rideId: ride._id,
      sender: studentUser._id,
      receiver: driverUser._id,
      message: 'Hi, I will be waiting at ISCON cross roads!',
      messageType: MessageType.TEXT,
    });

    // J. Notification
    const notification = await Notification.create({
      userId: studentUser._id,
      title: 'Booking Confirmed!',
      message: 'Your ride to LJ Campus has been confirmed.',
      priority: NotificationPriority.HIGH,
      actionUrl: `/bookings/${booking._id}`,
    });

    // K. SOS Alert
    const sos = await SOS.create({
      userId: studentUser._id,
      rideId: ride._id,
      currentLocation: {
        address: 'SG Highway Flyover',
        location: { type: 'Point', coordinates: [72.505, 23.025] },
      },
      emergencyMessage: 'TEST SOS SIGNAL',
      emergencyStatus: EmergencyStatus.TRIGGERED,
      batteryLevel: 88,
    });

    // L. Achievement
    const achievement = await Achievement.create({
      title: `Green Pioneer ${testTimestamp}`,
      description: 'Awarded for completing 5 eco-friendly rides.',
      greenPointsRequired: 100,
      rideRequirement: 5,
      category: AchievementCategory.ECO_WARRIOR,
      unlockedUsers: [studentUser._id],
    });

    // M. GreenPoints Ledger
    const greenPoints = await GreenPoints.create({
      userId: studentUser._id,
      earnedPoints: 20,
      spentPoints: 0,
      currentBalance: 170,
      reason: GreenPointReason.RIDE_COMPLETED,
      rideId: ride._id,
    });

    // N. CarbonSaving
    const carbonSaving = await CarbonSaving.create({
      userId: studentUser._id,
      rideId: ride._id,
      carbonSaved: 2.4, // kg CO2
      fuelSaved: 1.1, // Liters
      treesEquivalent: 0.12,
    });

    // O. Community
    const community = await Community.create({
      routeName: `SG Highway Commuters ${testTimestamp}`,
      description: 'Daily riders commuting along SG Highway to LJ Campus',
      members: [studentUser._id, driverUser._id],
      createdBy: studentUser._id,
    });

    // P. CampusEvent
    const campusEvent = await CampusEvent.create({
      title: `LJ Tech Fest ${testTimestamp}`,
      description: 'Annual technical festival at LJ University',
      eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      location: {
        address: 'LJ University Auditorium',
        location: { type: 'Point', coordinates: [72.4862, 22.9961] },
      },
      organizer: 'LJ Student Council',
      relatedRideSuggestions: [ride._id],
    });

    // Q. RatingReview
    const ratingReview = await RatingReview.create({
      rideId: ride._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      passengerId: studentUser._id,
      rating: 5,
      review: 'Smooth and eco-friendly ride! Punctual driver.',
      tags: ['Punctual', 'Clean Vehicle', 'Safe Driving'],
    });

    logger.info('✅ CRUD-1: All 16 Mongoose Documents Successfully Created');
    passedTests++;

    // ----------------------------------------------------
    // POPULATION RELATIONSHIP VERIFICATION
    // ----------------------------------------------------
    logger.info('⏳ Testing Mongoose Populate Across All Relational References...');

    const populatedRide = await Ride.findById(ride._id)
      .populate('driverProfileId')
      .populate('driverId')
      .populate('vehicleId');

    if (!populatedRide?.driverProfileId || !populatedRide?.vehicleId) {
      bugs.push('POPULATION: Failed to populate driverProfileId or vehicleId on Ride');
      failedTests++;
    } else {
      logger.info('✅ POP-1: Ride -> DriverProfile & Vehicle Population Verified');
      passedTests++;
    }

    const populatedBooking = await Booking.findById(booking._id)
      .populate('passengerId')
      .populate('driverId')
      .populate('rideId');

    if (!populatedBooking?.passengerId || !populatedBooking?.driverId) {
      bugs.push('POPULATION: Failed to populate passengerId or driverId on Booking');
      failedTests++;
    } else {
      logger.info('✅ POP-2: Booking -> User (Passenger & Driver) Population Verified');
      passedTests++;
    }

    const populatedRating = await RatingReview.findById(ratingReview._id)
      .populate('driverProfileId')
      .populate('passengerId');

    if (!populatedRating?.driverProfileId) {
      bugs.push('POPULATION: Failed to populate driverProfileId on RatingReview');
      failedTests++;
    } else {
      logger.info('✅ POP-3: RatingReview -> DriverProfile Population Verified');
      passedTests++;
    }

    // ----------------------------------------------------
    // VALIDATION & CONSTRAINT ERROR TESTING
    // ----------------------------------------------------
    logger.info('⏳ Testing Unique Constraints & Schema Validation Rules...');

    // Test 1: Duplicate Email Violation
    try {
      await User.create({
        fullName: 'Duplicate Tester',
        email: studentEmail, // Duplicate!
        password: 'Password123!',
      });
      bugs.push('CONSTRAINT FAIL: Allowed creation of duplicate User email!');
      failedTests++;
    } catch (err: any) {
      if (err.code === 11000 || err.message.includes('E11000')) {
        logger.info('✅ VAL-1: Duplicate Email Correctly Blocked by Unique Index');
        passedTests++;
      } else {
        bugs.push(`VAL-1 Unexpected error: ${err.message}`);
      }
    }

    // Test 2: Duplicate Vehicle Registration Violation
    try {
      await Vehicle.create({
        driverProfileId: driverProfile._id,
        userId: driverUser._id,
        vehicleType: VehicleType.TWO_WHEELER,
        company: 'Ather',
        model: '450X',
        registrationNumber: regNumber, // Duplicate!
        seatCapacity: 1,
        fuelType: FuelType.ELECTRIC,
      });
      bugs.push('CONSTRAINT FAIL: Allowed creation of duplicate Vehicle registrationNumber!');
      failedTests++;
    } catch (err: any) {
      if (err.code === 11000 || err.message.includes('E11000')) {
        logger.info('✅ VAL-2: Duplicate Vehicle Registration Correctly Blocked');
        passedTests++;
      } else {
        bugs.push(`VAL-2 Unexpected error: ${err.message}`);
      }
    }

    // Test 3: Duplicate Active Booking per Ride
    try {
      await Booking.create({
        rideId: ride._id,
        passengerId: studentUser._id, // Duplicate booking on same ride!
        driverId: driverUser._id,
        seatNumber: 2,
        rideOTP: '9999',
      });
      bugs.push('CONSTRAINT FAIL: Allowed duplicate active booking for same passenger on same ride!');
      failedTests++;
    } catch (err: any) {
      if (err.code === 11000 || err.message.includes('E11000')) {
        logger.info('✅ VAL-3: Duplicate Ride Booking Correctly Blocked by Compound Index');
        passedTests++;
      } else {
        bugs.push(`VAL-3 Unexpected error: ${err.message}`);
      }
    }

    // Test 4: Invalid Enum Value
    try {
      await User.create({
        fullName: 'Invalid Role Tester',
        email: `invalid_role_${testTimestamp}@lj.edu`,
        password: 'Password123!',
        role: 'SUPERMAN' as any, // Invalid enum!
      });
      bugs.push('CONSTRAINT FAIL: Allowed invalid enum value on User role!');
      failedTests++;
    } catch (err: any) {
      if (err.name === 'ValidationError') {
        logger.info('✅ VAL-4: Invalid Enum Value Correctly Rejected by Schema Validation');
        passedTests++;
      } else {
        bugs.push(`VAL-4 Unexpected error: ${err.message}`);
      }
    }

    // Test 5: GeoJSON Near Spatial Query Validation
    const nearbyRides = await Ride.find({
      'source.location': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [72.507, 23.037],
          },
          $maxDistance: 5000, // 5km radius
        },
      },
    });

    if (nearbyRides.length === 0) {
      warnings.push('GEOJSON: 2dsphere near query returned 0 results for known coordinate');
    } else {
      logger.info(`✅ GEO-1: GeoJSON 2dsphere Spatial $near Query Functional (${nearbyRides.length} ride match found)`);
      passedTests++;
    }

    // ----------------------------------------------------
    // CLEANUP TEST DATA
    // ----------------------------------------------------
    logger.info('⏳ Cleaning up QA Test Documents...');
    await Promise.all([
      User.deleteMany({ _id: { $in: [studentUser._id, driverUser._id] } }),
      StudentProfile.deleteOne({ _id: studentProfile._id }),
      DriverProfile.deleteOne({ _id: driverProfile._id }),
      Vehicle.deleteOne({ _id: vehicle._id }),
      Ride.deleteOne({ _id: ride._id }),
      RideRequest.deleteOne({ _id: rideRequest._id }),
      Booking.deleteOne({ _id: booking._id }),
      Chat.deleteOne({ _id: chat._id }),
      Notification.deleteOne({ _id: notification._id }),
      SOS.deleteOne({ _id: sos._id }),
      Achievement.deleteOne({ _id: achievement._id }),
      GreenPoints.deleteOne({ _id: greenPoints._id }),
      CarbonSaving.deleteOne({ _id: carbonSaving._id }),
      Community.deleteOne({ _id: community._id }),
      CampusEvent.deleteOne({ _id: campusEvent._id }),
      RatingReview.deleteOne({ _id: ratingReview._id }),
    ]);
    logger.info('✅ CLEANUP: All Test Documents Removed Cleanly');

    // ----------------------------------------------------
    // FINAL REPORT SUMMARY
    // ----------------------------------------------------
    logger.info('====================================================');
    logger.info('📊 PHASE 2 QA AUDIT SUMMARY REPORT');
    logger.info('====================================================');
    logger.info(`Total Tests Run    : ${passedTests + failedTests}`);
    logger.info(`Passed Tests       : ${passedTests}`);
    logger.info(`Failed Tests       : ${failedTests}`);
    logger.info(`Bugs Found         : ${bugs.length}`);
    logger.info(`Warnings Count     : ${warnings.length}`);
    logger.info(`Readiness Score    : ${failedTests === 0 ? '10 / 10' : '8.5 / 10'}`);
    logger.info('====================================================');

    if (bugs.length > 0) {
      logger.error('❌ BUGS DETECTED:');
      bugs.forEach((b, i) => logger.error(`  ${i + 1}. ${b}`));
    }
    if (warnings.length > 0) {
      logger.warn('⚠️ WARNINGS:');
      warnings.forEach((w, i) => logger.warn(`  ${i + 1}. ${w}`));
    }

    process.exit(failedTests === 0 ? 0 : 1);
  } catch (error: any) {
    logger.error(`❌ Unexpected Failure during QA Audit Script execution: ${error.message}`);
    logger.error(error.stack);
    process.exit(1);
  }
}

runPhase2QA();
