import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import {
  User,
  UserRole,
  AccountStatus,
  DriverProfile,
  DriverStudentVerificationStatus,
  LicenseVerificationStatus,
  VerificationLifecycleStatus,
  Vehicle,
  VehicleType,
  FuelType,
  VehicleVerificationStatus,
} from '../models/index.js';
import { DriverVerificationService } from '../services/driverVerification.service.js';
import { N8nWebhookService } from '../services/n8nWebhook.service.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runZeroFalsePositiveAudit() {
  logger.info('====================================================');
  logger.info('🛡️ Phase 2b Zero-False-Positive & Security Audit');
  logger.info('====================================================');

  let passed = 0;
  let failed = 0;
  const issues: string[] = [];

  try {
    await connectDB();
    logger.info('✅ DB Connected for Audit');

    const timestamp = Date.now();

    // ----------------------------------------------------
    // CASE 1: Student Not in Seeded Master DB (Multi-Course LJ Extensibility)
    // ----------------------------------------------------
    const user1 = await User.create({
      fullName: 'Vikram BBA Patel',
      email: `audit_case1_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp1 = await DriverProfile.create({
      userId: user1._id,
      drivingLicenseNumber: `GJ01${timestamp.toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      studentId: '24999999999999', // Valid LJ format but unseeded (BBA student)
      studentName: 'Vikram BBA Patel',
      college: 'LJ University',
      licenseName: 'VIKRAM BBA PATEL',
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
      ownerName: 'VIKRAM BBA PATEL',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res1 = await DriverVerificationService.evaluateDriverVerification(user1._id.toString());
    if (res1.studentVerificationStatus === DriverStudentVerificationStatus.STUDENT_MANUAL_REVIEW && res1.verificationStatus === VerificationLifecycleStatus.MANUAL_REVIEW) {
      logger.info('✅ CASE 1 PASSED: Unseeded valid LJ student correctly routed to MANUAL_REVIEW (Never auto-verified or hard-rejected)');
      passed++;
    } else {
      issues.push(`CASE 1 FAILED: Expected MANUAL_REVIEW, got ${res1.verificationStatus}`);
      failed++;
    }

    // ----------------------------------------------------
    // CASE 2: Expired Driving License Hard Override
    // ----------------------------------------------------
    const user2 = await User.create({
      fullName: 'Harshit Jain',
      email: `audit_case2_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      role: UserRole.DRIVER,
      approvalStatus: 'pending',
      accountStatus: AccountStatus.ACTIVE,
    });

    const dp2 = await DriverProfile.create({
      userId: user2._id,
      drivingLicenseNumber: `GJ01${(timestamp + 1).toString().slice(-9)}`,
      licenseExpiry: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Expired 30 days ago
      studentId: '24004500210087',
      studentName: 'Harshit Jain',
      college: 'LJ University',
      licenseName: 'HARSHIT JAIN',
      validUntil: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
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
      ownerName: 'HARSHIT JAIN',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res2 = await DriverVerificationService.evaluateDriverVerification(user2._id.toString());
    if (res2.verificationStatus === VerificationLifecycleStatus.LICENSE_EXPIRED) {
      logger.info('✅ CASE 2 PASSED: Expired Driving License correctly enforced hard failure override (LICENSE_EXPIRED)');
      passed++;
    } else {
      issues.push(`CASE 2 FAILED: Expected LICENSE_EXPIRED, got ${res2.verificationStatus}`);
      failed++;
    }

    // ----------------------------------------------------
    // CASE 3: Completely Different Person / Name Mismatch
    // ----------------------------------------------------
    const user3 = await User.create({
      fullName: 'Rahul Patel',
      email: `audit_case3_${timestamp}@ljuniversity.edu.in`,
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
      studentName: 'John Smith', // Identity mismatch
      college: 'LJ University',
      licenseName: 'JOHN SMITH',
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
      ownerName: 'JOHN SMITH',
      verificationStatus: VehicleVerificationStatus.PENDING,
    });

    const res3 = await DriverVerificationService.evaluateDriverVerification(user3._id.toString());
    if (res3.verificationStatus !== VerificationLifecycleStatus.VERIFIED && res3.mismatchReasons.length > 0) {
      logger.info(`✅ CASE 3 PASSED: Major identity mismatch correctly blocked auto-verification (Reasons: ${res3.mismatchReasons.length})`);
      passed++;
    } else {
      issues.push(`CASE 3 FAILED: Fraudulent identity mismatch was auto-verified!`);
      failed++;
    }

    // ----------------------------------------------------
    // CASE 4: Missing Required RC Document
    // ----------------------------------------------------
    const user4 = await User.create({
      fullName: 'Harshit Jain',
      email: `audit_case4_${timestamp}@ljuniversity.edu.in`,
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
      studentName: 'Harshit Jain',
      college: 'LJ University',
      licenseName: 'HARSHIT JAIN',
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });

    // Note: Vehicle RC document missing!
    const res4 = await DriverVerificationService.evaluateDriverVerification(user4._id.toString());
    if (res4.verificationStatus === VerificationLifecycleStatus.DOCUMENT_VERIFICATION_FAILED) {
      logger.info('✅ CASE 4 PASSED: Missing required vehicle document correctly triggered DOCUMENT_VERIFICATION_FAILED');
      passed++;
    } else {
      issues.push(`CASE 4 FAILED: Expected DOCUMENT_VERIFICATION_FAILED, got ${res4.verificationStatus}`);
      failed++;
    }

    // ----------------------------------------------------
    // CASE 5: Optional n8n Offline / Failure Resiliency
    // ----------------------------------------------------
    process.env.N8N_WEBHOOK_URL = 'http://localhost:9999/unreachable-webhook';
    await N8nWebhookService.triggerWebhook({
      event: 'driver.verification_submitted',
      driverUserId: user1._id.toString(),
      email: user1.email,
      fullName: user1.fullName,
      verificationStatus: 'VERIFIED',
      verificationScore: 100,
      timestamp: new Date().toISOString(),
    });
    logger.info('✅ CASE 5 PASSED: n8n webhook failure handled silently without blocking backend API');
    passed++;

    // Cleanup Audit Documents
    await User.deleteMany({ _id: { $in: [user1._id, user2._id, user3._id, user4._id] } });
    await DriverProfile.deleteMany({ _id: { $in: [dp1._id, dp2._id, dp3._id, dp4._id] } });
    await Vehicle.deleteMany({ _id: { $in: [v1._id, v2._id, v3._id] } });

    logger.info('====================================================');
    logger.info(`📊 ZERO-FALSE-POSITIVE AUDIT COMPLETE: ${passed} Passed, ${failed} Failed`);
    logger.info('====================================================');

    process.exit(failed === 0 ? 0 : 1);
  } catch (err: any) {
    logger.error(`❌ Audit Error: ${err.message}`);
    process.exit(1);
  }
}

runZeroFalsePositiveAudit();
