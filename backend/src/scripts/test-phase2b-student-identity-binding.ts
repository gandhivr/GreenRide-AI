import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  User,
  UserRole,
  AccountStatus,
  DriverProfile,
  DriverStudentVerificationStatus,
  VerificationLifecycleStatus,
  Vehicle,
  VehicleType,
  FuelType,
  VehicleVerificationStatus,
} from '../models/index.js';
import { DriverVerificationService } from '../services/driverVerification.service.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runStudentIdentityBindingTest() {
  logger.info('====================================================');
  logger.info('🛡️ Phase 2b Student Identity Binding Security Audit');
  logger.info('====================================================');

  let passed = 0;
  let failed = 0;
  const issues: string[] = [];

  try {
    await connectDB();
    logger.info('✅ Connected to MongoDB for Identity Binding Audit');

    const timestamp = Date.now();

    // ----------------------------------------------------
    // TEST 1 — CORRECT STUDENT (Rahul Patel / Harshit Jain)
    // ----------------------------------------------------
    const user1 = await User.create({
      fullName: 'Harshit Jain', // Matches StudentMaster[24004500210087]
      email: `identity_test1_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp1 = await DriverProfile.create({
      userId: user1._id,
      drivingLicenseNumber: `GJ01${timestamp.toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      studentId: '24004500210087',
      studentName: 'Harshit Jain',
      college: 'LJ University',
      licenseName: 'HARSHIT JAIN',
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const v1 = await Vehicle.create({
      driverProfileId: dp1._id,
      userId: user1._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata Motors',
      model: 'Nexon EV',
      registrationNumber: `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      ownerName: 'HARSHIT JAIN',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res1 = await DriverVerificationService.evaluateDriverVerification(user1._id.toString());
    if (res1.studentVerificationStatus === DriverStudentVerificationStatus.STUDENT_VERIFIED && res1.verificationChecks.studentMasterVerified) {
      logger.info('✅ TEST 1 PASSED: Correct student matching StudentMaster identity was assigned STUDENT_VERIFIED');
      passed++;
    } else {
      issues.push(`TEST 1 FAILED: Expected STUDENT_VERIFIED, got ${res1.studentVerificationStatus}`);
      failed++;
    }

    // ----------------------------------------------------
    // TEST 2 — WRONG PERSON USING REAL STUDENT ID (Amit Shah using Harshit's ID)
    // ----------------------------------------------------
    const user2 = await User.create({
      fullName: 'Amit Shah', // Different identity
      email: `identity_test2_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp2 = await DriverProfile.create({
      userId: user2._id,
      drivingLicenseNumber: `GJ01${(timestamp + 1).toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      studentId: '24004500210087', // Harshit's Student ID
      studentName: 'Harshit Jain',
      college: 'LJ University',
      licenseName: 'AMIT SHAH',
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const v2 = await Vehicle.create({
      driverProfileId: dp2._id,
      userId: user2._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata Motors',
      model: 'Nexon EV',
      registrationNumber: `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      ownerName: 'AMIT SHAH',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res2 = await DriverVerificationService.evaluateDriverVerification(user2._id.toString());
    if (res2.studentVerificationStatus !== DriverStudentVerificationStatus.STUDENT_VERIFIED && !res2.verificationChecks.studentMasterVerified) {
      logger.info('✅ TEST 2 PASSED: Wrong person (Amit Shah) using real student ID correctly BLOCKED from auto-verification');
      passed++;
    } else {
      issues.push(`TEST 2 FAILED: Identity theft attempt was auto-verified!`);
      failed++;
    }

    // ----------------------------------------------------
    // TEST 3 — USER EDITS OCR NAME (Amit Shah changes OCR name field)
    // ----------------------------------------------------
    const user3 = await User.create({
      fullName: 'Amit Shah',
      email: `identity_test3_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp3 = await DriverProfile.create({
      userId: user3._id,
      drivingLicenseNumber: `GJ01${(timestamp + 2).toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      studentId: '24004500210087',
      studentName: 'Amit Shah', // User edited OCR name field to Amit Shah
      college: 'LJ University',
      licenseName: 'AMIT SHAH',
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const v3 = await Vehicle.create({
      driverProfileId: dp3._id,
      userId: user3._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata Motors',
      model: 'Nexon EV',
      registrationNumber: `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      ownerName: 'AMIT SHAH',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res3 = await DriverVerificationService.evaluateDriverVerification(user3._id.toString());
    if (res3.studentVerificationStatus !== DriverStudentVerificationStatus.STUDENT_VERIFIED) {
      logger.info('✅ TEST 3 PASSED: Editing OCR name field did not grant student verification (StudentMaster identity binding enforced)');
      passed++;
    } else {
      issues.push(`TEST 3 FAILED: Editing OCR name field bypassed StudentMaster identity binding!`);
      failed++;
    }

    // ----------------------------------------------------
    // TEST 4 — NAME ORDER DIFFERENCE (PATEL HARSHIT JAIN vs HARSHIT JAIN)
    // ----------------------------------------------------
    const user4 = await User.create({
      fullName: 'JAIN HARSHIT',
      email: `identity_test4_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp4 = await DriverProfile.create({
      userId: user4._id,
      drivingLicenseNumber: `GJ01${(timestamp + 3).toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      studentId: '24004500210087',
      studentName: 'JAIN HARSHIT',
      college: 'LJ University',
      licenseName: 'JAIN HARSHIT',
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const v4 = await Vehicle.create({
      driverProfileId: dp4._id,
      userId: user4._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata Motors',
      model: 'Nexon EV',
      registrationNumber: `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      ownerName: 'JAIN HARSHIT',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res4 = await DriverVerificationService.evaluateDriverVerification(user4._id.toString());
    if (res4.studentVerificationStatus === DriverStudentVerificationStatus.STUDENT_VERIFIED) {
      logger.info('✅ TEST 4 PASSED: Legitimate name order variation (JAIN HARSHIT vs Harshit Jain) successfully verified');
      passed++;
    } else {
      issues.push(`TEST 4 FAILED: Legitimate name order variation was rejected!`);
      failed++;
    }

    // ----------------------------------------------------
    // TEST 5 — CLEAR NAME MISMATCH (JOHN SMITH)
    // ----------------------------------------------------
    const user5 = await User.create({
      fullName: 'JOHN SMITH',
      email: `identity_test5_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp5 = await DriverProfile.create({
      userId: user5._id,
      drivingLicenseNumber: `GJ01${(timestamp + 4).toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      studentId: '24004500210087',
      studentName: 'JOHN SMITH',
      college: 'LJ University',
      licenseName: 'JOHN SMITH',
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    const v5 = await Vehicle.create({
      driverProfileId: dp5._id,
      userId: user5._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata Motors',
      model: 'Nexon EV',
      registrationNumber: `GJ01EV${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      ownerName: 'JOHN SMITH',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res5 = await DriverVerificationService.evaluateDriverVerification(user5._id.toString());
    if (res5.studentVerificationStatus !== DriverStudentVerificationStatus.STUDENT_VERIFIED) {
      logger.info('✅ TEST 5 PASSED: Completely different identity (JOHN SMITH) correctly routed to MANUAL_REVIEW');
      passed++;
    } else {
      issues.push(`TEST 5 FAILED: JOHN SMITH was auto-verified!`);
      failed++;
    }

    // Cleanup Test Data
    await User.deleteMany({ _id: { $in: [user1._id, user2._id, user3._id, user4._id, user5._id] } });
    await DriverProfile.deleteMany({ _id: { $in: [dp1._id, dp2._id, dp3._id, dp4._id, dp5._id] } });
    await Vehicle.deleteMany({ _id: { $in: [v1._id, v2._id, v3._id, v4._id, v5._id] } });

    logger.info('====================================================');
    logger.info(`📊 STUDENT IDENTITY BINDING AUDIT COMPLETE: ${passed} Passed, ${failed} Failed`);
    logger.info('====================================================');

    process.exit(failed === 0 ? 0 : 1);
  } catch (err: any) {
    logger.error(`❌ Audit Error: ${err.message}`);
    process.exit(1);
  }
}

runStudentIdentityBindingTest();
