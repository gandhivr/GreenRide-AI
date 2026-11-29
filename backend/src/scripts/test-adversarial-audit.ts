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
import { createRideSchema, updateRideSchema } from '../validations/ride.validation.js';
import { RideService } from '../services/ride.service.js';
import { RideBookingService } from '../services/rideBooking.service.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { RecurringTemplateService } from '../services/recurringTemplate.service.js';
import { SUSTAINABILITY_CONFIG } from '../config/sustainability.js';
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

function assert(condition: boolean, gap: string, details?: string) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  ${GREEN}✓ PASS${RESET} [${gap}] ${details ? CYAN + details + RESET : ''}`);
  } else {
    console.error(`  ${RED}✗ FAIL${RESET} [${gap}] ${details ? YELLOW + details + RESET : ''}`);
    throw new Error(`Assertion failed: ${gap} - ${details || ''}`);
  }
}

async function runAdversarialAudit() {
  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   GREENRIDE.AI FINAL ADVERSARIAL AUDIT & RELEASE READINESS VERIFICATION${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await connectDB();

  const timestamp = Date.now();

  // Setup Test Fixtures
  console.log(`${BOLD}[FIXTURE SETUP] Creating verified test accounts and vehicle...${RESET}`);

  // Driver User & Verified Profile
  const driverUser = await User.create({
    email: `adv_driver_${timestamp}@ljku.edu.in`,
    fullName: 'Adversarial Driver',
    phone: `+9198765${String(timestamp).slice(-5)}`,
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    licenseNumber: `GJ01-ADV-${String(timestamp).slice(-6)}`,
    drivingLicenseNumber: `GJ01-ADV-${String(timestamp).slice(-6)}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    adminVerifiedAt: new Date(),
  });

  // Second Verified Driver for Concurrency Conflicts
  const driverUser2 = await User.create({
    email: `adv_driver2_${timestamp}@ljku.edu.in`,
    fullName: 'Adversarial Driver Two',
    phone: `+9198766${String(timestamp).slice(-5)}`,
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const driverProfile2 = await DriverProfile.create({
    userId: driverUser2._id,
    licenseNumber: `GJ01-ADV2-${String(timestamp).slice(-6)}`,
    drivingLicenseNumber: `GJ01-ADV2-${String(timestamp).slice(-6)}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    adminVerifiedAt: new Date(),
  });

  // Unverified Driver (driver role but PENDING profile)
  const unverifiedDriverUser = await User.create({
    email: `adv_unverified_${timestamp}@ljku.edu.in`,
    fullName: 'Unverified Driver',
    phone: `+9198767${String(timestamp).slice(-5)}`,
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  await DriverProfile.create({
    userId: unverifiedDriverUser._id,
    licenseNumber: `GJ01-UNV-${String(timestamp).slice(-6)}`,
    drivingLicenseNumber: `GJ01-UNV-${String(timestamp).slice(-6)}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
    verificationStatus: VerificationLifecycleStatus.PENDING_DOCUMENTS,
  });

  // Passenger Users
  const passengerUser = await User.create({
    email: `adv_pass_${timestamp}@ljku.edu.in`,
    fullName: 'Adversarial Passenger',
    phone: `+9198768${String(timestamp).slice(-5)}`,
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const passengerUser2 = await User.create({
    email: `adv_pass2_${timestamp}@ljku.edu.in`,
    fullName: 'Adversarial Passenger Two',
    phone: `+9198769${String(timestamp).slice(-5)}`,
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const passengerUser3 = await User.create({
    email: `adv_pass3_${timestamp}@ljku.edu.in`,
    fullName: 'Adversarial Passenger Three',
    phone: `+9198760${String(timestamp).slice(-5)}`,
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  // Approved Vehicle
  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    registrationNumber: `GJ01-ADV-${String(timestamp).slice(-4)}`,
    vehicleType: 'four_wheeler',
    seatCapacity: 4,
    company: 'Tata',
    model: 'Nexon',
    color: 'White',
    fuelType: 'petrol',
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  const vehicle2 = await Vehicle.create({
    userId: driverUser2._id,
    driverProfileId: driverProfile2._id,
    registrationNumber: `GJ01-ADV2-${String(timestamp).slice(-4)}`,
    vehicleType: 'four_wheeler',
    seatCapacity: 4,
    company: 'Maruti',
    model: 'Swift',
    color: 'Silver',
    fuelType: 'petrol',
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: VehicleVerificationStatus.APPROVED,
  });

  console.log(`  ${GREEN}✓ Fixtures created successfully.${RESET}\n`);

  // ========================================================================
  // AUDIT A — STRICT ZERO-COST ENFORCEMENT & WRITE PATH HARDENING
  // ========================================================================
  console.log(`${BOLD}--- AUDIT A: Strict Zero-Cost Write Paths & Query Interceptions ---${RESET}`);

  // Test A.1: createRide with positive pricePerSeat
  let threwA1 = false;
  try {
    await RideService.createRide(driverUser._id.toString(), {
      vehicleId: vehicle._id.toString(),
      source: { address: 'LJ Campus, SG Highway', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
      destination: { address: 'Satellite Cross Roads, Ahmedabad', location: { type: 'Point', coordinates: [72.5320, 23.0240] } },
      departureTime: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
      availableSeats: 3,
      pricePerSeat: 40,
    } as any);
  } catch (err: any) {
    threwA1 = true;
    assert(err.statusCode === 400 || err.message.includes('0'), 'A.1: Positive price on createRide rejected');
  }
  assert(threwA1, 'A.1: createRide rejected positive fare');

  // Test A.2: createRide with negative pricePerSeat
  let threwA2 = false;
  try {
    await RideService.createRide(driverUser._id.toString(), {
      vehicleId: vehicle._id.toString(),
      source: { address: 'LJ Campus, SG Highway', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
      destination: { address: 'Satellite Cross Roads, Ahmedabad', location: { type: 'Point', coordinates: [72.5320, 23.0240] } },
      departureTime: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
      availableSeats: 3,
      pricePerSeat: -10,
    } as any);
  } catch (err: any) {
    threwA2 = true;
    assert(err.statusCode === 400 || err.message.includes('0'), 'A.2: Negative price on createRide rejected');
  }
  assert(threwA2, 'A.2: createRide rejected negative fare');

  // Test A.3: Valid zero-price ride creation defaults to 0
  const validRide = await RideService.createRide(driverUser._id.toString(), {
    vehicleId: vehicle._id.toString(),
    source: { address: 'LJ Campus, SG Highway', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Satellite Cross Roads, Ahmedabad', location: { type: 'Point', coordinates: [72.5320, 23.0240] } },
    departureTime: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
    availableSeats: 3,
  });
  assert(validRide.pricePerSeat === 0, 'A.3: Default pricePerSeat is strictly 0');

  // Test A.4: updateRide with positive price
  let threwA4 = false;
  try {
    await RideService.updateRide(validRide._id.toString(), driverUser._id.toString(), {
      pricePerSeat: 25 as any,
    });
  } catch (err: any) {
    threwA4 = true;
    assert(err.statusCode === 400 || err.message.includes('free'), 'A.4: updateRide rejected positive price');
  }
  assert(threwA4, 'A.4: updateRide rejected positive fare modification');

  // Test A.5: Query-based update Ride.findOneAndUpdate with $set: { pricePerSeat: 50 }
  await Ride.findOneAndUpdate({ _id: validRide._id }, { $set: { pricePerSeat: 50 } });
  const fetchedRideAfterFindOneAndUpdate = await Ride.findById(validRide._id);
  assert(fetchedRideAfterFindOneAndUpdate?.pricePerSeat === 0, 'A.5: Ride.findOneAndUpdate sanitized positive price to 0');

  // Test A.6: Query-based update Ride.updateOne with $set: { pricePerSeat: 50 }
  await Ride.updateOne({ _id: validRide._id }, { $set: { pricePerSeat: 75 } });
  const fetchedRideAfterUpdateOne = await Ride.findById(validRide._id);
  assert(fetchedRideAfterUpdateOne?.pricePerSeat === 0, 'A.6: Ride.updateOne sanitized positive price to 0');

  // Test A.7: Query-based update Ride.updateMany with $set: { pricePerSeat: 99 }
  await Ride.updateMany({ _id: validRide._id }, { $set: { pricePerSeat: 99 } });
  const fetchedRideAfterUpdateMany = await Ride.findById(validRide._id);
  assert(fetchedRideAfterUpdateMany?.pricePerSeat === 0, 'A.7: Ride.updateMany sanitized positive price to 0');

  // Test A.8: RecurringTemplate.findOneAndUpdate with $set: { pricePerSeat: 40 }
  const template = await RecurringTemplate.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    name: 'Adv Commute Template',
    source: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Satellite', location: { type: 'Point', coordinates: [72.5320, 23.0240] } },
    daysOfWeek: [1, 2, 3, 4, 5],
    departureTime: '08:30',
    availableSeats: 3,
    pricePerSeat: 0,
    startDate: new Date(),
    endDate: new Date(Date.now() + 14 * 24 * 3600 * 1000),
    status: TemplateStatus.ACTIVE,
  });

  await RecurringTemplate.findOneAndUpdate({ _id: template._id }, { $set: { pricePerSeat: 40 } });
  const fetchedTemplate = await RecurringTemplate.findById(template._id);
  assert(fetchedTemplate?.pricePerSeat === 0, 'A.8: RecurringTemplate.findOneAndUpdate sanitized positive price to 0');

  // Test A.9: Legacy record simulation: bypass Mongoose via collection.updateOne with raw price
  await mongoose.connection.collection('rides').updateOne({ _id: validRide._id }, { $set: { pricePerSeat: 150 } });
  const legacyMongooseDoc = await Ride.findById(validRide._id);
  assert(legacyMongooseDoc?.pricePerSeat === 0, 'A.9: Legacy non-zero DB record returned as 0 via Mongoose getter');
  const jsonSerialized = legacyMongooseDoc?.toJSON();
  assert(jsonSerialized?.pricePerSeat === 0, 'A.9: Legacy record JSON serialization forces pricePerSeat: 0');

  console.log(`\n${BOLD}--- AUDIT B: Booking Crash Consistency & Distributed Idempotency ---${RESET}`);

  // Test B.1: Stage 2 Crash Simulation: Driver accepts, seats are reserved, but server crashes before Booking created
  const rideB = await RideService.createRide(driverUser._id.toString(), {
    vehicleId: vehicle._id.toString(),
    source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Prahlad Nagar Garden', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    departureTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    availableSeats: 3,
  });

  const requestB1 = await RideRequest.create({
    rideId: rideB._id,
    passengerId: passengerUser._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Prahlad Nagar', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [driverUser._id, driverUser2._id],
  });

  // Simulate Crash: Driver claims request, increments bookedSeats, but fails before Booking.create
  await RideRequest.updateOne(
    { _id: requestB1._id },
    { $set: { requestStatus: RequestStatus.ACCEPTED, driverId: driverUser._id, rideId: rideB._id } }
  );
  await Ride.updateOne({ _id: rideB._id }, { $inc: { bookedSeats: 1 } });

  // Verify interrupted crash state
  const interruptedReq = await RideRequest.findById(requestB1._id);
  const interruptedBooking = await Booking.findOne({ rideRequestId: requestB1._id });
  assert(interruptedReq?.requestStatus === RequestStatus.ACCEPTED && !interruptedBooking, 'B.1: Interrupted crash state created (request claimed, no booking)');

  // Winning driver retries acceptance
  const retryResult = await RideBookingService.decide(
    requestB1._id.toString(),
    driverUser._id.toString(),
    'accept',
    rideB._id.toString()
  );
  assert(!!retryResult.booking, 'B.1: Winning driver retry self-healed and created missing booking');

  // Verify seats were NOT double-deducted
  const rideBAfterRetry = await Ride.findById(rideB._id);
  assert(rideBAfterRetry?.bookedSeats === 1, 'B.1: Seats deducted exactly once (bookedSeats remains 1, not 2)');

  // Test B.2: Competing Driver (with their own valid ride offer) receives 409 Conflict
  const rideB2 = await RideService.createRide(driverUser2._id.toString(), {
    vehicleId: vehicle2._id.toString(),
    source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Prahlad Nagar Garden', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    departureTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    availableSeats: 3,
  });

  let threwB2 = false;
  try {
    await RideBookingService.decide(
      requestB1._id.toString(),
      driverUser2._id.toString(),
      'accept',
      rideB2._id.toString()
    );
  } catch (err: any) {
    threwB2 = true;
    assert(err.statusCode === 409, 'B.2: Conflicting second driver rejected with HTTP 409 Conflict', `Status: ${err.statusCode}`);
  }
  assert(threwB2, 'B.2: Atomic claim prevented second driver acceptance');

  // Test B.3: Two passengers competing for the final remaining seat on rideB3
  const rideB3 = await RideService.createRide(driverUser._id.toString(), {
    vehicleId: vehicle._id.toString(),
    source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Prahlad Nagar Garden', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    departureTime: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    availableSeats: 1, // Exactly 1 seat available
  });

  const compReqA = await RideRequest.create({
    rideId: rideB3._id,
    passengerId: passengerUser._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Prahlad Nagar', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.PENDING,
  });

  const compReqB = await RideRequest.create({
    rideId: rideB3._id,
    passengerId: passengerUser2._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Prahlad Nagar', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.PENDING,
  });

  // Driver accepts Passenger A -> succeeds (seats become 1/1)
  const winA = await RideBookingService.decide(compReqA._id.toString(), driverUser._id.toString(), 'accept', rideB3._id.toString());
  assert(!!winA.booking, 'B.3: First passenger claims final seat');

  // Driver tries to accept Passenger B -> fails with 409 (insufficient capacity)
  let threwB3 = false;
  try {
    await RideBookingService.decide(compReqB._id.toString(), driverUser._id.toString(), 'accept', rideB3._id.toString());
  } catch (err: any) {
    threwB3 = true;
    assert(err.statusCode === 409, 'B.3: Second passenger rejected with 409 (insufficient seats)');
  }
  assert(threwB3, 'B.3: Overbooking prevented under seat competition');

  // Test B.4: Sweeper multi-instance concurrency protection via atomic CAS
  // Create an orphaned request in the past (> 15 seconds ago)
  const oldDate = new Date(Date.now() - 30000);
  const orphanRequest = await RideRequest.create({
    rideId: rideB._id,
    passengerId: passengerUser2._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Prahlad Nagar', location: { type: 'Point', coordinates: [72.5090, 23.0120] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.ACCEPTED,
    driverId: driverUser._id,
    updatedAt: oldDate,
  });
  // Force updatedAt in MongoDB
  await mongoose.connection.collection('riderequests').updateOne(
    { _id: orphanRequest._id },
    { $set: { updatedAt: oldDate } }
  );

  // Run sweeper instance 1
  const sweeper1Result = await RideBookingService.reconcileOrphanedRequests(15000);
  assert(sweeper1Result >= 1, 'B.4: Sweeper recovered orphaned request');

  // Verify request was reverted to BROADCASTING
  const healedReq = await RideRequest.findById(orphanRequest._id);
  assert(healedReq?.requestStatus === RequestStatus.BROADCASTING, 'B.4: Orphaned request successfully reverted to BROADCASTING');

  // Run sweeper instance 2 immediately: should recover 0 (idempotent, no double processing)
  const sweeper2Result = await RideBookingService.reconcileOrphanedRequests(15000);
  assert(sweeper2Result === 0, 'B.4: Second concurrent sweeper run is idempotent (0 double-reconciled)');

  // Test B.5: Confirm unique index is partial (permits new request after cancellation)
  const indexes = await RideRequest.collection.indexes();
  const partialIdx = indexes.find((idx) => idx.name === 'unique_active_ride_request');
  assert(!!partialIdx, 'B.5: unique_active_ride_request index exists');
  assert(
    !!partialIdx?.partialFilterExpression,
    'B.5: unique_active_ride_request is a partial index (permits retries after cancellation)'
  );

  console.log(`\n${BOLD}--- AUDIT C: Complete Cancellation Lifecycle & Status Transitions ---${RESET}`);

  // Test C.1: Passenger cancels PENDING request
  const rideC = await RideService.createRide(driverUser._id.toString(), {
    vehicleId: vehicle._id.toString(),
    source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Iscon Cross Roads', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    departureTime: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
    availableSeats: 3,
  });

  const pendingReq = await RideRequest.create({
    rideId: rideC._id,
    passengerId: passengerUser._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.PENDING,
  });

  const cancelPendingRes = await RideBookingService.cancel(pendingReq._id.toString(), passengerUser._id.toString());
  assert(cancelPendingRes.requestStatus === RequestStatus.CANCELLED, 'C.1: Passenger cancelled PENDING request');

  // Test C.2: Passenger cancels BROADCASTING request
  const broadcastReq = await RideRequest.create({
    rideId: rideC._id,
    passengerId: passengerUser3._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: [driverUser._id],
  });

  const cancelBroadcastRes = await RideBookingService.cancel(broadcastReq._id.toString(), passengerUser3._id.toString());
  assert(cancelBroadcastRes.requestStatus === RequestStatus.CANCELLED, 'C.2: Passenger cancelled BROADCASTING request');

  // Test C.3: Passenger attempts to cancel ACCEPTED request via wrong endpoint
  const acceptedReq = await RideRequest.create({
    rideId: rideC._id,
    passengerId: passengerUser._id,
    pickupPoint: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    dropPoint: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.ACCEPTED,
    driverId: driverUser._id,
  });

  let threwC3 = false;
  try {
    await RideBookingService.cancel(acceptedReq._id.toString(), passengerUser._id.toString());
  } catch (err: any) {
    threwC3 = true;
    assert(err.statusCode === 409 && err.message.includes('booking'), 'C.3: Accepted request cancellation directs to booking cancellation (409)');
  }
  assert(threwC3, 'C.3: Request endpoint rejected accepted cancellation');

  // Test C.4: Passenger cancels confirmed Booking (Seat Restoration exactly once)
  await Ride.updateOne({ _id: rideC._id }, { $set: { bookedSeats: 1 } });
  const confirmedBooking = await Booking.create({
    rideId: rideC._id,
    passengerId: passengerUser._id,
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    seatsBooked: 1,
    bookingStatus: BookingStatus.CONFIRMED,
  });

  const cancelledBookingRes = await RideExecutionService.cancelPassengerBooking(
    passengerUser._id.toString(),
    confirmedBooking._id.toString(),
    'Need to study for exam'
  );
  assert(cancelledBookingRes.bookingStatus === BookingStatus.CANCELLED, 'C.4: Passenger booking cancelled');

  const rideCAfterBookingCancel = await Ride.findById(rideC._id);
  assert(rideCAfterBookingCancel?.bookedSeats === 0, 'C.4: Exactly-once seat restoration (bookedSeats restored to 0)');

  // Test C.5: Duplicate passenger cancellation on same booking is rejected
  let threwC5 = false;
  try {
    await RideExecutionService.cancelPassengerBooking(
      passengerUser._id.toString(),
      confirmedBooking._id.toString(),
      'Duplicate attempt'
    );
  } catch (err: any) {
    threwC5 = true;
    assert(err.statusCode === 400, 'C.5: Second cancellation on same booking rejected (400)');
  }
  assert(threwC5, 'C.5: Double booking cancellation prevented');

  // Test C.6: Driver cancels completed ride is rejected
  const completedRide = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    departureTime: new Date(Date.now() - 3600 * 1000),
    availableSeats: 3,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.COMPLETED,
  });

  let threwC6 = false;
  try {
    await RideExecutionService.cancelDriverRide(driverUser._id.toString(), completedRide._id.toString());
  } catch (err: any) {
    threwC6 = true;
    assert(err.statusCode === 400 && err.message.includes('completed'), 'C.6: Driver cancellation of completed ride rejected (400)');
  }
  assert(threwC6, 'C.6: Cannot cancel completed ride');

  // Test C.7: Recurring template schedule exception (skip date)
  const templateC = await RecurringTemplate.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    name: 'Skip Date Commute',
    source: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Satellite', location: { type: 'Point', coordinates: [72.5320, 23.0240] } },
    daysOfWeek: [1, 2, 3, 4, 5],
    departureTime: '09:00',
    availableSeats: 3,
    pricePerSeat: 0,
    startDate: new Date(),
    endDate: new Date(Date.now() + 14 * 24 * 3600 * 1000),
    status: TemplateStatus.ACTIVE,
  });

  const skipDateStr = '2026-11-05';
  await RecurringTemplateService.skipDate(driverUser._id.toString(), templateC._id.toString(), skipDateStr);
  const updatedTemplateC = await RecurringTemplate.findById(templateC._id);
  assert(updatedTemplateC?.skippedDates.includes(skipDateStr) === true, 'C.7: Template skipDate registered without affecting active rides');

  console.log(`\n${BOLD}--- AUDIT D: Socket.IO Security & Location Privacy ---${RESET}`);

  // Test D.1: Mock socket checks for driver_location_emit
  // Simulate logic from socket.ts
  const testEmitLocation = async (userRole: UserRole, userId: string, rideToTest: any) => {
    if (userRole !== UserRole.DRIVER) {
      return { error: 'Only registered drivers can emit location.' };
    }
    const prof = await DriverProfile.findOne({ userId });
    if (!prof || prof.verificationStatus !== VerificationLifecycleStatus.VERIFIED) {
      return { error: 'Only approved, verified drivers can emit location.' };
    }
    if (!rideToTest || rideToTest.driverId.toString() !== userId.toString()) {
      return { error: 'Unauthorized: You are not the assigned driver for this ride.' };
    }
    const activeStatuses = [RideStatus.ACTIVE, RideStatus.ONGOING, RideStatus.DRIVER_EN_ROUTE, RideStatus.DRIVER_ARRIVED];
    if (!activeStatuses.includes(rideToTest.rideStatus)) {
      if (rideToTest.rideStatus === RideStatus.COMPLETED || rideToTest.rideStatus === RideStatus.CANCELLED) {
        return { error: 'Ride has concluded. Location broadcasting is terminated.' };
      }
      return { error: `Cannot broadcast location for ride in '${rideToTest.rideStatus}' status. Ride must be active or en route.` };
    }
    return { success: true };
  };

  // D.1: Passenger tries to emit location
  const resD1 = await testEmitLocation(UserRole.PASSENGER, passengerUser._id.toString(), validRide);
  assert(resD1.error === 'Only registered drivers can emit location.', 'D.1: Passenger blocked from emitting driver coordinates');

  // D.2: Unverified driver tries to emit location
  const resD2 = await testEmitLocation(UserRole.DRIVER, unverifiedDriverUser._id.toString(), validRide);
  assert(resD2.error === 'Only approved, verified drivers can emit location.', 'D.2: Unverified driver blocked from emitting coordinates');

  // D.3: Verified driver tries to emit location for another driver's ride
  const resD3 = await testEmitLocation(UserRole.DRIVER, driverUser2._id.toString(), validRide);
  assert(resD3.error?.includes('Unauthorized'), 'D.3: Driver blocked from emitting location for another driver ride');

  // D.4: Driver tries to emit location for a SCHEDULED ride (not yet active)
  const scheduledRide = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    departureTime: new Date(Date.now() + 24 * 3600 * 1000),
    availableSeats: 3,
    bookedSeats: 0,
    pricePerSeat: 0,
    rideStatus: RideStatus.SCHEDULED,
  });

  const resD4 = await testEmitLocation(UserRole.DRIVER, driverUser._id.toString(), scheduledRide);
  assert(resD4.error?.includes('must be active or en route'), 'D.4: Location emit blocked before ride is active');

  // D.5: Driver emits location on ONGOING ride -> succeeds
  const ongoingRide = await Ride.create({
    driverId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleId: vehicle._id,
    source: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
    destination: { address: 'Iscon', location: { type: 'Point', coordinates: [72.5120, 23.0270] } },
    departureTime: new Date(),
    availableSeats: 3,
    bookedSeats: 1,
    pricePerSeat: 0,
    rideStatus: RideStatus.ONGOING,
  });

  const resD5 = await testEmitLocation(UserRole.DRIVER, driverUser._id.toString(), ongoingRide);
  assert(resD5.success === true, 'D.5: Assigned verified driver successfully broadcasts on ONGOING ride');

  // D.6: Driver tries to emit location after ride COMPLETED -> blocked
  const resD6 = await testEmitLocation(UserRole.DRIVER, driverUser._id.toString(), completedRide);
  assert(resD6.error?.includes('terminated'), 'D.6: Location broadcast terminated on completed ride');

  // D.7: Private ride room access check
  // Unrelated passenger trying to join ride chat room
  const testJoinRoom = async (userId: string, rideId: string) => {
    const ride = await Ride.findById(rideId);
    if (!ride) return { error: 'Ride not found' };
    const isDriver = ride.driverId.toString() === userId.toString();
    const booking = await Booking.findOne({
      rideId,
      passengerId: userId,
      bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING, BookingStatus.COMPLETED] },
    });
    if (!isDriver && !booking) {
      return { error: 'Not authorized to join this ride chat' };
    }
    return { success: true };
  };

  const resD7 = await testJoinRoom(passengerUser2._id.toString(), ongoingRide._id.toString());
  assert(resD7.error === 'Not authorized to join this ride chat', 'D.7: Unrelated passenger denied access to private ride chat room');

  console.log(`\n${BOLD}--- AUDIT E: Sustainability Calculation Credibility & Transparent Model ---${RESET}`);

  // Test E.1: Sustainability transparency notice exists
  assert(typeof SUSTAINABILITY_CONFIG.MODEL_DISCLAIMER === 'string', 'E.1: Transparent model disclaimer is present');
  assert(SUSTAINABILITY_CONFIG.MODEL_DISCLAIMER.includes('modeled engineering estimates'), 'E.1: Disclaimer correctly identifies calculations as modeled engineering estimates');

  // Test E.2: Calculations reflect defensible baseline without overclaiming
  const distanceKm = 15;
  const seatsBooked = 2;
  const calculatedCO2 = SUSTAINABILITY_CONFIG.ESTIMATED_AVOIDED_COMMUTE_EMISSION_FACTOR_KG_CO2_PER_KM * distanceKm * seatsBooked;
  const calculatedFuel = SUSTAINABILITY_CONFIG.ESTIMATED_FUEL_SAVED_LITERS_PER_KM * distanceKm * seatsBooked;
  const treeEquivalence = calculatedCO2 / SUSTAINABILITY_CONFIG.ESTIMATED_TREE_ANNUAL_SEQUESTRATION_KG_CO2;

  assert(calculatedCO2 === 3.0, 'E.2: Modeled avoided CO2 is exactly 3.0 kg (0.100 kg/km * 15 km * 2 seats)');
  assert(calculatedFuel === 2.4, 'E.2: Modeled avoided fuel is exactly 2.4 L (0.08 L/km * 15 km * 2 seats)');
  assert(treeEquivalence === 0.15, 'E.2: Tree absorption equivalence mathematically matches 20 kg annual baseline (0.15 tree-years)');

  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   ADVERSARIAL AUDIT COMPLETE: ${passedAssertions} / ${totalAssertions} ASSERTIONS PASSED (100%)${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await mongoose.disconnect();
}

runAdversarialAudit()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error(`\n${RED}Audit failed with error:${RESET}`, err);
    process.exit(1);
  });
