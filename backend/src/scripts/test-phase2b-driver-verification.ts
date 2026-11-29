import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  User,
  UserRole,
  AccountStatus,
  DriverProfile,
  DriverStatus,
  StudentVerificationStatus,
  LicenseVerificationStatus,
  VerificationLifecycleStatus,
  Vehicle,
  VehicleType,
  FuelType,
  VehicleVerificationStatus,
  StudentMaster,
} from '../models/index.js';
import { DriverVerificationService } from '../services/driverVerification.service.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runPhase2bQA() {
  logger.info('====================================================');
  logger.info('🚀 Starting Phase 2b QA: Driver Verification Audit');
  logger.info('====================================================');

  let passedTests = 0;
  let failedTests = 0;
  const bugs: string[] = [];

  try {
    await connectDB();
    logger.info('✅ DB-1: Connected to MongoDB');
    passedTests++;

    const timestamp = Date.now();
    const testEmail = `qa_driver_2b_${timestamp}@ljuniversity.edu.in`;
    const dlNumber = `GJ01${timestamp.toString().slice(-9)}`;
    const regNumber = `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`;

    // 1. Create Test Driver User
    const user = await User.create({
      fullName: 'Rahul Dilipbhai Patel',
      email: testEmail,
      password: 'TestPassword123!',
      phone: '9876543210',
      role: UserRole.DRIVER,
      isVerified: false,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    // 2. Create DriverProfile with LJ Student ID details & DL details
    const driverProfile = await DriverProfile.create({
      userId: user._id,
      drivingLicenseNumber: dlNumber,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // Valid for 1 year
      studentId: '24004500210087', // Harshit Jain's enrollment in StudentMaster or valid format
      studentName: 'Patel Rahul Dilipbhai',
      college: 'LJ University',
      course: 'MSc(IT)',
      licenseName: 'RAHUL DILIPBHAI PATEL',
      validFrom: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      vehicleClass: 'LMV',
    });

    // 3. Create Vehicle with RC details
    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: user._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata Motors',
      model: 'Nexon EV',
      color: 'Electric Blue',
      registrationNumber: regNumber,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      ownerName: 'RAHUL PATEL',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    logger.info('✅ TEST-1: Driver User, Profile, and Vehicle created successfully');
    passedTests++;

    // 4. Test Name Normalization & Similarity
    const sim = DriverVerificationService.calculateNameSimilarity(
      'Rahul Dilipbhai Patel',
      'PATEL RAHUL DILIPBHAI'
    );
    if (sim >= 0.8) {
      logger.info(`✅ TEST-2: Name Normalization & Token Similarity Functional (Score: ${sim})`);
      passedTests++;
    } else {
      bugs.push(`Name similarity calculation failed. Expected >= 0.8, got ${sim}`);
      failedTests++;
    }

    // 5. Test Verification Engine Evaluation
    const evalResult = await DriverVerificationService.evaluateDriverVerification(user._id.toString());
    if (evalResult.verificationScore >= 70 && evalResult.verificationStatus !== VerificationLifecycleStatus.REJECTED) {
      logger.info(`✅ TEST-3: Driver Verification Evaluation Passed (Score: ${evalResult.verificationScore}/100 | Status: ${evalResult.verificationStatus})`);
      passedTests++;
    } else {
      bugs.push(`Driver verification evaluation failed with score: ${evalResult.verificationScore}`);
      failedTests++;
    }

    // 6. Test Hard Failure Override for Expired License
    driverProfile.validUntil = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000); // Expired 10 days ago
    driverProfile.licenseExpiry = driverProfile.validUntil;
    await driverProfile.save();

    const expiredEval = await DriverVerificationService.evaluateDriverVerification(user._id.toString());
    if (expiredEval.verificationStatus === VerificationLifecycleStatus.LICENSE_EXPIRED) {
      logger.info('✅ TEST-4: Hard Override for Expired License Verified (Status correctly set to LICENSE_EXPIRED)');
      passedTests++;
    } else {
      bugs.push(`Expected LICENSE_EXPIRED status, got ${expiredEval.verificationStatus}`);
      failedTests++;
    }

    // Restore unexpired valid license date & set to MANUAL_REVIEW for admin queue test
    driverProfile.validUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    driverProfile.licenseExpiry = driverProfile.validUntil;
    driverProfile.verificationStatus = VerificationLifecycleStatus.MANUAL_REVIEW;
    await driverProfile.save();

    // 7. Test Admin Pending Verification Queue Query
    const pendingList = await DriverVerificationService.getPendingDriverVerifications();
    if (pendingList.length >= 1) {
      logger.info(`✅ TEST-5: Admin Pending Queue Query Functional (${pendingList.length} driver review requests retrieved)`);
      passedTests++;
    } else {
      bugs.push('Admin pending verification query returned 0 results');
      failedTests++;
    }


    // 8. Test Admin Manual Review (Approval Action)
    const adminReview = await DriverVerificationService.reviewDriverVerification(
      driverProfile._id.toString(),
      user._id.toString(),
      'approve'
    );
    if (adminReview.driverProfile.verificationStatus === VerificationLifecycleStatus.VERIFIED && adminReview.user.accountStatus === AccountStatus.ACTIVE) {
      logger.info('✅ TEST-6: Admin Driver Review Flow Verified without changing ACTIVE account access');
      passedTests++;
    } else {
      bugs.push('Admin approval review failed to update verificationStatus');
      failedTests++;
    }

    // 9. Clean up test documents
    await User.deleteOne({ _id: user._id });
    await DriverProfile.deleteOne({ _id: driverProfile._id });
    await Vehicle.deleteOne({ _id: vehicle._id });
    logger.info('✅ CLEANUP: Test documents removed cleanly');
    passedTests++;

    logger.info('====================================================');
    logger.info('📊 PHASE 2b QA SUMMARY REPORT');
    logger.info('====================================================');
    logger.info(`Total Tests Run    : ${passedTests + failedTests}`);
    logger.info(`Passed Tests       : ${passedTests}`);
    logger.info(`Failed Tests       : ${failedTests}`);
    logger.info(`Readiness Score    : ${failedTests === 0 ? '10 / 10' : '0 / 10'}`);
    logger.info('====================================================');

    process.exit(failedTests === 0 ? 0 : 1);
  } catch (err: any) {
    logger.error(`❌ Unexpected Error in Phase 2b QA: ${err.message}`);
    logger.error(err.stack);
    process.exit(1);
  }
}

runPhase2bQA();
