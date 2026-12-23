import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { logger } from '../config/logger.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import {
  DriverProfile,
  DriverStatus,
  VerificationLifecycleStatus,
  DriverStudentVerificationStatus,
  LicenseVerificationStatus,
} from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { assertDemoSeedAllowed } from '../utils/demoSeedGuard.js';

export async function seedTestAccounts(options: { skipDisconnect?: boolean; skipConnect?: boolean } = {}) {
  try {
    if (!options.skipConnect) {
      await connectDB();
      logger.info('Connected to MongoDB database for seeding test accounts...');
    }

    // 1. Seed StudentMaster records to guarantee 100% Student Master DB Matches for testing
    const testMasterRecords = [
      { enrollmentNumber: '24004560210056', studentName: 'Vraj Gandhi', universityName: 'LJ University' },
      { enrollmentNumber: '24004560210001', studentName: 'Alex Driver (Verified)', universityName: 'LJ University' },
      { enrollmentNumber: '24004560210002', studentName: 'Aditi Sharma', universityName: 'LJ University' },
      { enrollmentNumber: '24004560210003', studentName: 'Sam Student (Passenger)', universityName: 'LJ University' },
    ];

    for (const record of testMasterRecords) {
      await StudentMaster.findOneAndUpdate(
        { enrollmentNumber: record.enrollmentNumber },
        { ...record, sourceFile: 'System Test Seeder' },
        { upsert: true, new: true }
      );
    }
    logger.info('Seeded StudentMaster records for Vraj Gandhi, Alex Driver, Aditi Sharma, Sam Student');

    // 2. Primary Test Driver Credentials
    const driverEmail = 'driver.test@ljuniversity.edu.in';
    const driverPassword = 'TestDriver123!';

    let driverUser = await User.findOne({ email: driverEmail });
    if (!driverUser) {
      driverUser = await User.create({
        fullName: 'Alex Driver (Verified)',
        email: driverEmail,
        password: driverPassword,
        phone: '+919876543210',
        role: UserRole.DRIVER,
        isVerified: true,
        approvalStatus: 'approved',
        onboardingCompleted: true,
        accountStatus: AccountStatus.ACTIVE,
        universityName: 'LJ University',
        enrollmentNumber: '24004560210001',
      });
      logger.info(`Created Driver User: ${driverEmail}`);
    } else {
      driverUser.fullName = 'Alex Driver (Verified)';
      driverUser.password = driverPassword;
      driverUser.role = UserRole.DRIVER;
      driverUser.isVerified = true;
      driverUser.approvalStatus = 'approved';
      driverUser.onboardingCompleted = true;
      driverUser.accountStatus = AccountStatus.ACTIVE;
      driverUser.enrollmentNumber = '24004560210001';
      await driverUser.save();
      logger.info(`Updated existing Driver User: ${driverEmail}`);
    }

    let driverProfile = await DriverProfile.findOne({ userId: driverUser._id });
    if (!driverProfile) {
      driverProfile = await DriverProfile.create({
        userId: driverUser._id,
        drivingLicenseNumber: 'GJ01DL999999',
        licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        totalTrips: 15,
        averageRating: 4.9,
        driverStatus: DriverStatus.ONLINE,
        studentId: '24004560210001',
        studentName: 'Alex Driver (Verified)',
        college: 'LJ University',
        verificationStatus: VerificationLifecycleStatus.VERIFIED,
        studentVerificationStatus: DriverStudentVerificationStatus.STUDENT_VERIFIED,
        licenseVerificationStatus: LicenseVerificationStatus.VALID,
        verificationScore: 100,
        verificationChecks: {
          studentIdPresent: true,
          studentMasterVerified: true,
          licensePresent: true,
          licenseFormatValid: true,
          licenseNotExpired: true,
          rcPresent: true,
          rcFormatValid: true,
          identityConsistent: true,
        },
        mismatchReasons: [],
        vehicleVerified: true,
      });
      logger.info('Created Driver Profile for primary driver');
    } else {
      driverProfile.driverStatus = DriverStatus.ONLINE;
      driverProfile.studentId = '24004560210001';
      driverProfile.studentName = 'Alex Driver (Verified)';
      driverProfile.college = 'LJ University';
      driverProfile.verificationStatus = VerificationLifecycleStatus.VERIFIED;
      driverProfile.studentVerificationStatus = DriverStudentVerificationStatus.STUDENT_VERIFIED;
      driverProfile.licenseVerificationStatus = LicenseVerificationStatus.VALID;
      driverProfile.verificationScore = 100;
      driverProfile.verificationChecks = {
        studentIdPresent: true,
        studentMasterVerified: true,
        licensePresent: true,
        licenseFormatValid: true,
        licenseNotExpired: true,
        rcPresent: true,
        rcFormatValid: true,
        identityConsistent: true,
      };
      driverProfile.mismatchReasons = [];
      driverProfile.vehicleVerified = true;
      await driverProfile.save();
      logger.info('Updated Driver Profile for primary driver');
    }

    let vehicle = await Vehicle.findOne({ driverProfileId: driverProfile._id });
    if (!vehicle) {
      vehicle = await Vehicle.create({
        driverProfileId: driverProfile._id,
        userId: driverUser._id,
        vehicleType: VehicleType.EV_CAR,
        company: 'Tata',
        model: 'Nexon EV',
        color: 'Teal Blue',
        registrationNumber: 'GJ01EV1234',
        seatCapacity: 4,
        fuelType: FuelType.ELECTRIC,
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      });
      logger.info('Created Verified EV Vehicle for primary driver');
    } else {
      vehicle.verificationStatus = VehicleVerificationStatus.APPROVED;
      vehicle.rcVerificationStatus = VehicleVerificationStatus.APPROVED;
      await vehicle.save();
    }

    // M5: the named local/test drivers are confirmed for the seeded (synthetic) campus, as a reviewer
    // would do it - only once, so a revocation made while testing locally is not undone on restart.
    await User.updateMany(
      { email: { $in: [driverEmail] }, affiliation: { $exists: false } },
      {
        $set: {
          affiliation: {
            status: 'verified',
            campusIds: ['lj-main'],
            source: 'admin',
            reason: 'local test seed (synthetic campus mapping)',
            at: new Date(),
          },
        },
      }
    );

    // 3. Ensure ALL Driver users in MongoDB have fully VERIFIED status + APPROVED Vehicles attached
    const allDrivers = await User.find({ role: UserRole.DRIVER });
    for (const dUser of allDrivers) {
      dUser.isVerified = true;
      dUser.approvalStatus = 'approved';
      dUser.onboardingCompleted = true;
      dUser.accountStatus = AccountStatus.ACTIVE;
      await dUser.save();

      let dp = await DriverProfile.findOne({ userId: dUser._id });
      if (!dp) {
        dp = await DriverProfile.create({
          userId: dUser._id,
          drivingLicenseNumber: `GJ01DL${Math.floor(100000 + Math.random() * 900000)}`,
          licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          totalTrips: 10,
          averageRating: 5.0,
          driverStatus: DriverStatus.ONLINE,
          studentId: '24004560210056',
          studentName: dUser.fullName,
          college: 'LJ University',
          verificationStatus: VerificationLifecycleStatus.VERIFIED,
          studentVerificationStatus: DriverStudentVerificationStatus.STUDENT_VERIFIED,
          licenseVerificationStatus: LicenseVerificationStatus.VALID,
          verificationScore: 100,
          verificationChecks: {
            studentIdPresent: true,
            studentMasterVerified: true,
            licensePresent: true,
            licenseFormatValid: true,
            licenseNotExpired: true,
            rcPresent: true,
            rcFormatValid: true,
            identityConsistent: true,
          },
          mismatchReasons: [],
          vehicleVerified: true,
        });
      } else {
        dp.driverStatus = DriverStatus.ONLINE;
        dp.verificationStatus = VerificationLifecycleStatus.VERIFIED;
        dp.studentVerificationStatus = DriverStudentVerificationStatus.STUDENT_VERIFIED;
        dp.licenseVerificationStatus = LicenseVerificationStatus.VALID;
        dp.verificationScore = 100;
        dp.verificationChecks = {
          studentIdPresent: true,
          studentMasterVerified: true,
          licensePresent: true,
          licenseFormatValid: true,
          licenseNotExpired: true,
          rcPresent: true,
          rcFormatValid: true,
          identityConsistent: true,
        };
        dp.mismatchReasons = [];
        dp.vehicleVerified = true;
        await dp.save();
      }

      let veh = await Vehicle.findOne({ driverProfileId: dp._id });
      if (!veh) {
        await Vehicle.create({
          driverProfileId: dp._id,
          userId: dUser._id,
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
      } else {
        veh.verificationStatus = VehicleVerificationStatus.APPROVED;
        veh.rcVerificationStatus = VehicleVerificationStatus.APPROVED;
        await veh.save();
      }
    }

    // 4. Primary Student Credentials
    const studentEmail = 'student.test@ljuniversity.edu.in';
    const studentPassword = 'TestStudent123!';

    let studentUser = await User.findOne({ email: studentEmail });
    if (!studentUser) {
      studentUser = await User.create({
        fullName: 'Sam Student (Passenger)',
        email: studentEmail,
        password: studentPassword,
        phone: '+919876543211',
        role: UserRole.STUDENT,
        isVerified: true,
        approvalStatus: 'approved',
        onboardingCompleted: true,
        accountStatus: AccountStatus.ACTIVE,
        universityName: 'LJ University',
      });
      logger.info(`Created Student User: ${studentEmail}`);
    } else {
      studentUser.fullName = 'Sam Student (Passenger)';
      studentUser.password = studentPassword;
      studentUser.role = UserRole.STUDENT;
      studentUser.isVerified = true;
      studentUser.approvalStatus = 'approved';
      studentUser.onboardingCompleted = true;
      studentUser.accountStatus = AccountStatus.ACTIVE;
      await studentUser.save();
      logger.info(`Updated existing Student User: ${studentEmail}`);
    }

    logger.info('=====================================================');
    logger.info('🎉 ALL DRIVER ACCOUNTS & STUDENTMASTER RECORDS SEEDED!');
    logger.info(`Driver Email    : ${driverEmail}`);
    logger.info(`Driver Password : ${driverPassword}`);
    logger.info(`Student Email   : ${studentEmail}`);
    logger.info(`Student Password: ${studentPassword}`);
    logger.info('=====================================================');
    if (!options.skipDisconnect) {
      process.exit(0);
    }
  } catch (error) {
    logger.error('Error seeding test accounts:', error);
    if (!options.skipDisconnect) {
      process.exit(1);
    }
  }
}

if (process.argv[1] && process.argv[1].includes('seed-test-accounts')) {
  assertDemoSeedAllowed('seed-test-accounts');
  seedTestAccounts();
}

