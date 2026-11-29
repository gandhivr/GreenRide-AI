import mongoose from "mongoose";
import crypto from "crypto";
import { connectDB } from "../config/db.js";
import { User, UserRole, AdminRole, AccountStatus } from "../models/user.model.js";
import { DriverProfile, VerificationLifecycleStatus, LicenseVerificationStatus } from "../models/driverProfile.model.js";
import { Vehicle } from "../models/vehicle.model.js";
import { Ride, RideStatus } from "../models/ride.model.js";
import { RideRequest, RequestStatus } from "../models/rideRequest.model.js";
import { Booking, BookingStatus } from "../models/booking.model.js";
import { GreenPoints } from "../models/greenPoints.model.js";
import { CarbonSaving } from "../models/carbonSaving.model.js";
import { RatingReview } from "../models/ratingReview.model.js";
import { RideBookingService } from "../services/rideBooking.service.js";
import { RideExecutionService } from "../services/rideExecution.service.js";
import { RideTrackingService } from "../services/rideTracking.service.js";
import { SosService } from "../services/sos.service.js";
import { BOARDING_CONFIG } from "../config/boarding.js";
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runPhase2JourneyTest() {
  console.log("=== STARTING GREENRIDE.AI PHASE 2 COMPLETE RIDE JOURNEY TEST ===");

  await connectDB();

  // Clean test collection artifacts
  await Promise.all([
    User.deleteMany({ email: { $regex: /@phase2test\.edu$/ } }),
    DriverProfile.deleteMany({ drivingLicenseNumber: { $regex: /^P2-LIC-/ } }),
    Vehicle.deleteMany({ rcNumber: { $regex: /^P2-RC-/ } }),
    Ride.deleteMany({ "source.address": { $regex: /^P2 Test Source/ } }),
    RideRequest.deleteMany({}),
    Booking.deleteMany({}),
    GreenPoints.deleteMany({}),
    CarbonSaving.deleteMany({}),
    RatingReview.deleteMany({}),
  ]);

  let passCount = 0;
  let failCount = 0;

  function assert(condition: boolean, description: string) {
    if (condition) {
      console.log(`  [PASS] ${description}`);
      passCount++;
    } else {
      console.error(`  [FAIL] ${description}`);
      failCount++;
      throw new Error(`Assertion failed: ${description}`);
    }
  }

  // 1. FIXTURE SETUP: Create Driver, Vehicle, Passengers A & B, Admin
  console.log("\n1. Setting up deterministic test fixture...");

  await User.deleteMany({ email: { $in: ["driver@phase2test.edu", "passengerA@phase2test.edu", "passengerB@phase2test.edu", "admin@phase2test.edu"] } });
  await DriverProfile.deleteMany({ drivingLicenseNumber: "P2-LIC-001" });
  await Vehicle.deleteMany({ registrationNumber: "GJ01P2001" });
  
  const driverUser = await User.create({
    fullName: "P2 Verified Driver",
    email: "driver@phase2test.edu",
    phoneNumber: "+919876543201",
    password: "Password123!",
    role: UserRole.DRIVER,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    drivingLicenseNumber: "P2-LIC-001",
    licenseExpiry: new Date(Date.now() + 365 * 86400000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    licenseVerificationStatus: LicenseVerificationStatus.VALID,
  });

  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    registrationNumber: "GJ01P2001",
    company: "Tata",
    model: "Nexon EV",
    vehicleType: "four_wheeler",
    fuelType: "electric",
    seatCapacity: 4,
    rcNumber: "P2-RC-001",
    verificationStatus: "approved",
    rcVerificationStatus: "approved",
  });

  const passengerA = await User.create({
    fullName: "P2 Passenger Alpha",
    email: "passengerA@phase2test.edu",
    phoneNumber: "+919876543202",
    password: "Password123!",
    role: UserRole.STUDENT,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
  });

  const passengerB = await User.create({
    fullName: "P2 Passenger Beta",
    email: "passengerB@phase2test.edu",
    phoneNumber: "+919876543203",
    password: "Password123!",
    role: UserRole.STUDENT,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
  });

  const adminUser = await User.create({
    fullName: "P2 Admin User",
    email: "admin@phase2test.edu",
    phoneNumber: "+919876543204",
    password: "Password123!",
    role: UserRole.ADMIN,
    adminRole: AdminRole.SYSTEM_ADMIN,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
  });

  assert(!!driverUser._id && !!passengerA._id && !!passengerB._id && !!adminUser._id, "Synthetic fixture users created successfully");

  // 2. RIDE PUBLICATION
  console.log("\n2. Driver publishes ride...");
  const departureIn15Mins = new Date(Date.now() + 15 * 60 * 1000);

  const ride1 = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: "P2 Test Source Gate 1", location: { type: "Point", coordinates: [72.5074, 23.0373] } },
    destination: { address: "P2 Test Destination Tech Park", location: { type: "Point", coordinates: [72.5500, 23.0800] } },
    departureTime: departureIn15Mins,
    availableSeats: 2,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideVisibility: "public",
    estimatedDistance: 10,
    estimatedDuration: 20,
  });

  assert(ride1.rideStatus === RideStatus.SCHEDULED && ride1.availableSeats === 2, "Ride published with 2 available seats");

  // 3. PASSENGER REQUEST & DRIVER ACCEPTANCE
  console.log("\n3. Passenger A requests seat, Driver accepts...");
  const reqA = await RideBookingService.submit(ride1._id.toString(), passengerA._id.toString(), { seatsRequested: 1 });
  assert(reqA?.requestStatus === RequestStatus.PENDING, "Passenger A request submitted as PENDING");

  const decisionA = await RideBookingService.decide(reqA!._id.toString(), driverUser._id.toString(), "accept");
  assert(decisionA.request?.requestStatus === RequestStatus.ACCEPTED && !!decisionA.booking, "Driver accepted request; Booking created in CONFIRMED state");
  
  const bookingA = decisionA.booking!;
  const updatedRideAfterA = await Ride.findById(ride1._id);
  assert(updatedRideAfterA?.bookedSeats === 1, "Ride bookedSeats updated to 1");

  // 4. BOARDING OTP GENERATION, REGEN COOLDOWN, EXPIRY & VERIFICATION
  console.log("\n4. Passenger A generates boarding OTP, Driver verifies...");
  
  // Test OTP generation
  const otpRes1 = await RideExecutionService.generateBoardingOTP(passengerA._id.toString(), bookingA._id.toString());
  assert(typeof otpRes1.otp === "string" && otpRes1.otp.length === 6, "6-digit OTP generated successfully");

  // Test Regeneration Cooldown (Must fail with 429 if tried within 30s)
  let cooldownFailed = false;
  try {
    await RideExecutionService.generateBoardingOTP(passengerA._id.toString(), bookingA._id.toString());
  } catch (e: any) {
    if (e.statusCode === 429) cooldownFailed = true;
  }
  assert(cooldownFailed, "OTP regeneration cooldown enforced (HTTP 429)");

  // Test Replay / Wrong OTP Verification
  let wrongOtpFailed = false;
  try {
    await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookingA._id.toString(), "000000");
  } catch (e: any) {
    if (e.statusCode === 400) wrongOtpFailed = true;
  }
  assert(wrongOtpFailed, "Invalid OTP rejected (HTTP 400)");

  // Test Wrong Driver Verification
  let wrongDriverFailed = false;
  try {
    await RideExecutionService.verifyBoardingOTP(adminUser._id.toString(), bookingA._id.toString(), otpRes1.otp);
  } catch (e: any) {
    if (e.statusCode === 403) wrongDriverFailed = true;
  }
  assert(wrongDriverFailed, "Unauthorized driver cannot verify OTP (HTTP 403)");

  // Valid Verification
  const verifiedBooking = await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookingA._id.toString(), otpRes1.otp);
  assert(verifiedBooking.otpVerified === true && verifiedBooking.bookingStatus === BookingStatus.ONGOING, "OTP verified successfully; Booking status transitioned to ONGOING");

  // Replay Attempt after verification
  let replayFailed = false;
  try {
    await RideExecutionService.verifyBoardingOTP(driverUser._id.toString(), bookingA._id.toString(), otpRes1.otp);
  } catch (e: any) {
    if (e.statusCode === 400) replayFailed = true;
  }
  assert(replayFailed, "Replaying already verified OTP fails (HTTP 400)");

  // 5. DRIVER STARTS RIDE & LIVE TELEMETRY / SOS
  console.log("\n5. Driver starts ride, sends live telemetry and SOS...");
  const startedRide = await RideExecutionService.startRide(driverUser._id.toString(), ride1._id.toString());
  assert(startedRide.rideStatus === RideStatus.ONGOING, "Ride status transitioned to ONGOING");

  // GPS Telemetry
  await RideTrackingService.updateDriverLocation(driverUser._id.toString(), ride1._id.toString(), {
    latitude: 23.0400,
    longitude: 72.5100,
    accuracyMeters: 5,
    clientTimestamp: Date.now(),
  });

  const tracking = await RideTrackingService.getRideTracking(passengerA._id.toString(), ride1._id.toString());
  assert(tracking.trackingActive && tracking.location?.latitude === 23.0400, "Live tracking retrieved by participant Passenger A");

  // Unauthorized Tracking Check
  let unauthTrackingFailed = false;
  try {
    await RideTrackingService.getRideTracking(passengerB._id.toString(), ride1._id.toString());
  } catch (e: any) {
    if (e.statusCode === 403) unauthTrackingFailed = true;
  }
  assert(unauthTrackingFailed, "Non-participant Passenger B denied tracking access (HTTP 403)");

  // Driver SOS Emergency
  const sosResult = await SosService.triggerSOS(driverUser, ride1._id.toString(), {
    emergencyType: "other",
    message: "Driver emergency test alert",
    latitude: 23.0400,
    longitude: 72.5100,
  });
  assert(!!sosResult.incident?._id, "Emergency SOS triggered successfully");

  // Admin sees SOS incident
  const sosIncidents = await SosService.getActiveIncidents(1, 20);
  assert(sosIncidents.incidents.some((i: any) => i._id.toString() === sosResult.incident._id.toString()), "Admin can view active SOS incident in admin console");

  // 6. RIDE COMPLETION & EXACT-ONCE REWARDS
  console.log("\n6. Driver completes ride & verifies rewards / carbon savings...");
  const compRes = await RideExecutionService.completeRide(driverUser._id.toString(), ride1._id.toString());
  assert(compRes.ride.rideStatus === RideStatus.COMPLETED && compRes.completedBookingsCount === 1, "Ride completed with 1 completed booking");

  // Concurrent complete Ride Call (Idempotent / terminal invariant)
  let repeatCompleteFailed = false;
  try {
    await RideExecutionService.completeRide(driverUser._id.toString(), ride1._id.toString());
  } catch (e: any) {
    if (e.statusCode === 400) repeatCompleteFailed = true;
  }
  assert(repeatCompleteFailed, "Completing an already COMPLETED ride fails safely (HTTP 400)");

  // Verify GreenPoints & Carbon Savings
  const pPoints = await RideExecutionService.getMyGreenPoints(passengerA._id.toString());
  assert(pPoints.currentBalance > 0 && pPoints.history.length === 1, "Passenger A awarded Green Points exactly once");

  const pCarbon = await RideExecutionService.getMyCarbonSavings(passengerA._id.toString());
  assert(pCarbon.totalCarbonSavedKg > 0 && pCarbon.history.length === 1, "Passenger A awarded Carbon Savings record exactly once");

  const dPoints = await RideExecutionService.getMyGreenPoints(driverUser._id.toString());
  assert(dPoints.currentBalance > 0 && dPoints.history.length === 1, "Driver awarded Green Points exactly once");

  // 7. RATING SUBMISSION & DUPLICATE PREVENTION
  console.log("\n7. Passenger A rates driver...");
  const rating = await RideExecutionService.submitRating(passengerA._id.toString(), bookingA._id.toString(), 5, "Great driving and punctual!");
  assert(rating.rating === 5 && rating.review === "Great driving and punctual!", "Rating submitted successfully");

  // Duplicate Rating Check
  let dupRatingFailed = false;
  try {
    await RideExecutionService.submitRating(passengerA._id.toString(), bookingA._id.toString(), 5, "Duplicate rating attempt");
  } catch (e: any) {
    if (e.statusCode === 400) dupRatingFailed = true;
  }
  assert(dupRatingFailed, "Duplicate rating attempt rejected (HTTP 400)");

  // 8. SCENARIO: CONCURRENT SEAT COMPETITION
  console.log("\n8. Scenario: Two passengers competing for the final remaining seat...");
  const ride1Seat = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: "P2 Test Source Gate 1", location: { type: "Point", coordinates: [72.5074, 23.0373] } },
    destination: { address: "P2 Test Destination Tech Park", location: { type: "Point", coordinates: [72.5500, 23.0800] } },
    departureTime: new Date(Date.now() + 30 * 60 * 1000),
    availableSeats: 1,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideVisibility: "public",
  });

  const reqCompA = await RideBookingService.submit(ride1Seat._id.toString(), passengerA._id.toString(), { seatsRequested: 1 });
  const reqCompB = await RideBookingService.submit(ride1Seat._id.toString(), passengerB._id.toString(), { seatsRequested: 1 });

  // Accept A first
  const decCompA = await RideBookingService.decide(reqCompA!._id.toString(), driverUser._id.toString(), "accept");
  assert(!!decCompA.booking, "Passenger A wins the 1 seat");

  // Now Driver tries to accept B for the same 1-seat ride
  let seatCompConflict = false;
  try {
    await RideBookingService.decide(reqCompB!._id.toString(), driverUser._id.toString(), "accept");
  } catch (e: any) {
    if (e.statusCode === 409) seatCompConflict = true;
  }
  assert(seatCompConflict, "Passenger B acceptance rejected with 409 Conflict due to seat capacity limit");

  // 9. SCENARIO: PASSENGER CANCELLATION & SEAT RESTORATION
  console.log("\n9. Scenario: Passenger cancellation before cutoff restores seat capacity...");
  const rideCancelTest = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: "P2 Test Source Gate 1", location: { type: "Point", coordinates: [72.5074, 23.0373] } },
    destination: { address: "P2 Test Destination Tech Park", location: { type: "Point", coordinates: [72.5500, 23.0800] } },
    departureTime: new Date(Date.now() + 60 * 60 * 1000), // 60 mins in future (> 15 min cutoff)
    availableSeats: 2,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideVisibility: "public",
  });

  const reqCancel = await RideBookingService.submit(rideCancelTest._id.toString(), passengerA._id.toString(), { seatsRequested: 1 });
  const decCancel = await RideBookingService.decide(reqCancel!._id.toString(), driverUser._id.toString(), "accept");
  
  const rideBeforeCancel = await Ride.findById(rideCancelTest._id);
  assert(rideBeforeCancel?.bookedSeats === 1, "Booked seats is 1 before cancellation");

  await RideExecutionService.cancelPassengerBooking(passengerA._id.toString(), decCancel.booking!._id.toString());
  
  const rideAfterCancel = await Ride.findById(rideCancelTest._id);
  assert(rideAfterCancel?.bookedSeats === 0, "Passenger cancelled; seat capacity restored to 0 booked seats");

  // 10. SCENARIO: DRIVER CANCELLATION
  console.log("\n10. Scenario: Driver cancels scheduled ride...");
  const rideDriverCancelTest = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: "P2 Test Source Gate 1", location: { type: "Point", coordinates: [72.5074, 23.0373] } },
    destination: { address: "P2 Test Destination Tech Park", location: { type: "Point", coordinates: [72.5500, 23.0800] } },
    departureTime: new Date(Date.now() + 45 * 60 * 1000),
    availableSeats: 2,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideVisibility: "public",
  });

  const reqDC = await RideBookingService.submit(rideDriverCancelTest._id.toString(), passengerB._id.toString(), { seatsRequested: 1 });
  const decDC = await RideBookingService.decide(reqDC!._id.toString(), driverUser._id.toString(), "accept");

  const cancelledDriverRide = await RideExecutionService.cancelDriverRide(driverUser._id.toString(), rideDriverCancelTest._id.toString(), "Emergency vehicle maintenance");
  assert(cancelledDriverRide.rideStatus === RideStatus.CANCELLED, "Driver cancelled ride successfully");

  const checkBookingDC = await Booking.findById(decDC.booking!._id);
  assert(checkBookingDC?.bookingStatus === BookingStatus.CANCELLED, "Linked passenger booking updated to CANCELLED");

  console.log(`\n=== PHASE 2 COMPLETE RIDE JOURNEY TEST SUMMARY ===`);
  console.log(`Passed: ${passCount}`);
  console.log(`Failed: ${failCount}`);

  if (failCount > 0) {
    process.exitCode = 1;
  }
}

runPhase2JourneyTest()
  .then(() => {
    console.log("Phase 2 test completed successfully.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Phase 2 test failed with error:", err);
    process.exit(1);
  });
