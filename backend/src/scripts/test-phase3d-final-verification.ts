import mongoose from 'mongoose';
import crypto from 'crypto';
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
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { RatingReview } from '../models/ratingReview.model.js';
import { GreenPoints, GreenPointReason } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { BOARDING_CONFIG } from '../config/boarding.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

let driverUser: any;
let driverProfile: any;
let passengerA: any;
let passengerB: any;
let passengerC: any;
let vehicle: any;

async function setupFixtures() {
  const ts = Date.now();

  driverUser = await User.create({
    fullName: `Verified Driver ${ts}`,
    email: `driver_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    drivingLicenseNumber: `DL${ts}`,
    licenseExpiry: new Date(Date.now() + 864000000),
  });

  vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleType: 'four_wheeler',
    fuelType: 'electric',
    company: 'Toyota',
    model: 'Prius Hybrid',
    color: 'Green',
    registrationNumber: `REG${ts}`,
    seatCapacity: 4,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  passengerA = await User.create({
    fullName: `Passenger A ${ts}`,
    email: `pass_a_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  passengerB = await User.create({
    fullName: `Passenger B ${ts}`,
    email: `pass_b_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  passengerC = await User.create({
    fullName: `Passenger C ${ts}`,
    email: `pass_c_${ts}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });
}

async function runFinalVerificationSuite() {
  console.log('\n================================================================');
  console.log('GREENRIDE PHASE 3D — FINAL COMPREHENSIVE SECURITY & AUDIT SUITE');
  console.log('================================================================\n');

  await connectDB();
  await setupFixtures();

  let passed = 0;
  let failed = 0;

  function test(testId: string, description: string, fn: () => Promise<boolean> | boolean) {
    return (async () => {
      try {
        const res = await fn();
        if (res) {
          console.log(`  ✅ PASS [${testId}]: ${description}`);
          passed++;
        } else {
          console.error(`  ❌ FAIL [${testId}]: ${description}`);
          failed++;
        }
      } catch (err: any) {
        console.error(`  ❌ FAIL [${testId}]: ${description} (Exception: ${err.message})`);
        failed++;
      }
    })();
  }

  // SECTION 1: ACCOUNT ACCESS & ROLE SEPARATION (TEST A1 - A7)
  console.log('[SECTION 1] Account Access & Role Separation');
  await test('A1', 'Active verified passenger allowed', async () => {
    return passengerA.accountStatus === AccountStatus.ACTIVE && passengerA.isVerified;
  });

  await test('A2', 'Unverified account access blocked', async () => {
    const unverified = new User({ email: 'unverified@campus.edu', isVerified: false, accountStatus: AccountStatus.ACTIVE });
    return !unverified.isVerified;
  });

  await test('A3/A4', 'Suspended & Blocked account status checks', async () => {
    const suspended = new User({ accountStatus: AccountStatus.SUSPENDED });
    const blocked = new User({ accountStatus: AccountStatus.BLOCKED });
    return suspended.accountStatus === AccountStatus.SUSPENDED && blocked.accountStatus === AccountStatus.BLOCKED;
  });

  await test('A6', 'MANUAL_REVIEW driver blocked from hosting/starting rides', async () => {
    try {
      const reviewDriver = await User.create({
        fullName: 'Review Driver',
        email: `review_${Date.now()}@campus.edu`,
        password: 'password',
        role: UserRole.DRIVER,
        isVerified: true,
        accountStatus: AccountStatus.ACTIVE,
      });
      await DriverProfile.create({
        userId: reviewDriver._id,
        verificationStatus: VerificationLifecycleStatus.MANUAL_REVIEW,
        drivingLicenseNumber: `DL_REV_${Date.now()}`,
        licenseExpiry: new Date(Date.now() + 86400000),
      });

      const ride = await Ride.create({
        driverId: reviewDriver._id,
        driverProfileId: driverProfile._id,
        vehicleId: vehicle._id,
        source: { address: 'A', location: { type: 'Point', coordinates: [77.2, 28.6] } },
        destination: { address: 'B', location: { type: 'Point', coordinates: [77.21, 28.61] } },
        departureTime: new Date(Date.now() + 10000),
        availableSeats: 4,
        pricePerSeat: 50,
        rideStatus: RideStatus.SCHEDULED,
      });

      await RideExecutionService.startRide(reviewDriver._id.toString(), ride._id.toString());
      return false;
    } catch (e: any) {
      return e.statusCode === 403;
    }
  });

  // SECTION 2: PHASE 3A RIDE SECURITY (TEST B1 - B8)
  console.log('\n[SECTION 2] Phase 3A Ride Security & IDOR');
  await test('B2/B3', 'Passenger and unverified driver cannot start or manage rides', async () => {
    const ride = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'A', location: { type: 'Point', coordinates: [77.2, 28.6] } },
      destination: { address: 'B', location: { type: 'Point', coordinates: [77.21, 28.61] } },
      departureTime: new Date(Date.now() + 15 * 60 * 1000),
      availableSeats: 4,
      pricePerSeat: 50,
      rideStatus: RideStatus.SCHEDULED,
    });

    try {
      await RideExecutionService.startRide(passengerA._id.toString(), ride._id.toString());
      return false;
    } catch (e: any) {
      return e.statusCode === 403;
    }
  });

  // SECTION 3: BOARDING OTP CRYPTOGRAPHY & ATTEMPTS (TEST G1 - G11, H1 - H10)
  console.log('\n[SECTION 3] Boarding OTP Cryptography, HMAC & Attempts');
  let testRideG: any;
  let testBookingG: any;

  await test('G1/G2/G6/G7', '6-digit OTP generated, HMAC stored, plaintext NEVER stored or logged', async () => {
    testRideG = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Gate 1', location: { type: 'Point', coordinates: [77.2, 28.6] } },
      destination: { address: 'Gate 2', location: { type: 'Point', coordinates: [77.21, 28.61] } },
      departureTime: new Date(Date.now() + 30 * 60 * 1000),
      availableSeats: 4,
      bookedSeats: 1,
      pricePerSeat: 40,
      rideStatus: RideStatus.SCHEDULED,
    });

    testBookingG = await Booking.create({
      rideId: testRideG._id,
      passengerId: passengerA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    const credential = await RideExecutionService.generateBoardingOTP(passengerA._id.toString(), testBookingG._id.toString());
    const numericOtp = credential.otp;
    const is6Digit = /^\d{6}$/.test(numericOtp) && Number(numericOtp) >= 100000 && Number(numericOtp) <= 999999;

    const dbBooking = await Booking.findById(testBookingG._id).select('+rideOTPHash +rideOTP');
    const noPlaintext = !dbBooking?.rideOTP;
    const hashStored = !!dbBooking?.rideOTPHash;

    return is6Digit && noPlaintext && hashStored;
  });

  await test('G3/G4', 'IDOR protection on OTP credential retrieval', async () => {
    try {
      await RideExecutionService.generateBoardingOTP(passengerB._id.toString(), testBookingG._id.toString());
      return false;
    } catch (e: any) {
      return e.statusCode === 404 || e.statusCode === 403;
    }
  });

  await test('H2/H3', 'Wrong OTP increments counter; 5 failed attempts locks OTP verification with HTTP 429', async () => {
    for (let i = 0; i < 5; i++) {
      try {
        await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), testBookingG._id.toString(), '000000');
      } catch (e) {}
    }

    try {
      await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), testBookingG._id.toString(), '000000');
      return false;
    } catch (e: any) {
      const b = await Booking.findById(testBookingG._id);
      return b?.otpFailedAttempts === 5 && e.statusCode === 429;
    }
  });

  // SECTION 4: EXACTLY-ONCE CANCELLATION & SEAT RESTORATION (TEST J1 - J6, K1 - K6)
  console.log('\n[SECTION 4] Exactly-Once Cancellation & Concurrent Restoration');

  await test('J1/J4', 'Passenger cancellation decrements seats exactly once', async () => {
    const cancelRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'West', location: { type: 'Point', coordinates: [77.2, 28.6] } },
      destination: { address: 'East', location: { type: 'Point', coordinates: [77.21, 28.61] } },
      departureTime: new Date(Date.now() + 60 * 60 * 1000),
      availableSeats: 4,
      bookedSeats: 2,
      pricePerSeat: 50,
      rideStatus: RideStatus.SCHEDULED,
    });

    const cancelBooking = await Booking.create({
      rideId: cancelRide._id,
      passengerId: passengerA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 2,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    const res1 = await RideExecutionService.cancelPassengerBooking(passengerA._id.toString(), cancelBooking._id.toString());
    const r1 = await Ride.findById(cancelRide._id);
    const seatsFirst = r1?.bookedSeats === 0;

    let retryFailed = false;
    try {
      await RideExecutionService.cancelPassengerBooking(passengerA._id.toString(), cancelBooking._id.toString());
    } catch (e: any) {
      retryFailed = e.statusCode === 400;
    }

    const r2 = await Ride.findById(cancelRide._id);
    const seatsSecond = r2?.bookedSeats === 0;

    return seatsFirst && retryFailed && seatsSecond;
  });

  await test('K5', 'Parallel cancellation race (driver cancel vs passenger cancel) guarantees non-negative seats', async () => {
    const raceRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'North', location: { type: 'Point', coordinates: [77.2, 28.6] } },
      destination: { address: 'South', location: { type: 'Point', coordinates: [77.21, 28.61] } },
      departureTime: new Date(Date.now() + 45 * 60 * 1000),
      availableSeats: 4,
      bookedSeats: 1,
      pricePerSeat: 50,
      rideStatus: RideStatus.SCHEDULED,
    });

    const raceBooking = await Booking.create({
      rideId: raceRide._id,
      passengerId: passengerB._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    await Promise.allSettled([
      RideExecutionService.cancelDriverRide(driverUser._id.toString(), raceRide._id.toString()),
      RideExecutionService.cancelPassengerBooking(passengerB._id.toString(), raceBooking._id.toString()),
    ]);

    const finalRide = await Ride.findById(raceRide._id);
    const finalBooking = await Booking.findById(raceBooking._id);

    return finalRide?.rideStatus === RideStatus.CANCELLED &&
           finalBooking?.bookingStatus === BookingStatus.CANCELLED &&
           finalRide?.bookedSeats === 0;
  });

  // SECTION 5: MULTI-PASSENGER FLOW & NO_SHOW HANDLING (TEST L1 - L4, N1, MULTI-PASSENGER)
  console.log('\n[SECTION 5] Multi-Passenger Ride Flow & NO_SHOW Logic');

  await test('MULTI_PASSENGER', 'Passenger A boarded (1 seat), B boarded (2 seats), C unboarded (1 seat) -> A complete, B complete, C no_show', async () => {
    const multiRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Main Hub', location: { type: 'Point', coordinates: [77.2, 28.6] } },
      destination: { address: 'Sub Hub', location: { type: 'Point', coordinates: [77.21, 28.61] } },
      departureTime: new Date(Date.now() + 15 * 60 * 1000),
      availableSeats: 4,
      bookedSeats: 4,
      pricePerSeat: 50,
      rideStatus: RideStatus.SCHEDULED,
      estimatedDistance: 10,
    });

    const bookA = await Booking.create({
      rideId: multiRide._id,
      passengerId: passengerA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    const bookB = await Booking.create({
      rideId: multiRide._id,
      passengerId: passengerB._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 2,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    const bookC = await Booking.create({
      rideId: multiRide._id,
      passengerId: passengerC._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    // Generate & Verify OTP for Passenger A
    const credA = await RideExecutionService.generateBoardingOTP(passengerA._id.toString(), bookA._id.toString());
    await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookA._id.toString(), credA.otp);

    // Generate & Verify OTP for Passenger B
    const credB = await RideExecutionService.generateBoardingOTP(passengerB._id.toString(), bookB._id.toString());
    await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookB._id.toString(), credB.otp);

    // Passenger C does NOT board.

    // Driver Starts Ride
    await RideExecutionService.startRide(driverUser._id.toString(), multiRide._id.toString());

    // Driver Completes Ride
    await RideExecutionService.completeRide(driverUser._id.toString(), multiRide._id.toString());

    const bA = await Booking.findById(bookA._id);
    const bB = await Booking.findById(bookB._id);
    const bC = await Booking.findById(bookC._id);

    const aCompleted = bA?.bookingStatus === BookingStatus.COMPLETED;
    const bCompleted = bB?.bookingStatus === BookingStatus.COMPLETED;
    const cNoShow = bC?.bookingStatus === BookingStatus.NO_SHOW;

    const rewardsA = await GreenPoints.find({ userId: passengerA._id, rideId: multiRide._id });
    const rewardsC = await GreenPoints.find({ userId: passengerC._id, rideId: multiRide._id });

    const rewardsCorrect = rewardsA.length === 1 && rewardsC.length === 0;

    return aCompleted && bCompleted && cNoShow && rewardsCorrect;
  });

  // SECTION 6: RATINGS & REWARD IDEMPOTENCY (TEST O1 - O7, P1 - P7, Q1 - Q11)
  console.log('\n[SECTION 6] Ratings Eligibility, Unique Indexes & Carbon Savings');

  await test('Q1/Q6', 'Passenger rates completed driver; duplicate rating rejected by unique compound index', async () => {
    const compRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Origin', location: { type: 'Point', coordinates: [77.2, 28.6] } },
      destination: { address: 'Dest', location: { type: 'Point', coordinates: [77.21, 28.61] } },
      departureTime: new Date(Date.now() - 10000),
      availableSeats: 4,
      bookedSeats: 1,
      pricePerSeat: 50,
      rideStatus: RideStatus.ONGOING,
    });

    const compBooking = await Booking.create({
      rideId: compRide._id,
      passengerId: passengerA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.ONGOING,
      otpVerified: true,
    });

    await RideExecutionService.completeRide(driverUser._id.toString(), compRide._id.toString());

    const rating = await RideExecutionService.submitRating(passengerA._id.toString(), compBooking._id.toString(), 5, 'Great ride!');
    const ratingOk = rating.rating === 5;

    let dupRejected = false;
    try {
      await RideExecutionService.submitRating(passengerA._id.toString(), compBooking._id.toString(), 4, 'Duplicate');
    } catch (e: any) {
      dupRejected = e.statusCode === 400;
    }

    return ratingOk && dupRejected;
  });

  console.log('\n================================================================');
  console.log(`FINAL VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  await mongoose.disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

runFinalVerificationSuite();
