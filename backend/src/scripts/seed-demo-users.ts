import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import bcrypt from 'bcrypt';
import { User, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { assertDemoSeedAllowed } from '../utils/demoSeedGuard.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export async function seedDemoUsers(options: { skipDisconnect?: boolean; skipConnect?: boolean } = {}) {
  if (!options.skipConnect) {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';
    await mongoose.connect(mongoUri);
    console.log(`Connected to MongoDB: ${mongoose.connection.name}`);
  }

  const plainPassword = 'Password123!';

  // 1. Demo Passenger Student
  let passenger = await User.findOne({ email: 'student@campus.edu' });
  if (!passenger) {
    passenger = await User.create({
      fullName: 'Ananya Iyer',
      email: 'student@campus.edu',
      password: plainPassword,
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    console.log('✅ Created Demo Passenger: student@campus.edu');
  } else {
    passenger.password = plainPassword;
    passenger.isVerified = true;
    passenger.accountStatus = AccountStatus.ACTIVE;
    await passenger.save();
    console.log('✅ Updated Demo Passenger: student@campus.edu');
  }

  // 2. Demo Driver (Campus & Camous Typo Alias)
  for (const driverEmail of ['driver@campus.edu', 'driver@camous.edu']) {
    let driverUser = await User.findOne({ email: driverEmail });
    if (!driverUser) {
      driverUser = await User.create({
        fullName: 'Rahul Sharma',
        email: driverEmail,
        password: plainPassword,
        role: UserRole.DRIVER,
        isVerified: true,
        accountStatus: AccountStatus.ACTIVE,
      });
      console.log(`✅ Created Demo Driver User: ${driverEmail}`);
    } else {
      driverUser.password = plainPassword;
      driverUser.isVerified = true;
      driverUser.accountStatus = AccountStatus.ACTIVE;
      await driverUser.save();
      console.log(`✅ Updated Demo Driver User: ${driverEmail}`);
    }

    let driverProfile = await DriverProfile.findOne({ userId: driverUser._id });
    if (!driverProfile) {
      driverProfile = await DriverProfile.create({
        userId: driverUser._id,
        drivingLicenseNumber: `DL-GJ-2026-${driverEmail.includes('camous') ? '111111' : '987654'}`,
        licenseExpiry: new Date('2028-12-31'),
        verificationStatus: VerificationLifecycleStatus.VERIFIED,
        averageRating: 4.9,
        totalRatings: 18,
      });
      console.log(`✅ Created Demo Driver Profile for ${driverEmail}`);
    } else {
      driverProfile.verificationStatus = VerificationLifecycleStatus.VERIFIED;
      await driverProfile.save();
    }

    let vehicle = await Vehicle.findOne({ userId: driverUser._id });
    if (!vehicle) {
      await Vehicle.create({
        userId: driverUser._id,
        driverProfileId: driverProfile._id,
        vehicleType: 'four_wheeler',
        fuelType: 'electric',
        company: 'Tata',
        model: 'Nexon EV',
        color: 'Teal Blue',
        registrationNumber: driverEmail.includes('camous') ? 'KA 05 GR 4422' : 'KA 05 GR 4421',
        seatCapacity: 4,
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      });
      console.log(`✅ Created Demo Driver Vehicle for ${driverEmail}`);
    }
  }

  // 3. Demo Admin
  let adminUser = await User.findOne({ email: 'admin@campus.edu' });
  if (!adminUser) {
    await User.create({
      fullName: 'System Admin',
      email: 'admin@campus.edu',
      password: plainPassword,
      role: UserRole.ADMIN,
      adminRole: AdminRole.SYSTEM_ADMIN,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    console.log('✅ Created Demo Admin: admin@campus.edu');
  } else {
    adminUser.password = plainPassword;
    adminUser.isVerified = true;
    adminUser.accountStatus = AccountStatus.ACTIVE;
    await adminUser.save();
    console.log('✅ Updated Demo Admin: admin@campus.edu');
  }

  // 4. GreenRide.AI Credentials
  let grStudent = await User.findOne({ email: 'student@greenride.ai' });
  if (!grStudent) {
    await User.create({
      fullName: 'Ananya Iyer',
      email: 'student@greenride.ai',
      password: 'StudentPassword123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
  } else {
    grStudent.password = 'StudentPassword123!';
    grStudent.isVerified = true;
    grStudent.accountStatus = AccountStatus.ACTIVE;
    await grStudent.save();
  }

  let grDriver = await User.findOne({ email: 'driver@greenride.ai' });
  if (!grDriver) {
    grDriver = await User.create({
      fullName: 'Rahul Dilipbhai Patel',
      email: 'driver@greenride.ai',
      password: 'DriverPassword123!',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
  } else {
    grDriver.password = 'DriverPassword123!';
    grDriver.isVerified = true;
    grDriver.accountStatus = AccountStatus.ACTIVE;
    await grDriver.save();
  }

  let grDriverProfile = await DriverProfile.findOne({ userId: grDriver._id });
  if (!grDriverProfile) {
    grDriverProfile = await DriverProfile.create({
      userId: grDriver._id,
      drivingLicenseNumber: 'DL-GJ-2026-999888',
      licenseExpiry: new Date('2028-12-31'),
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
      averageRating: 5.0,
      totalRatings: 24,
    });
  }

  let grVehicle = await Vehicle.findOne({ userId: grDriver._id });
  if (!grVehicle) {
    await Vehicle.create({
      userId: grDriver._id,
      driverProfileId: grDriverProfile._id,
      vehicleType: 'four_wheeler',
      fuelType: 'electric',
      company: 'Tata Motors',
      model: 'Nexon EV',
      color: 'Teal Blue',
      registrationNumber: 'GJ 01 GR 2026',
      seatCapacity: 4,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
    });
  }

  // M5: the named local/test drivers are confirmed for the seeded (synthetic) campus, as a reviewer
  // would do it - only once, so a revocation made while testing locally is not undone on restart.
  await User.updateMany(
    { email: { $in: ['driver@campus.edu', 'driver@camous.edu', 'driver@greenride.ai'] }, affiliation: { $exists: false } },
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

  let grAdmin = await User.findOne({ email: 'admin@greenride.ai' });
  if (!grAdmin) {
    await User.create({
      fullName: 'GreenRide Master Admin',
      email: 'admin@greenride.ai',
      password: 'AdminPassword123!',
      role: UserRole.ADMIN,
      adminRole: AdminRole.SYSTEM_ADMIN,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
  } else {
    grAdmin.password = 'AdminPassword123!';
    grAdmin.isVerified = true;
    grAdmin.accountStatus = AccountStatus.ACTIVE;
    await grAdmin.save();
  }

  if (!options.skipDisconnect) {
    await mongoose.disconnect();
  }
  console.log('🎉 Demo users seeding complete!');
}

if (process.argv[1] && process.argv[1].includes('seed-demo-users')) {
  assertDemoSeedAllowed('seed-demo-users');
  seedDemoUsers().catch(console.error);
}

