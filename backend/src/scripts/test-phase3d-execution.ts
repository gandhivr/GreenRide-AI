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
import { RatingReview } from '../models/ratingReview.model.js';
import { GreenPoints } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { BOARDING_CONFIG } from '../config/boarding.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

let driverUser: any;
let driverProfile: any;
let passengerUserA: any;
let passengerUserB: any;
let vehicle: any;

async function setupTestData() {
  const timestamp = Date.now();

  // Create Verified Driver
  driverUser = await User.create({
    fullName: `Test Driver 3D ${timestamp}`,
    email: `driver3d_${timestamp}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    drivingLicenseNumber: `DL3D${timestamp}`,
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
    registrationNumber: `REG3D${timestamp}`,
    seatCapacity: 4,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  // Create Passengers
  passengerUserA = await User.create({
    fullName: `Passenger A 3D ${timestamp}`,
    email: `passA3d_${timestamp}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  passengerUserB = await User.create({
    fullName: `Passenger B 3D ${timestamp}`,
    email: `passB3d_${timestamp}@campus.edu`,
    password: 'hashed_password_123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });
}

async function runPhase3DTests() {
  console.log('\n============================================================');
  console.log('STARTING GREENRIDE PHASE 3D EXECUTION & VERIFICATION SUITE');
  console.log('============================================================\n');

  await connectDB();
  await setupTestData();

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`);
      failed++;
    }
  }

  try {
    // ----------------------------------------------------------------------
    // TEST 1: Ride Start Window Policy & IDOR Protections
    // ----------------------------------------------------------------------
    console.log('\n[TEST GROUP 1] Ride Start Policy & Authorization');

    const tooEarlyRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Campus Gate 1', location: { type: 'Point', coordinates: [77.209, 28.6139] } },
      destination: { address: 'Tech Park North', location: { type: 'Point', coordinates: [77.219, 28.6239] } },
      departureTime: new Date(Date.now() + 60 * 60 * 1000), // 60 mins in future (>30 min window)
      availableSeats: 4,
      bookedSeats: 0,
      pricePerSeat: 50,
      rideStatus: RideStatus.SCHEDULED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 12,
    });

    const validWindowRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Campus Gate 1', location: { type: 'Point', coordinates: [77.209, 28.6139] } },
      destination: { address: 'Tech Park North', location: { type: 'Point', coordinates: [77.219, 28.6239] } },
      departureTime: new Date(Date.now() + 15 * 60 * 1000), // 15 mins in future (inside 30 min window)
      availableSeats: 4,
      bookedSeats: 0,
      pricePerSeat: 50,
      rideStatus: RideStatus.SCHEDULED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 12,
    });

    // Case A: Passenger tries to start ride -> Expect Failure (403)
    try {
      await RideExecutionService.startRide(passengerUserA._id.toString(), validWindowRide._id.toString());
      assert(false, 'Passenger should not be able to start ride');
    } catch (e: any) {
      assert(e.statusCode === 403, 'Passenger starting ride rejected with HTTP 403');
    }

    // Case B: Driver tries to start too early (>30 min before departure) -> Expect Failure (400)
    try {
      await RideExecutionService.startRide(driverUser._id.toString(), tooEarlyRide._id.toString());
      assert(false, 'Too early start should fail');
    } catch (e: any) {
      assert(e.statusCode === 400, 'Too early start rejected with HTTP 400');
    }

    // Case C: Driver starts ride inside valid window (15m before departure) -> Success
    const startedRide = await RideExecutionService.startRide(driverUser._id.toString(), validWindowRide._id.toString());
    assert(startedRide.rideStatus === RideStatus.ONGOING, 'Ride status transitioned to ONGOING');

    // Case D: Repeated start call -> Expect Failure (400)
    try {
      await RideExecutionService.startRide(driverUser._id.toString(), validWindowRide._id.toString());
      assert(false, 'Repeated start should fail');
    } catch (e: any) {
      assert(e.statusCode === 400, 'Repeated ride start rejected with HTTP 400');
    }

    // ----------------------------------------------------------------------
    // TEST GROUP 2: Boarding OTP Cryptography & Verification
    // ----------------------------------------------------------------------
    console.log('\n[TEST GROUP 2] Cryptographic Boarding OTP Security');

    const ride2 = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Hostel Block B', location: { type: 'Point', coordinates: [77.209, 28.6139] } },
      destination: { address: 'Library Annex', location: { type: 'Point', coordinates: [77.219, 28.6239] } },
      departureTime: new Date(Date.now() + 30 * 60 * 1000),
      availableSeats: 4,
      bookedSeats: 2,
      pricePerSeat: 40,
      rideStatus: RideStatus.SCHEDULED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 8,
    });

    const bookingA = await Booking.create({
      rideId: ride2._id,
      passengerId: passengerUserA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    const bookingB = await Booking.create({
      rideId: ride2._id,
      passengerId: passengerUserB._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    // Case A: Passenger B attempting to get Passenger A boarding code -> 404/403
    try {
      await RideExecutionService.generateBoardingOTP(passengerUserB._id.toString(), bookingA._id.toString());
      assert(false, 'Passenger B should not get Passenger A boarding credential');
    } catch (e: any) {
      assert(e.statusCode === 404 || e.statusCode === 403, 'IDOR OTP credential access rejected with 404/403');
    }

    // Case B: Passenger A generates OTP -> Returns 6-digit numeric string
    const otpResA = await RideExecutionService.generateBoardingOTP(passengerUserA._id.toString(), bookingA._id.toString());
    assert(typeof otpResA.otp === 'string' && otpResA.otp.length === 6 && /^\d{6}$/.test(otpResA.otp), 'Plaintext 6-digit numeric OTP generated');

    // Verify DB stores ONLY SHA-256 HMAC hash, NOT plaintext
    const dbBookingA = await Booking.findById(bookingA._id).select('+rideOTPHash +rideOTP');
    assert(!dbBookingA?.rideOTP, 'Plaintext rideOTP is NOT stored in DB');
    assert(!!dbBookingA?.rideOTPHash, 'SHA-256 HMAC hash stored in rideOTPHash');

    // Case C: Cooldown Rate Limiting (<60 seconds)
    try {
      await RideExecutionService.generateBoardingOTP(passengerUserA._id.toString(), bookingA._id.toString());
      assert(false, 'Regeneration during cooldown should fail');
    } catch (e: any) {
      assert(e.statusCode === 429, 'OTP regeneration cooldown enforced with HTTP 429');
    }

    // Case D: Driver verifies Wrong OTP -> 400 + attempt counter incremented
    try {
      await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookingA._id.toString(), '000000');
      assert(false, 'Wrong OTP should fail verification');
    } catch (e: any) {
      assert(e.statusCode === 400, 'Wrong OTP verification rejected with HTTP 400');
    }
    const failedBooking = await Booking.findById(bookingA._id);
    assert(failedBooking?.otpFailedAttempts === 1, 'Failed OTP attempt counter incremented to 1');

    // Case E: Driver verifies Correct OTP -> Success, otpVerified = true, bookingStatus = ONGOING
    const verifiedBooking = await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookingA._id.toString(), otpResA.otp);
    assert(verifiedBooking.otpVerified === true, 'Passenger boarding marked otpVerified = true');
    assert(verifiedBooking.bookingStatus === BookingStatus.ONGOING, 'Booking status updated to ONGOING');

    const consumedBooking = await Booking.findById(bookingA._id).select('+rideOTPHash');
    assert(!consumedBooking?.rideOTPHash, 'Boarding OTP hash cleared after single-use consumption');

    // Case F: Reuse consumed OTP -> 400
    try {
      await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookingA._id.toString(), otpResA.otp);
      assert(false, 'Consumed OTP reuse should fail');
    } catch (e: any) {
      assert(e.statusCode === 400, 'Consumed OTP reuse rejected with HTTP 400');
    }

    // ----------------------------------------------------------------------
    // TEST GROUP 3: Safe Passenger & Driver Cancellation + Concurrency
    // ----------------------------------------------------------------------
    console.log('\n[TEST GROUP 3] Cancellation Policy, Exactly-Once Seat Restoration & Concurrency');

    const rideCancel = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Campus West', location: { type: 'Point', coordinates: [77.209, 28.6139] } },
      destination: { address: 'City Station', location: { type: 'Point', coordinates: [77.219, 28.6239] } },
      departureTime: new Date(Date.now() + 60 * 60 * 1000), // 1 hr in future (valid cancellation window)
      availableSeats: 4,
      bookedSeats: 2,
      pricePerSeat: 60,
      rideStatus: RideStatus.SCHEDULED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 15,
    });

    const bookingCancel = await Booking.create({
      rideId: rideCancel._id,
      passengerId: passengerUserA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 2,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    // Case A: Passenger cancels booking -> Seats restored from 2 to 0
    const cancelledBooking = await RideExecutionService.cancelPassengerBooking(passengerUserA._id.toString(), bookingCancel._id.toString(), 'Change of plans');
    assert(cancelledBooking.bookingStatus === BookingStatus.CANCELLED, 'Booking status updated to CANCELLED');

    const rideAfterCancel = await Ride.findById(rideCancel._id);
    assert(rideAfterCancel?.bookedSeats === 0, 'Ride bookedSeats restored exactly once (2 -> 0)');

    // Case B: Retrying same cancellation -> Rejected, seats NOT restored twice
    try {
      await RideExecutionService.cancelPassengerBooking(passengerUserA._id.toString(), bookingCancel._id.toString());
      assert(false, 'Repeated cancellation should fail');
    } catch (e: any) {
      assert(e.statusCode === 400, 'Repeated cancellation rejected cleanly');
    }
    const rideAfterRepeat = await Ride.findById(rideCancel._id);
    assert(rideAfterRepeat?.bookedSeats === 0, 'Seat count remained 0 (no negative seats)');

    // Case C: Parallel Concurrency Race Test (Driver Cancel vs Passenger Cancel)
    const rideRace = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'South Campus', location: { type: 'Point', coordinates: [77.209, 28.6139] } },
      destination: { address: 'Airport T3', location: { type: 'Point', coordinates: [77.219, 28.6239] } },
      departureTime: new Date(Date.now() + 45 * 60 * 1000),
      availableSeats: 4,
      bookedSeats: 1,
      pricePerSeat: 100,
      rideStatus: RideStatus.SCHEDULED,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 25,
    });

    const bookingRace = await Booking.create({
      rideId: rideRace._id,
      passengerId: passengerUserB._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    await Promise.allSettled([
      RideExecutionService.cancelDriverRide(driverUser._id.toString(), rideRace._id.toString()),
      RideExecutionService.cancelPassengerBooking(passengerUserB._id.toString(), bookingRace._id.toString()),
    ]);

    const finalRideRace = await Ride.findById(rideRace._id);
    const finalBookingRace = await Booking.findById(bookingRace._id);
    assert(finalRideRace?.rideStatus === RideStatus.CANCELLED, 'Ride status consistently CANCELLED after parallel race');
    assert(finalBookingRace?.bookingStatus === BookingStatus.CANCELLED, 'Booking status consistently CANCELLED after parallel race');
    assert(finalRideRace?.bookedSeats === 0, 'Seat count consistent at 0 after parallel cancellation race');

    // ----------------------------------------------------------------------
    // TEST GROUP 4: Ride Completion, Ratings & Reward Idempotency
    // ----------------------------------------------------------------------
    console.log('\n[TEST GROUP 4] Ride Completion, Green Points & Rating Idempotency');

    const rideComp = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'North Campus', location: { type: 'Point', coordinates: [77.209, 28.6139] } },
      destination: { address: 'Cyber City', location: { type: 'Point', coordinates: [77.219, 28.6239] } },
      departureTime: new Date(Date.now() - 10 * 60 * 1000), // Started 10 mins ago
      availableSeats: 4,
      bookedSeats: 2,
      pricePerSeat: 70,
      rideStatus: RideStatus.ONGOING,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 10,
    });

    // Boarded Passenger A
    const bookingCompA = await Booking.create({
      rideId: rideComp._id,
      passengerId: passengerUserA._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.ONGOING,
      otpVerified: true,
    });

    // Unboarded Passenger B (NO_SHOW)
    const bookingCompB = await Booking.create({
      rideId: rideComp._id,
      passengerId: passengerUserB._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      seatsBooked: 1,
      bookingStatus: BookingStatus.CONFIRMED,
      otpVerified: false,
    });

    // Driver Completes Ride
    const compResult = await RideExecutionService.completeRide(driverUser._id.toString(), rideComp._id.toString());
    assert(compResult.ride.rideStatus === RideStatus.COMPLETED, 'Ride status transitioned to COMPLETED');
    assert(compResult.completedBookingsCount === 1, 'Exactly 1 boarded passenger completed');

    const updatedCompA = await Booking.findById(bookingCompA._id);
    const updatedCompB = await Booking.findById(bookingCompB._id);
    assert(updatedCompA?.bookingStatus === BookingStatus.COMPLETED, 'Boarded passenger booking transitioned to COMPLETED');
    assert(updatedCompB?.bookingStatus === BookingStatus.NO_SHOW, 'Unboarded passenger booking transitioned to NO_SHOW');

    // Check Green Points & Carbon Savings Issued
    const passengerPts = await GreenPoints.find({ userId: passengerUserA._id, rideId: rideComp._id });
    const passengerCarbon = await CarbonSaving.find({ userId: passengerUserA._id, rideId: rideComp._id });
    assert(passengerPts.length === 1, 'Green Points awarded once to completed passenger');
    assert(passengerCarbon.length === 1, 'Carbon saving estimate created once for completed passenger');

    // Case B: Passenger Rates Driver -> Success
    const ratingRes = await RideExecutionService.submitRating(passengerUserA._id.toString(), bookingCompA._id.toString(), 5, 'Great electric ride!');
    assert(ratingRes.rating === 5, '5-star rating submitted successfully');

    // Case C: Duplicate Rating -> Rejected by Unique Compound Index
    try {
      await RideExecutionService.submitRating(passengerUserA._id.toString(), bookingCompA._id.toString(), 4, 'Second rating attempt');
      assert(false, 'Duplicate rating should fail');
    } catch (e: any) {
      assert(e.statusCode === 400, 'Duplicate rating submission rejected with HTTP 400');
    }

  } catch (error: any) {
    console.error('UNHANDLED TEST EXCEPTION:', error);
    failed++;
  } finally {
    console.log('\n============================================================');
    console.log(`PHASE 3D TEST SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    await mongoose.disconnect();
    process.exit(failed > 0 ? 1 : 0);
  }
}

runPhase3DTests();
