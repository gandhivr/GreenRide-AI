import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User, UserRole, AdminRole, AccountStatus } from './src/models/user.model.js';
import { DriverProfile, DriverStatus, VerificationLifecycleStatus, DriverStudentVerificationStatus, LicenseVerificationStatus } from './src/models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from './src/models/vehicle.model.js';

dotenv.config();
import { assertDemoSeedAllowed } from './src/utils/demoSeedGuard.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function seedDemoUsers() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('🌱 Connected to MongoDB for seeding demo accounts...');

    // 1. Admin Account
    const adminEmail = 'admin@greenride.ai';
    let admin = await User.findOne({ email: adminEmail });
    if (!admin) {
      admin = await User.create({
        fullName: 'System Administrator',
        email: adminEmail,
        password: 'AdminPassword123!',
        role: UserRole.ADMIN,
        adminRole: AdminRole.SYSTEM_ADMIN,
        isVerified: true,
        approvalStatus: 'approved',
        onboardingCompleted: true,
        accountStatus: AccountStatus.ACTIVE,
      });
      console.log('✅ Created Admin Account: admin@greenride.ai / AdminPassword123!');
    } else {
      console.log('ℹ️ Admin Account exists: admin@greenride.ai / AdminPassword123!');
    }

    // 2. Student Account (Harshit Jain)
    const studentEmail = 'student@greenride.ai';
    let student = await User.findOne({ email: studentEmail });
    if (!student) {
      student = await User.create({
        fullName: 'Harshit Jain',
        email: studentEmail,
        password: 'StudentPassword123!',
        phone: '9173142547',
        role: UserRole.STUDENT,
        enrollmentNumber: '24004500210087',
        universityName: 'LJ University',
        isVerified: true,
        approvalStatus: 'approved',
        onboardingCompleted: true,
        accountStatus: AccountStatus.ACTIVE,
      });
      console.log('✅ Created Student Account: student@greenride.ai / StudentPassword123!');
    } else {
      console.log('ℹ️ Student Account exists: student@greenride.ai / StudentPassword123!');
    }

    // 3. Driver Account (Rahul Patel)
    const driverEmail = 'driver@greenride.ai';
    let driver = await User.findOne({ email: driverEmail });
    if (!driver) {
      driver = await User.create({
        fullName: 'Rahul Dilipbhai Patel',
        email: driverEmail,
        password: 'DriverPassword123!',
        phone: '9876543210',
        role: UserRole.DRIVER,
        enrollmentNumber: '24004500210087',
        universityName: 'LJ University',
        isVerified: true,
        vehicleUploaded: true,
        approvalStatus: 'approved',
        onboardingCompleted: true,
        accountStatus: AccountStatus.ACTIVE,
      });

      const dp = await DriverProfile.create({
        userId: driver._id,
        drivingLicenseNumber: 'GJ0120200048291',
        licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        studentId: '24004500210087',
        studentName: 'Rahul Dilipbhai Patel',
        college: 'LJ University',
        course: 'MSc(IT)',
        licenseName: 'RAHUL DILIPBHAI PATEL',
        validFrom: new Date('2020-01-15'),
        validUntil: new Date('2030-01-14'),
        vehicleClass: 'LMV',
        vehicleVerified: true,
        driverStatus: DriverStatus.ONLINE,
        verificationStatus: VerificationLifecycleStatus.VERIFIED,
        verificationScore: 100,
        studentVerificationStatus: DriverStudentVerificationStatus.STUDENT_VERIFIED,
        licenseVerificationStatus: LicenseVerificationStatus.VALID,
      });

      await Vehicle.create({
        driverProfileId: dp._id,
        userId: driver._id,
        vehicleType: VehicleType.EV_CAR,
        company: 'Tata Motors',
        model: 'Nexon EV',
        color: 'Electric Blue',
        registrationNumber: 'GJ01EV9857',
        seatCapacity: 4,
        fuelType: FuelType.ELECTRIC,
        ownerName: 'RAHUL DILIPBHAI PATEL',
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      });

      console.log('✅ Created Driver Account: driver@greenride.ai / DriverPassword123!');
    } else {
      console.log('ℹ️ Driver Account exists: driver@greenride.ai / DriverPassword123!');
    }

    console.log('\n🎉 ALL DEMO ACCOUNTS READY TO LOGIN & AUDIT!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding demo accounts:', error);
    process.exit(1);
  }
}

assertDemoSeedAllowed('seed-demo-users');
seedDemoUsers();
