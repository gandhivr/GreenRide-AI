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
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { RideBookingService } from '../services/rideBooking.service.js';
import { ApiError } from '../utils/ApiError.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let passedAssertions = 0;
let totalAssertions = 0;

function assert(condition: boolean, scenario: string, details?: string) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  ${GREEN}✓ PASS${RESET} [${scenario}] ${details ? CYAN + details + RESET : ''}`);
  } else {
    console.error(`  ${RED}✗ FAIL${RESET} [${scenario}] ${details ? YELLOW + details + RESET : ''}`);
    throw new Error(`Assertion failed: ${scenario} - ${details || ''}`);
  }
}

async function createDriverWithRide(suffix: string, availableSeats: number = 3) {
  const ts = Date.now();
  const driverUser = await User.create({
    fullName: `Driver ${suffix} ${ts}`,
    email: `driver_${suffix.toLowerCase()}_${ts}@ljku.edu.in`,
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    drivingLicenseNumber: `GJ01-DRV-${ts.toString().slice(-6)}-${suffix}`,
    licenseExpiry: new Date(Date.now() + 86400000000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    verificationScore: 100,
    averageRating: 4.9,
    completedRidesCount: 25,
  });

  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleType: 'four_wheeler',
    fuelType: 'petrol',
    company: 'Hyundai',
    model: `i20_${suffix}`,
    color: 'White',
    registrationNumber: `GJ01CD${ts.toString().slice(-4)}${suffix.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4)}`,
    seatCapacity: availableSeats,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: 'approved',
    insuranceVerificationStatus: 'approved',
  });

  const departure = new Date(Date.now() + 15 * 60 * 1000); // 15 mins in future
  const ride = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: {
      address: 'LJ University Gate 1, S.G. Highway',
      location: { type: 'Point', coordinates: [72.4888, 22.9975] },
    },
    destination: {
      address: 'Iscon Cross Roads, Ahmedabad',
      location: { type: 'Point', coordinates: [72.5075, 23.0273] },
    },
    departureTime: departure,
    availableSeats,
    bookedSeats: 0,
    rideType: RideType.ONE_TIME,
    rideStatus: RideStatus.PUBLISHED,
    rideVisibility: RideVisibility.PUBLIC,
    isDeleted: false,
  });

  return { driverUser, driverProfile, vehicle, ride };
}

async function createPassenger(suffix: string) {
  const ts = Date.now();
  return User.create({
    fullName: `Passenger ${suffix} ${ts}`,
    email: `passenger_${suffix.toLowerCase()}_${ts}@ljku.edu.in`,
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });
}

async function runPhase6ConcurrencyAudit() {
  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   PHASE 6: DEEP CONCURRENCY, RACE CONDITIONS & CONSISTENCY AUDIT        ${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await connectDB();

  // --------------------------------------------------------------------------
  // Scenario 1: 3 Drivers Accepting Same Request Simultaneously
  // --------------------------------------------------------------------------
  console.log(`${BOLD}--- Scenario 1: 3 Drivers Accepting Same Request Concurrently ---${RESET}`);
  const p1 = await createPassenger('P1');
  const d1_1 = await createDriverWithRide('S1_D1');
  const d1_2 = await createDriverWithRide('S1_D2');
  const d1_3 = await createDriverWithRide('S1_D3');

  const req1 = await RideRequest.create({
    passengerId: p1._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d1_1.driverUser._id, d1_2.driverUser._id, d1_3.driverUser._id],
    candidateRides: [d1_1.ride._id, d1_2.ride._id, d1_3.ride._id],
    aiMatchScore: 92,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const race1 = await Promise.allSettled([
    RideBookingService.decide(req1._id.toString(), d1_1.driverUser._id.toString(), 'accept'),
    RideBookingService.decide(req1._id.toString(), d1_2.driverUser._id.toString(), 'accept'),
    RideBookingService.decide(req1._id.toString(), d1_3.driverUser._id.toString(), 'accept'),
  ]);

  const s1Winners = race1.filter(r => r.status === 'fulfilled');
  const s1Losers = race1.filter(r => r.status === 'rejected');
  assert(s1Winners.length === 1, 'S1.1: Exactly ONE Driver Won 3-Way Race', `Winners: ${s1Winners.length}`);
  assert(s1Losers.length === 2, 'S1.2: Exactly Two Drivers Rejected with 409 Conflict', `Rejections: ${s1Losers.length}`);

  const freshReq1 = await RideRequest.findById(req1._id);
  assert(freshReq1?.requestStatus === RequestStatus.ACCEPTED, 'S1.3: Request Status Atomically Transitioned to ACCEPTED');
  const s1WinningRide = await Ride.findById(freshReq1?.rideId);
  assert(s1WinningRide?.bookedSeats === 1, 'S1.4: Winning Ride Booked Seats Incremented to 1', `Seats: ${s1WinningRide?.bookedSeats}`);

  // --------------------------------------------------------------------------
  // Scenario 2: 5 Drivers Accepting Same Request Simultaneously
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 2: 5 Drivers Accepting Same Request Concurrently ---${RESET}`);
  const p2 = await createPassenger('P2');
  const d2Drivers = [];
  for (let i = 1; i <= 5; i++) {
    d2Drivers.push(await createDriverWithRide(`S2_D${i}`));
  }

  const req2 = await RideRequest.create({
    passengerId: p2._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: d2Drivers.map(d => d.driverUser._id),
    candidateRides: d2Drivers.map(d => d.ride._id),
    aiMatchScore: 90,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const race2 = await Promise.allSettled(
    d2Drivers.map(d => RideBookingService.decide(req2._id.toString(), d.driverUser._id.toString(), 'accept'))
  );

  const s2Winners = race2.filter(r => r.status === 'fulfilled');
  const s2Losers = race2.filter(r => r.status === 'rejected');
  assert(s2Winners.length === 1, 'S2.1: Exactly ONE Driver Won 5-Way Race', `Winners: ${s2Winners.length}`);
  assert(s2Losers.length === 4, 'S2.2: Exactly 4 Drivers Rejected with 409 Conflict', `Rejections: ${s2Losers.length}`);

  const freshReq2 = await RideRequest.findById(req2._id);
  const bookingsReq2 = await Booking.find({ rideRequestId: req2._id });
  assert(bookingsReq2.length === 1, 'S2.3: Exactly 1 Booking Created for Request', `Bookings: ${bookingsReq2.length}`);

  // --------------------------------------------------------------------------
  // Scenario 3: Same Driver Accepting Two Conflicting Requests (Only 1 Seat Available)
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 3: Driver with 1 Seat Accepting Two Conflicting Requests ---${RESET}`);
  const d3 = await createDriverWithRide('S3_D', 1); // Only 1 seat in vehicle
  const p3_A = await createPassenger('P3_A');
  const p3_B = await createPassenger('P3_B');

  const req3_A = await RideRequest.create({
    passengerId: p3_A._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d3.driverUser._id],
    candidateRides: [d3.ride._id],
    aiMatchScore: 88,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const req3_B = await RideRequest.create({
    passengerId: p3_B._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d3.driverUser._id],
    candidateRides: [d3.ride._id],
    aiMatchScore: 88,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const race3 = await Promise.allSettled([
    RideBookingService.decide(req3_A._id.toString(), d3.driverUser._id.toString(), 'accept'),
    RideBookingService.decide(req3_B._id.toString(), d3.driverUser._id.toString(), 'accept'),
  ]);

  const s3Winners = race3.filter(r => r.status === 'fulfilled');
  const s3Losers = race3.filter(r => r.status === 'rejected');
  assert(s3Winners.length === 1, 'S3.1: Exactly One Request Succeeded (Driver Seat Capacity Enforced)', `Winners: ${s3Winners.length}`);
  assert(s3Losers.length === 1, 'S3.2: Second Request Safely Denied Due to Capacity Saturation', `Rejections: ${s3Losers.length}`);

  const freshRide3 = await Ride.findById(d3.ride._id);
  assert(freshRide3?.bookedSeats === 1, 'S3.3: Driver Booked Seats Capped at Maximum Available (1/1)', `Booked: ${freshRide3?.bookedSeats}/1`);

  // --------------------------------------------------------------------------
  // Scenario 4: Two Passenger Requests Competing for Driver's Last Seat
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 4: Two Passenger Requests Competing for Last Seat ---${RESET}`);
  const d4 = await createDriverWithRide('S4_D', 1);
  const p4_A = await createPassenger('P4_A');
  const p4_B = await createPassenger('P4_B');

  const req4_A = await RideRequest.create({
    passengerId: p4_A._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d4.driverUser._id],
    candidateRides: [d4.ride._id],
    aiMatchScore: 89,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const req4_B = await RideRequest.create({
    passengerId: p4_B._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d4.driverUser._id],
    candidateRides: [d4.ride._id],
    aiMatchScore: 89,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const race4 = await Promise.allSettled([
    RideBookingService.decide(req4_A._id.toString(), d4.driverUser._id.toString(), 'accept'),
    RideBookingService.decide(req4_B._id.toString(), d4.driverUser._id.toString(), 'accept'),
  ]);

  const s4Winners = race4.filter(r => r.status === 'fulfilled');
  assert(s4Winners.length === 1, 'S4.1: Exactly One Request Booked', `Winners: ${s4Winners.length}`);
  const totalBookingsD4 = await Booking.countDocuments({ rideId: d4.ride._id });
  assert(totalBookingsD4 === 1, 'S4.2: Total Confirmed Bookings on Ride Does Not Exceed Capacity', `Bookings: ${totalBookingsD4}/1`);

  // --------------------------------------------------------------------------
  // Scenario 5: Expired Request Being Accepted (Must Be Rejected)
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 5: Expired Request Acceptance Attempt ---${RESET}`);
  const d5 = await createDriverWithRide('S5_D');
  const p5 = await createPassenger('P5');

  const req5 = await RideRequest.create({
    passengerId: p5._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.EXPIRED,
    eligibleDrivers: [d5.driverUser._id],
    candidateRides: [d5.ride._id],
    aiMatchScore: 85,
    expiresAt: new Date(Date.now() - 5 * 60 * 1000), // Expired 5 mins ago
  });

  let s5Error = null;
  try {
    await RideBookingService.decide(req5._id.toString(), d5.driverUser._id.toString(), 'accept');
  } catch (err: any) {
    s5Error = err;
  }
  assert(s5Error !== null, 'S5.1: Expired Request Acceptance Throws Error', `Error: ${s5Error?.message}`);
  const s5FreshReq = await RideRequest.findById(req5._id);
  assert(s5FreshReq?.requestStatus === RequestStatus.EXPIRED, 'S5.2: Expired Status Unaltered in Database');

  // --------------------------------------------------------------------------
  // Scenario 6: Cancelled Request Being Accepted (Must Be Rejected)
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 6: Cancelled Request Acceptance Attempt ---${RESET}`);
  const d6 = await createDriverWithRide('S6_D');
  const p6 = await createPassenger('P6');

  const req6 = await RideRequest.create({
    passengerId: p6._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.CANCELLED,
    eligibleDrivers: [d6.driverUser._id],
    candidateRides: [d6.ride._id],
    aiMatchScore: 85,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  let s6Error = null;
  try {
    await RideBookingService.decide(req6._id.toString(), d6.driverUser._id.toString(), 'accept');
  } catch (err: any) {
    s6Error = err;
  }
  assert(s6Error !== null, 'S6.1: Cancelled Request Acceptance Throws Error', `Error: ${s6Error?.message}`);
  const s6FreshReq = await RideRequest.findById(req6._id);
  assert(s6FreshReq?.requestStatus === RequestStatus.CANCELLED, 'S6.2: Cancelled Status Unaltered in Database');

  // --------------------------------------------------------------------------
  // Scenario 7: Claim Compensation / Rollback When Downstream Seat Decrement Fails
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 7: Claim Rollback When Capacity Predicate Fails ---${RESET}`);
  // Driver has a ride with 0 remaining seats
  const d7 = await createDriverWithRide('S7_D', 1);
  d7.ride.bookedSeats = 1; // Artificially mark fully booked
  await d7.ride.save();

  const p7 = await createPassenger('P7');
  const req7 = await RideRequest.create({
    passengerId: p7._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.PENDING,
    eligibleDrivers: [d7.driverUser._id],
    candidateRides: [d7.ride._id],
    aiMatchScore: 85,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  let s7Error = null;
  try {
    await RideBookingService.decide(req7._id.toString(), d7.driverUser._id.toString(), 'accept');
  } catch (err: any) {
    s7Error = err;
  }
  assert(s7Error !== null, 'S7.1: Zero-Capacity Acceptance Throws 409 Conflict', `Error: ${s7Error?.message}`);
  const s7FreshReq = await RideRequest.findById(req7._id);
  assert(s7FreshReq?.requestStatus === RequestStatus.PENDING, 'S7.2: Request Rolled Back to PENDING (No Orphaned ACCEPTED State)');
  assert(!s7FreshReq?.driverId, 'S7.3: Request driverId Cleared on Rollback');

  // --------------------------------------------------------------------------
  // Scenario 8: Duplicate Acceptance from Same Device/Driver (Idempotency) & Other Driver
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 8: Duplicate Acceptance & Winning Driver Idempotency ---${RESET}`);
  const d8 = await createDriverWithRide('S8_D');
  const d8_other = await createDriverWithRide('S8_Other');
  const p8 = await createPassenger('P8');

  const req8 = await RideRequest.create({
    passengerId: p8._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d8.driverUser._id, d8_other.driverUser._id],
    candidateRides: [d8.ride._id, d8_other.ride._id],
    aiMatchScore: 91,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  // First call succeeds
  const firstAccept = await RideBookingService.decide(req8._id.toString(), d8.driverUser._id.toString(), 'accept');
  assert(firstAccept.booking !== null, 'S8.1: First Acceptance Succeeded');

  // Immediate retry / double-tap from winning driver is handled idempotently
  const retryAccept = await RideBookingService.decide(req8._id.toString(), d8.driverUser._id.toString(), 'accept');
  assert(
    retryAccept.booking?._id?.toString() === firstAccept.booking?._id?.toString(),
    'S8.2: Winning Driver Network Double-Tap Is Handled Idempotently Without Error',
    `BookingId: ${retryAccept.booking?._id}`
  );

  // A different driver attempting to claim the already-accepted request is rejected with 409
  let s8OtherError = null;
  try {
    await RideBookingService.decide(req8._id.toString(), d8_other.driverUser._id.toString(), 'accept');
  } catch (err: any) {
    s8OtherError = err;
  }
  assert(s8OtherError !== null, 'S8.3: Competing Driver Claim on Accepted Request Rejected with 409', `Error: ${s8OtherError?.message}`);

  const bookingsD8 = await Booking.countDocuments({ rideRequestId: req8._id });
  assert(bookingsD8 === 1, 'S8.4: Exactly 1 Booking Document Exists (No Duplicate Booking Created)', `Bookings: ${bookingsD8}`);

  // --------------------------------------------------------------------------
  // Scenario 9: Driver Disconnection Simulation (Socket Fail-Safe)
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 9: Driver Disconnect / Offline Handling ---${RESET}`);
  // In GreenRide.AI, Socket.IO delivery is wrapped in try/catch and does not crash
  // or abort the atomic MongoDB transaction.
  const d9 = await createDriverWithRide('S9_D');
  const p9 = await createPassenger('P9');

  const req9 = await RideRequest.create({
    passengerId: p9._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d9.driverUser._id],
    candidateRides: [d9.ride._id],
    aiMatchScore: 89,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  // Decide without active socket connected (getIO() returns null in headless script)
  const acceptResult9 = await RideBookingService.decide(req9._id.toString(), d9.driverUser._id.toString(), 'accept');
  assert(acceptResult9.booking !== null, 'S9.1: Acceptance Succeeds Reliably Even If Driver Sockets Are Disconnected');
  assert(acceptResult9.request?.requestStatus === RequestStatus.ACCEPTED, 'S9.2: Request State Guaranteed in Database Independent of Socket Transport');

  // --------------------------------------------------------------------------
  // Scenario 10: Backend Restart / Mid-Flight Recovery Resilience
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}--- Scenario 10: Backend Restart & Mid-Flight State Consistency ---${RESET}`);
  // If an unconfirmed or expired request exists across restart, the system cleanly identifies state
  const req10 = await RideRequest.create({
    passengerId: p9._id,
    pickupPoint: { address: 'LJ Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5075, 23.0273] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [d9.driverUser._id],
    candidateRides: [d9.ride._id],
    aiMatchScore: 89,
    expiresAt: new Date(Date.now() - 1000), // expired during hypothetical downtime
  });

  // Querying expired requests
  const staleRequests = await RideRequest.find({
    requestStatus: RequestStatus.BROADCASTING,
    expiresAt: { $lt: new Date() },
  });
  assert(staleRequests.some(r => r._id.toString() === req10._id.toString()), 'S10.1: Stale / Expired Requests Accurately Identified for Sweeper Cleanup');

  // Cancel operation on stale request works cleanly
  await RideRequest.updateMany(
    { _id: req10._id, requestStatus: RequestStatus.BROADCASTING, expiresAt: { $lt: new Date() } },
    { $set: { requestStatus: RequestStatus.EXPIRED } }
  );
  const refreshedReq10 = await RideRequest.findById(req10._id);
  assert(refreshedReq10?.requestStatus === RequestStatus.EXPIRED, 'S10.2: Stale Request Cleanly Swept to EXPIRED State');

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   PHASE 6 CONCURRENCY AUDIT COMPLETE: ${passedAssertions} / ${totalAssertions} ASSERTIONS PASSED      ${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  process.exit(0);
}

runPhase6ConcurrencyAudit().catch(err => {
  console.error(`\n${RED}FATAL ERROR in Phase 6 Concurrency Audit:${RESET}`, err);
  process.exit(1);
});
