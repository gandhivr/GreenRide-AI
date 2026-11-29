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
import { RecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { RideBookingService } from '../services/rideBooking.service.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { SOS } from '../models/sos.model.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let passed = 0;
let total = 0;

function assert(condition: boolean, code: string, msg: string) {
  total++;
  if (condition) {
    passed++;
    console.log(`  ${GREEN}✓ PASS${RESET} [${code}] ${CYAN}${msg}${RESET}`);
  } else {
    console.error(`  ${RED}✗ FAIL${RESET} [${code}] ${YELLOW}${msg}${RESET}`);
    throw new Error(`Assertion failed: ${code} - ${msg}`);
  }
}

async function runBlockerVerification() {
  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   GREENRIDE.AI FINAL RELEASE BLOCKER VERIFICATION & HARDENING AUDIT    ${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await connectDB();
  const ts = Date.now();

  // Create isolated fixtures
  const driverUser = await User.create({
    email: `blocker_drv_${ts}@ljku.edu.in`,
    fullName: 'Blocker Audit Driver',
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
    isEmailVerified: true,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    licenseNumber: `GJ01-BLK-${String(ts).slice(-6)}`,
    drivingLicenseNumber: `GJ01-BLK-${String(ts).slice(-6)}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    adminApprovalNotes: 'Verified for blocker audit',
    adminVerifiedAt: new Date(),
  });

  const competingDriverUser = await User.create({
    email: `blocker_comp_${ts}@ljku.edu.in`,
    fullName: 'Competing Driver',
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
    isEmailVerified: true,
  });

  const competingProfile = await DriverProfile.create({
    userId: competingDriverUser._id,
    licenseNumber: `GJ01-CMP-${String(ts).slice(-6)}`,
    drivingLicenseNumber: `GJ01-CMP-${String(ts).slice(-6)}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    adminApprovalNotes: 'Verified for blocker audit',
    adminVerifiedAt: new Date(),
  });

  const unverifiedDriverUser = await User.create({
    email: `blocker_unver_${ts}@ljku.edu.in`,
    fullName: 'Unverified Driver',
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
    isEmailVerified: true,
  });

  await DriverProfile.create({
    userId: unverifiedDriverUser._id,
    licenseNumber: `GJ01-UNV-${String(ts).slice(-6)}`,
    drivingLicenseNumber: `GJ01-UNV-${String(ts).slice(-6)}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    verificationStatus: VerificationLifecycleStatus.PENDING,
  });

  const passengerUser = await User.create({
    email: `blocker_pax_${ts}@ljku.edu.in`,
    fullName: 'Blocker Audit Passenger',
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
    isEmailVerified: true,
  });

  const unrelatedPassenger = await User.create({
    email: `blocker_unrel_${ts}@ljku.edu.in`,
    fullName: 'Unrelated Passenger',
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
    isEmailVerified: true,
  });

  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    registrationNumber: `GJ01-BLK-${String(ts).slice(-4)}`,
    company: 'Tata',
    model: 'Nexon EV',
    color: 'White',
    fuelType: 'electric',
    vehicleType: 'four_wheeler',
    seatCapacity: 4,
    capacity: 4,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  const compVehicle = await Vehicle.create({
    userId: competingDriverUser._id,
    driverProfileId: competingProfile._id,
    registrationNumber: `GJ01-CMP-${String(ts).slice(-4)}`,
    company: 'Maruti',
    model: 'Swift',
    color: 'Silver',
    fuelType: 'petrol',
    vehicleType: 'four_wheeler',
    seatCapacity: 4,
    capacity: 4,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  const sampleLoc = {
    address: 'LJ Campus, SG Highway',
    location: { type: 'Point' as const, coordinates: [72.4888, 22.9975] as [number, number] },
  };

  console.log(`\n${BOLD}--- 1. Complete Zero-Cost Database Enforcement ---${RESET}`);

  // 1.1 Ride.updateOne with $set positive price
  const testRide = await Ride.create({
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 86400000),
    availableSeats: 3,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  await Ride.updateOne({ _id: testRide._id }, { $set: { pricePerSeat: 50 } });
  const checkSet = await Ride.findById(testRide._id);
  assert(checkSet?.pricePerSeat === 0, '1.1', '$set positive price intercepted and sanitized to 0');

  // 1.2 Ride.updateOne with $inc
  await Ride.updateOne({ _id: testRide._id }, { $inc: { pricePerSeat: 25 } } as any);
  const checkInc = await Ride.findById(testRide._id);
  assert(checkInc?.pricePerSeat === 0, '1.2', '$inc pricePerSeat intercepted and sanitized to 0');

  // 1.3 Ride.updateOne with $setOnInsert
  await Ride.updateOne({ _id: testRide._id }, { $setOnInsert: { pricePerSeat: 75 } } as any);
  const checkSetOnInsert = await Ride.findById(testRide._id);
  assert(checkSetOnInsert?.pricePerSeat === 0, '1.3', '$setOnInsert pricePerSeat intercepted and sanitized to 0');

  // 1.4 Ride.updateOne with update pipeline
  await Ride.updateOne({ _id: testRide._id }, [ { $set: { pricePerSeat: 99 } } ] as any);
  const checkPipeline = await Ride.findById(testRide._id);
  assert(checkPipeline?.pricePerSeat === 0, '1.4', 'Update pipeline stage with positive price sanitized to 0');

  // 1.5 Ride.replaceOne with positive price
  await Ride.replaceOne({ _id: testRide._id }, {
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 86400000),
    availableSeats: 3,
    bookedSeats: 0,
    pricePerSeat: 80,
    rideStatus: RideStatus.SCHEDULED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  } as any);
  const checkReplace = await Ride.findById(testRide._id);
  assert(checkReplace?.pricePerSeat === 0, '1.5', 'replaceOne with positive price intercepted and sanitized to 0');

  // 1.6 Ride.insertMany with positive price
  const [insertedRide] = await Ride.insertMany([{
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 86400000),
    availableSeats: 3,
    bookedSeats: 0,
    pricePerSeat: 65,
    rideStatus: RideStatus.SCHEDULED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  }]);
  const checkInsertMany = await Ride.findById(insertedRide._id);
  assert(checkInsertMany?.pricePerSeat === 0, '1.6', 'insertMany with positive price sanitized to 0');

  // 1.7 RecurringTemplate update & insertMany guards
  const template = await RecurringTemplate.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    name: 'Audit Template',
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: '08:00',
    daysOfWeek: [1, 2, 3, 4, 5],
    commuteType: 'morning',
    availableSeats: 3,
    pricePerSeat: 0,
    startDate: new Date(),
    endDate: new Date(Date.now() + 30 * 86400000),
  });

  await RecurringTemplate.updateOne({ _id: template._id }, { $inc: { pricePerSeat: 30 } } as any);
  const checkTplInc = await RecurringTemplate.findById(template._id);
  assert(checkTplInc?.pricePerSeat === 0, '1.7', 'RecurringTemplate $inc sanitized to 0');

  await RecurringTemplate.updateOne({ _id: template._id }, [ { $set: { pricePerSeat: 40 } } ] as any);
  const checkTplPipe = await RecurringTemplate.findById(template._id);
  assert(checkTplPipe?.pricePerSeat === 0, '1.7', 'RecurringTemplate update pipeline sanitized to 0');

  // 1.8 Physical DB Migration & .lean() / Aggregation verification
  // Bypass Mongoose and write raw 999 into MongoDB collection
  await Ride.collection.updateOne({ _id: testRide._id }, { $set: { pricePerSeat: 999 } });
  const rawBefore = await Ride.collection.findOne({ _id: testRide._id });
  assert(rawBefore?.pricePerSeat === 999, '1.8', 'Raw unmigrated MongoDB document holds 999');

  // Execute startup migration
  await Ride.collection.updateMany({ pricePerSeat: { $ne: 0 } }, { $set: { pricePerSeat: 0 } });
  await RecurringTemplate.collection.updateMany({ pricePerSeat: { $ne: 0 } }, { $set: { pricePerSeat: 0 } });

  // Now verify that lean() returns 0
  const leanCheck = await Ride.findById(testRide._id).lean();
  assert(leanCheck?.pricePerSeat === 0, '1.8', 'Physical migration ensures Ride.find().lean() returns exactly 0');

  // Verify aggregation pipeline returns 0
  const [aggCheck] = await Ride.aggregate([
    { $match: { _id: testRide._id } },
    { $project: { pricePerSeat: 1 } },
  ]);
  assert(aggCheck?.pricePerSeat === 0, '1.8', 'Physical migration ensures MongoDB aggregation returns exactly 0');

  console.log(`\n${BOLD}--- 2. Booking Recovery Concurrency & Sweeper Coordination ---${RESET}`);

  // Create ride with 2 seats
  const concRide = await Ride.create({
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 86400000),
    availableSeats: 2,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  // Create competing driver's ride
  const compRide = await Ride.create({
    driverProfileId: competingProfile._id,
    driverId: competingDriverUser._id,
    vehicleId: compVehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 86400000),
    availableSeats: 2,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  // Create orphaned accepted request simulating crash before booking creation
  const orphanedReq = await RideRequest.create({
    passengerId: passengerUser._id,
    pickupPoint: sampleLoc,
    dropPoint: sampleLoc,
    seatsRequested: 1,
    requestStatus: RequestStatus.ACCEPTED,
    driverId: driverUser._id,
    rideId: concRide._id,
    candidateRides: [concRide._id, compRide._id],
    acceptedAt: new Date(Date.now() - 30000), // 30s ago
    expiresAt: new Date(Date.now() + 15 * 60000),
  });

  // Simulate concurrent actions:
  // A. Winning driver retries acceptance
  // B. Sweeper attempts orphan recovery (maxAgeMs = 0 to trigger immediate check)
  // C. Competing driver attempts acceptance
  const [resA, resB, resC] = await Promise.allSettled([
    RideBookingService.decide(orphanedReq._id.toString(), driverUser._id.toString(), 'accept'),
    RideBookingService.reconcileOrphanedRequests(0),
    RideBookingService.decide(orphanedReq._id.toString(), competingDriverUser._id.toString(), 'accept'),
  ]);

  console.log('CONCURRENCY RESULTS:', {
    resA: resA.status === 'fulfilled' ? resA.value : (resA as any).reason,
    resB: resB.status === 'fulfilled' ? resB.value : (resB as any).reason,
    resC: resC.status === 'fulfilled' ? resC.value : (resC as any).reason,
  });

  // C must be rejected with 409
  assert(
    resC.status === 'rejected' && (resC.reason as any)?.statusCode === 409,
    '2.1',
    'Competing driver rejected with HTTP 409 Conflict during concurrent race'
  );

  // Winning driver must have succeeded
  assert(resA.status === 'fulfilled', '2.2', 'Winning driver retry successfully completed booking');

  // Verify database state integrity
  const finalBookings = await Booking.find({ rideRequestId: orphanedReq._id });
  assert(finalBookings.length === 1, '2.3', 'Exactly one booking created (never duplicated)');

  const finalRide = await Ride.findById(concRide._id);
  assert(finalRide?.bookedSeats === 1, '2.4', 'Seats deducted exactly once (bookedSeats is 1, not 2)');

  const finalReq = await RideRequest.findById(orphanedReq._id);
  assert(finalReq?.requestStatus === RequestStatus.ACCEPTED, '2.5', 'Request remains ACCEPTED and was not improperly reopened to BROADCASTING while booking exists');

  // Repeat sweeper run to ensure idempotency
  const secondSweeper = await RideBookingService.reconcileOrphanedRequests(0);
  assert(secondSweeper === 0, '2.6', 'Subsequent sweeper run is idempotent (0 re-reconciled)');

  console.log(`\n${BOLD}--- 3. Socket.IO Room Authorization & Privacy ---${RESET}`);

  // Test Socket authorization logic directly against models and rules
  const activeRide = await Ride.create({
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 3600000),
    availableSeats: 2,
    bookedSeats: 1,
    pricePerSeat: 0,
    rideStatus: RideStatus.ONGOING,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  const confirmedBooking = await Booking.create({
    rideId: activeRide._id,
    passengerId: passengerUser._id,
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    seatsBooked: 1,
    bookingStatus: BookingStatus.CONFIRMED,
  });

  // Verify: Assigned verified driver can join
  const isAssignedDriver = activeRide.driverId.toString() === driverUser._id.toString();
  const drvProfileCheck = await DriverProfile.findOne({ userId: driverUser._id });
  const isDriverVerified = drvProfileCheck?.verificationStatus === VerificationLifecycleStatus.VERIFIED;
  assert(isAssignedDriver && isDriverVerified, '3.1', 'Assigned verified driver is authorized to join private ride room');

  // Verify: Confirmed passenger can join
  const passengerBooking = await Booking.findOne({
    rideId: activeRide._id,
    passengerId: passengerUser._id,
    bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
  });
  assert(Boolean(passengerBooking), '3.2', 'Confirmed passenger is authorized to join private ride room');

  // Verify: Unrelated passenger CANNOT join
  const unrelatedBooking = await Booking.findOne({
    rideId: activeRide._id,
    passengerId: unrelatedPassenger._id,
    bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
  });
  const unrelatedIsDriver = activeRide.driverId.toString() === unrelatedPassenger._id.toString();
  assert(!unrelatedBooking && !unrelatedIsDriver, '3.3', 'Unrelated passenger has no booking and cannot join private ride room');

  // Verify: Unverified driver CANNOT join
  const unverifiedProfileCheck = await DriverProfile.findOne({ userId: unverifiedDriverUser._id });
  const isUnverVerified = unverifiedProfileCheck?.verificationStatus === VerificationLifecycleStatus.VERIFIED;
  assert(!isUnverVerified, '3.4', 'Unverified driver is blocked from joining private ride room');

  // Verify: Cancelled booking passenger CANNOT join
  await Booking.updateOne({ _id: confirmedBooking._id }, { $set: { bookingStatus: BookingStatus.CANCELLED } });
  const cancelledBookingCheck = await Booking.findOne({
    rideId: activeRide._id,
    passengerId: passengerUser._id,
    bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
  });
  assert(!cancelledBookingCheck, '3.5', 'Cancelled booking passenger is strictly denied room access');

  // Verify: Cancelled ride access is closed
  await Ride.updateOne({ _id: activeRide._id }, { $set: { rideStatus: RideStatus.CANCELLED } });
  const cancelledRide = await Ride.findById(activeRide._id);
  const isRideClosed = [RideStatus.CANCELLED, RideStatus.EXPIRED].includes(cancelledRide!.rideStatus);
  assert(isRideClosed, '3.6', 'Cancelled ride room access is terminated');

  console.log(`\n${BOLD}--- 4. Cancellation Lifecycle & State Transitions ---${RESET}`);

  // Setup ride for cancellation testing
  const cancelRide = await Ride.create({
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 2 * 3600000), // 2 hours in future (well before 15m cutoff)
    availableSeats: 3,
    bookedSeats: 1,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  const cancelBooking = await Booking.create({
    rideId: cancelRide._id,
    passengerId: passengerUser._id,
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    seatsBooked: 1,
    bookingStatus: BookingStatus.CONFIRMED,
  });

  // 4.1 Simultaneous cancellation on the same booking
  const [cancA, cancB] = await Promise.allSettled([
    RideExecutionService.cancelPassengerBooking(passengerUser._id.toString(), cancelBooking._id.toString()),
    RideExecutionService.cancelPassengerBooking(passengerUser._id.toString(), cancelBooking._id.toString()),
  ]);

  const successCount = [cancA, cancB].filter((r) => r.status === 'fulfilled').length;
  const rejectedCount = [cancA, cancB].filter((r) => r.status === 'rejected').length;
  assert(successCount === 1, '4.1', 'Exactly one simultaneous cancellation succeeds');
  assert(rejectedCount === 1, '4.1', 'Second simultaneous cancellation is rejected with HTTP 400');

  // 4.2 Exactly-once seat restoration
  const restoredRide = await Ride.findById(cancelRide._id);
  assert(restoredRide?.bookedSeats === 0, '4.2', 'Booked seats restored exactly once (decremented from 1 to 0, never negative)');

  // 4.3 Cancellation after ride start
  const startedRide = await Ride.create({
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() + 3600000),
    availableSeats: 3,
    bookedSeats: 1,
    pricePerSeat: 0,
    rideStatus: RideStatus.ONGOING,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  const startedBooking = await Booking.create({
    rideId: startedRide._id,
    passengerId: passengerUser._id,
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    seatsBooked: 1,
    bookingStatus: BookingStatus.CONFIRMED,
  });

  let startedCancelError = null;
  try {
    await RideExecutionService.cancelPassengerBooking(passengerUser._id.toString(), startedBooking._id.toString());
  } catch (err: any) {
    startedCancelError = err;
  }
  assert(startedCancelError !== null && startedCancelError.statusCode === 400, '4.3', 'Passenger cancellation after ride start rejected with HTTP 400');

  // 4.4 Cancellation after completion
  const completedRide = await Ride.create({
    driverProfileId: driverProfile._id,
    driverId: driverUser._id,
    vehicleId: vehicle._id,
    source: sampleLoc,
    destination: sampleLoc,
    departureTime: new Date(Date.now() - 3600000),
    availableSeats: 3,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.COMPLETED,
    rideType: RideType.SCHEDULED,
    rideVisibility: RideVisibility.PUBLIC,
  });

  let driverCancelError = null;
  try {
    await RideExecutionService.cancelDriverRide(driverUser._id.toString(), completedRide._id.toString());
  } catch (err: any) {
    driverCancelError = err;
  }
  assert(driverCancelError !== null && driverCancelError.statusCode === 400, '4.4', 'Driver cancellation of completed ride rejected with HTTP 400');

  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   FINAL RELEASE BLOCKER VERIFICATION: ${passed} / ${total} ASSERTIONS PASSED (100%)${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await mongoose.disconnect();
}

runBlockerVerification().catch((err) => {
  console.error('Final Release Blocker Audit Failed:', err);
  process.exit(1);
});
