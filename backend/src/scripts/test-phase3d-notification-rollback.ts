import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
if (!process.env.BOARDING_OTP_SECRET) {
  process.env.BOARDING_OTP_SECRET = 'test-boarding-otp-secret-key-32chars-min';
}

import { connectDB } from '../config/db.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus, RideType, RideVisibility } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { Notification } from '../models/notification.model.js';
import { GreenPoints } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runNotificationRollbackTest() {
  console.log('\n========================================================================');
  console.log('RUNNING PHASE 3D FOLLOW-UP: NOTIFICATION FAILURE TRANSACTION ROLLBACK TEST');
  console.log('========================================================================\n');

  await connectDB();

  const ts = Date.now();

  // 1. Setup Test Driver & Passengers
  const driverUser = await User.create({
    fullName: `Rollback Test Driver ${ts}`,
    email: `rb_driver_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    drivingLicenseNumber: `DL_RB_${ts}`,
    licenseExpiry: new Date(Date.now() + 864000000),
  });

  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleType: 'four_wheeler',
    fuelType: 'electric',
    company: 'Tesla',
    model: 'Model 3',
    color: 'White',
    registrationNumber: `REG_RB_${ts}`,
    seatCapacity: 4,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  const boardedPassenger = await User.create({
    fullName: `Boarded Passenger ${ts}`,
    email: `boarded_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const unboardedPassenger = await User.create({
    fullName: `Unboarded Passenger ${ts}`,
    email: `unboarded_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  // 2. Create Ongoing Ride
  const ride = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: 'Campus Center', location: { type: 'Point', coordinates: [77.2, 28.6] } },
    destination: { address: 'Metro Station', location: { type: 'Point', coordinates: [77.21, 28.61] } },
    departureTime: new Date(Date.now() - 15 * 60 * 1000),
    availableSeats: 4,
    bookedSeats: 2,
    pricePerSeat: 50,
    rideStatus: RideStatus.ONGOING,
    estimatedDistance: 8,
  });

  // 3. Create Boarded Booking (ONGOING) & Unboarded Booking (CONFIRMED)
  const boardedBooking = await Booking.create({
    rideId: ride._id,
    passengerId: boardedPassenger._id,
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    seatsBooked: 1,
    bookingStatus: BookingStatus.ONGOING,
    otpVerified: true,
    boardedAt: new Date(),
  });

  const unboardedBooking = await Booking.create({
    rideId: ride._id,
    passengerId: unboardedPassenger._id,
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    seatsBooked: 1,
    bookingStatus: BookingStatus.CONFIRMED,
    otpVerified: false,
  });

  console.log('📌 Fixtures Initialized:');
  console.log(`   Ride ID: ${ride._id} (Status: ${ride.rideStatus})`);
  console.log(`   Boarded Booking ID: ${boardedBooking._id} (Status: ${boardedBooking.bookingStatus})`);
  console.log(`   Unboarded Booking ID: ${unboardedBooking._id} (Status: ${unboardedBooking.bookingStatus})`);

  // 4. Inject Failure into Notification.create
  const originalNotificationCreate = Notification.create.bind(Notification);
  let failureInjected = true;

  (Notification as any).create = function (...args: any[]) {
    if (failureInjected) {
      throw new Error('INJECTED_NOTIFICATION_TRANSACTION_FAILURE');
    }
    return originalNotificationCreate(...args);
  };

  console.log('\n⚡ INJECTING FAILURE: Notification.create throws INJECTED_NOTIFICATION_TRANSACTION_FAILURE');

  let completionFailedWithInjectedError = false;
  try {
    await RideExecutionService.completeRide(driverUser._id.toString(), ride._id.toString());
  } catch (err: any) {
    if (err.message.includes('INJECTED_NOTIFICATION_TRANSACTION_FAILURE')) {
      completionFailedWithInjectedError = true;
      console.log('  ✅ Caught expected injected Notification failure!');
    } else {
      console.error('  ❌ Caught unexpected error:', err);
    }
  }

  // 5. Verify FULL Transaction Rollback
  const rbRide = await Ride.findById(ride._id);
  const rbBoarded = await Booking.findById(boardedBooking._id);
  const rbUnboarded = await Booking.findById(unboardedBooking._id);
  const rbGreenPoints = await GreenPoints.find({ rideId: ride._id });
  const rbCarbon = await CarbonSaving.find({ rideId: ride._id });
  const rbNotices = await Notification.find({ userId: boardedPassenger._id });

  console.log('\n🔍 VERIFYING FULL TRANSACTION ROLLBACK STATE:');
  console.log(`   - Ride Status (Expected: ongoing): ${rbRide?.rideStatus}`);
  console.log(`   - Boarded Booking Status (Expected: ongoing): ${rbBoarded?.bookingStatus}`);
  console.log(`   - Unboarded Booking Status (Expected: confirmed): ${rbUnboarded?.bookingStatus}`);
  console.log(`   - Green Points Records (Expected: 0): ${rbGreenPoints.length}`);
  console.log(`   - Carbon Saving Records (Expected: 0): ${rbCarbon.length}`);
  console.log(`   - Passenger Notifications (Expected: 0): ${rbNotices.length}`);

  const rollbackSuccessful =
    completionFailedWithInjectedError &&
    rbRide?.rideStatus === RideStatus.ONGOING &&
    rbBoarded?.bookingStatus === BookingStatus.ONGOING &&
    rbUnboarded?.bookingStatus === BookingStatus.CONFIRMED &&
    rbGreenPoints.length === 0 &&
    rbCarbon.length === 0 &&
    rbNotices.length === 0;

  if (rollbackSuccessful) {
    console.log('\n  ✅ ROLLBACK VERIFICATION PASSED: Database state was 100% restored upon transaction failure!');
  } else {
    console.error('\n  ❌ ROLLBACK VERIFICATION FAILED: Partial mutation detected!');
    await mongoose.disconnect();
    process.exit(1);
  }

  // 6. Remove Failure Injection & Retry Completion
  console.log('\n🛠️ REMOVING FAILURE INJECTION & RETRYING COMPLETION...');
  failureInjected = false;

  const retryResult = await RideExecutionService.completeRide(driverUser._id.toString(), ride._id.toString());

  const finalRide = await Ride.findById(ride._id);
  const finalBoarded = await Booking.findById(boardedBooking._id);
  const finalUnboarded = await Booking.findById(unboardedBooking._id);
  const finalGreenPointsPass = await GreenPoints.find({ userId: boardedPassenger._id, rideId: ride._id });
  const finalGreenPointsDriver = await GreenPoints.find({ userId: driverUser._id, rideId: ride._id });
  const finalCarbon = await CarbonSaving.find({ userId: boardedPassenger._id, rideId: ride._id });
  const finalNotices = await Notification.find({ userId: boardedPassenger._id });

  console.log('\n🔍 VERIFYING RETRY COMPLETION STATE:');
  console.log(`   - Ride Status (Expected: completed): ${finalRide?.rideStatus}`);
  console.log(`   - Boarded Booking Status (Expected: completed): ${finalBoarded?.bookingStatus}`);
  console.log(`   - Unboarded Booking Status (Expected: no_show): ${finalUnboarded?.bookingStatus}`);
  console.log(`   - Passenger Green Points (Expected: 1): ${finalGreenPointsPass.length}`);
  console.log(`   - Driver Green Points (Expected: 1): ${finalGreenPointsDriver.length}`);
  console.log(`   - Carbon Saving Records (Expected: 1): ${finalCarbon.length}`);
  console.log(`   - Notifications Created (Expected: 1+): ${finalNotices.length}`);

  const retrySuccessful =
    finalRide?.rideStatus === RideStatus.COMPLETED &&
    finalBoarded?.bookingStatus === BookingStatus.COMPLETED &&
    finalUnboarded?.bookingStatus === BookingStatus.NO_SHOW &&
    finalGreenPointsPass.length === 1 &&
    finalGreenPointsDriver.length === 1 &&
    finalCarbon.length === 1 &&
    finalNotices.length > 0;

  if (retrySuccessful) {
    console.log('\n  ✅ RETRY COMPLETION PASSED: Completion succeeded with exact single rewards and notifications!');
  } else {
    console.error('\n  ❌ RETRY COMPLETION FAILED!');
    await mongoose.disconnect();
    process.exit(1);
  }

  console.log('\n========================================================================');
  console.log('PHASE 3D NOTIFICATION TRANSACTION ROLLBACK FOLLOW-UP: ALL CHECKS PASSED');
  console.log('========================================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

runNotificationRollbackTest();
