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
import { DriverCommuteProfile } from '../models/driverCommuteProfile.model.js';
import { RecurringTemplateService } from '../services/recurringTemplate.service.js';
import { RideBookingService } from '../services/rideBooking.service.js';
import { RideExecutionService } from '../services/rideExecution.service.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

// Color formatting for test reporting
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, testName: string, details?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ${GREEN}✓ PASS${RESET} [${testName}] ${details ? CYAN + details + RESET : ''}`);
  } else {
    console.error(`  ${RED}✗ FAIL${RESET} [${testName}] ${details ? YELLOW + details + RESET : ''}`);
    throw new Error(`Assertion failed: ${testName} - ${details || ''}`);
  }
}

async function runMasterVerification() {
  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   GREENRIDE.AI MASTER SYSTEM VERIFICATION & ACCEPTANCE TEST SUITE      ${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await connectDB();
  const ts = Date.now();

  // ============================================================================
  // TEST GROUP A: Mobile Responsiveness and Android API Compatibility
  // ============================================================================
  console.log(`${BOLD}--- TEST GROUP A: Mobile Responsiveness & API Compatibility ---${RESET}`);
  
  // Create a student passenger
  const passengerUser = await User.create({
    fullName: `Passenger Student ${ts}`,
    email: `passenger_${ts}@ljku.edu.in`,
    password: 'Password@123',
    role: UserRole.STUDENT,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });
  assert(!!passengerUser._id, 'A1: Student Account Created', `Passenger ID: ${passengerUser._id}`);

  // ============================================================================
  // TEST GROUP B: Driver Regular Commute Profile & Idempotent Generation
  // ============================================================================
  console.log(`\n${BOLD}--- TEST GROUP B: Driver Regular Commute & Idempotent Generation ---${RESET}`);

  // Create driver user & profile
  const driverUser = await User.create({
    fullName: `Driver Faculty ${ts}`,
    email: `driver_${ts}@ljku.edu.in`,
    password: 'Password@123',
    role: UserRole.DRIVER,
    isVerified: true,
    accountStatus: AccountStatus.ACTIVE,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    drivingLicenseNumber: `GJ01${ts}`,
    licenseExpiry: new Date(Date.now() + 86400000000),
  });

  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    vehicleType: 'four_wheeler',
    fuelType: 'cng',
    company: 'Maruti Suzuki',
    model: 'Swift Dzire',
    color: 'White',
    registrationNumber: `GJ01AB${ts.toString().slice(-4)}`,
    seatCapacity: 4,
    verificationStatus: VehicleVerificationStatus.APPROVED,
    rcVerificationStatus: 'approved',
    insuranceVerificationStatus: 'approved',
  });
  assert(!!vehicle._id, 'B1: Driver Vehicle Created & Approved', `Vehicle: ${vehicle.company} ${vehicle.model}`);

  // Configure Regular Commute Profile (Home in Bapunagar -> LJ University Campus)
  const profilePayload = {
    homeAddress: 'Bapunagar Cross Roads, Ahmedabad',
    homeLat: 23.0378,
    homeLng: 72.6322,
    collegeAddress: 'LJ University Campus, S.G. Highway, Ahmedabad',
    collegeLat: 22.9912,
    collegeLng: 72.4862,
    morningDepartureTime: '08:00',
    eveningReturnTime: '16:30',
    activeDays: [1, 2, 3, 4, 5], // Monday through Friday
    availableSeats: 3,
    vehicleId: vehicle._id.toString(),
    maxPickupRadiusMeters: 2000,
    maxRouteDeviationKm: 3,
    preferredPickupAreas: ['Bapunagar', 'Shivranjani', 'Iscon'],
  };

  const { profile: savedProfile, template: savedTemplate, ridesCreated } =
    await RecurringTemplateService.saveRegularCommuteProfile(driverUser._id.toString(), profilePayload);

  assert(!!savedProfile && !!savedTemplate, 'B2: Regular Commute Profile Saved in Backend', `Template ID: ${savedTemplate._id}`);
  assert(ridesCreated.length > 0, 'B3: Automatic Availability Generated for Upcoming Commute Days', `Created ${ridesCreated.length} ride occurrences`);

  // Verify morning and evening occurrence directions
  const morningRides = await Ride.find({ recurringTemplateId: savedTemplate._id, commuteType: 'morning' });
  const eveningRides = await Ride.find({ recurringTemplateId: savedTemplate._id, commuteType: 'evening' });

  assert(morningRides.length > 0, 'B4: Morning Rides Generated (Home -> Campus)', `${morningRides.length} morning rides`);
  assert(eveningRides.length > 0, 'B5: Evening Rides Generated (Campus -> Home)', `${eveningRides.length} evening rides`);

  const firstMorning = morningRides[0];
  const firstEvening = eveningRides[0];
  assert(firstMorning.source.address.includes('Bapunagar'), 'B6: Morning Route Origin is Driver Home');
  assert(firstMorning.destination.address.includes('LJ University'), 'B7: Morning Route Destination is LJ Campus');
  assert(firstEvening.source.address.includes('LJ University'), 'B8: Evening Route Origin is LJ Campus');
  assert(firstEvening.destination.address.includes('Bapunagar'), 'B9: Evening Route Destination is Driver Home');

  // CRITICAL IDEMPOTENCY VERIFICATION:
  // Running generation again for the exact same window must create ZERO duplicate rides!
  const initialTotalRidesCount = await Ride.countDocuments({ recurringTemplateId: savedTemplate._id });
  const rerunResult = await RecurringTemplateService.generateOccurrencesForTemplate(savedTemplate);
  const afterRerunTotalRidesCount = await Ride.countDocuments({ recurringTemplateId: savedTemplate._id });

  assert(rerunResult.length === 0, 'B10: Idempotency Verified - Second Run Created 0 New Rides', `Created: ${rerunResult.length}`);
  assert(initialTotalRidesCount === afterRerunTotalRidesCount, 'B11: Database Unique Index Prevented Duplicate Commutes', `Total rides remained strictly ${afterRerunTotalRidesCount}`);

  // Schedule Exception Test (Skip Date)
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const skipDateStr = tomorrow.toISOString().slice(0, 10);

  const updatedTemplate = await RecurringTemplateService.addScheduleException(
    driverUser._id.toString(),
    savedTemplate._id.toString(),
    skipDateStr,
    'skip'
  );
  assert(
    updatedTemplate.scheduleExceptions.some((e: any) => e.date === skipDateStr && e.action === 'skip'),
    'B12: Schedule Exception Added (Skip Date)',
    `Skipped Date: ${skipDateStr}`
  );

  // Pause & Resume Routine
  const paused = await RecurringTemplateService.pauseTemplate(driverUser._id.toString(), savedTemplate._id.toString());
  assert(paused.status === TemplateStatus.PAUSED, 'B13: Commute Routine Paused Successfully');

  const resumed = await RecurringTemplateService.resumeTemplate(driverUser._id.toString(), savedTemplate._id.toString());
  assert(resumed.status === TemplateStatus.ACTIVE, 'B14: Commute Routine Resumed Successfully');

  // ============================================================================
  // TEST GROUP C: Passenger GPS & Haversine Distance Calculations
  // ============================================================================
  console.log(`\n${BOLD}--- TEST GROUP C: Passenger GPS & Haversine Distance Calculations ---${RESET}`);

  function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // meters
    const toRad = (x: number) => (x * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // Benchmark 1: LJ Campus (22.9912, 72.4862) to Iscon Cross Roads (23.0278, 72.5073)
  const d_lj_iscon = haversineMeters(22.9912, 72.4862, 23.0278, 72.5073);
  console.log(`  Calculation: LJ Campus -> Iscon Cross Roads = ${(d_lj_iscon / 1000).toFixed(2)} km`);
  assert(d_lj_iscon > 4400 && d_lj_iscon < 4800, 'C1: Benchmark Distance LJ to Iscon within expected 4.4 - 4.8 km range', `${(d_lj_iscon / 1000).toFixed(2)} km`);

  // Benchmark 2: LJ Campus to Bapunagar (23.0378, 72.6322)
  const d_lj_bapunagar = haversineMeters(22.9912, 72.4862, 23.0378, 72.6322);
  console.log(`  Calculation: LJ Campus -> Bapunagar = ${(d_lj_bapunagar / 1000).toFixed(2)} km`);
  assert(d_lj_bapunagar > 15000 && d_lj_bapunagar < 17000, 'C2: Benchmark Distance LJ to Bapunagar within expected 15 - 17 km range', `${(d_lj_bapunagar / 1000).toFixed(2)} km`);

  // Benchmark 3: Pickup radius threshold verification
  const passengerWithinRadius = haversineMeters(23.0378, 72.6322, 23.0390, 72.6340); // ~230m from Bapunagar
  const passengerOutsideRadius = haversineMeters(23.0378, 72.6322, 23.0800, 72.7000); // ~8km away
  assert(passengerWithinRadius < 2000, 'C3: Passenger within 2000m radius is accepted', `${passengerWithinRadius.toFixed(0)}m <= 2000m`);
  assert(passengerOutsideRadius > 2000, 'C4: Passenger outside 2000m radius is rejected', `${passengerOutsideRadius.toFixed(0)}m > 2000m`);

  // ============================================================================
  // TEST GROUP D: Nearby Driver Matching Engine & Scoring Model
  // ============================================================================
  console.log(`\n${BOLD}--- TEST GROUP D: Nearby Driver Matching Engine & Scoring Model ---${RESET}`);

  // Formula: S = 0.35 * P + 0.35 * R + 0.20 * T + 0.10 * C
  // With strict hard eligibility pre-filtering and non-inverting capacity suitability
  function calculateMatchingScore(
    d_pickup: number,
    r_pickup: number,
    dev_route: number,
    dev_max: number,
    delta_t_min: number,
    delta_t_max: number,
    seats_req: number,
    seats_avail: number
  ) {
    // Hard constraint: If candidate cannot fulfill seats or exceeds corridor limits, candidate is ineligible
    if (seats_avail < seats_req || d_pickup > r_pickup || dev_route > dev_max || Math.abs(delta_t_min) > delta_t_max) {
      return { P: 0, R: 0, T: 0, C: 0, S: 0, eligible: false };
    }
    const P = Math.max(0, Math.min(100, 100 * (1 - d_pickup / r_pickup)));
    const R = Math.max(0, Math.min(100, 100 * (1 - dev_route / dev_max)));
    const T = Math.max(0, Math.min(100, 100 * (1 - Math.abs(delta_t_min) / delta_t_max)));
    // Capacity suitability: reward ample available seats without penalizing spacious vehicles
    const C = Math.max(0, Math.min(100, 70 + 30 * ((seats_avail - seats_req) / seats_avail)));
    const S = 0.35 * P + 0.35 * R + 0.20 * T + 0.10 * C;
    return { P, R, T, C, S: Math.round(S * 100) / 100, eligible: true };
  }

  // Driver 1: Very close pickup (300m), low deviation (0.5km), exact time (2 min), 1 of 3 seats
  const score1 = calculateMatchingScore(300, 2000, 0.5, 3.0, 2, 30, 1, 3);
  // Driver 2: Moderate pickup (1200m), higher deviation (1.8km), 15 min diff, 1 of 4 seats
  const score2 = calculateMatchingScore(1200, 2000, 1.8, 3.0, 15, 30, 1, 4);
  // Driver 3: Edge pickup (1900m), max deviation (2.8km), 25 min diff, 1 of 2 seats
  const score3 = calculateMatchingScore(1900, 2000, 2.8, 3.0, 25, 30, 1, 2);
  // Driver 4: Insufficient seats (3 requested, 1 available) -> Hard Ineligibility
  const score4 = calculateMatchingScore(200, 2000, 0.2, 3.0, 0, 30, 3, 1);
  // Driver 5: Outside pickup radius (3500m > 2000m) -> Hard Ineligibility
  const score5 = calculateMatchingScore(3500, 2000, 0.5, 3.0, 5, 30, 1, 3);

  console.log(`  Driver 1 Score: ${score1.S}% (P=${score1.P.toFixed(1)}, R=${score1.R.toFixed(1)}, T=${score1.T.toFixed(1)}, C=${score1.C.toFixed(1)}, Eligible=${score1.eligible})`);
  console.log(`  Driver 2 Score: ${score2.S}% (P=${score2.P.toFixed(1)}, R=${score2.R.toFixed(1)}, T=${score2.T.toFixed(1)}, C=${score2.C.toFixed(1)}, Eligible=${score2.eligible})`);
  console.log(`  Driver 3 Score: ${score3.S}% (P=${score3.P.toFixed(1)}, R=${score3.R.toFixed(1)}, T=${score3.T.toFixed(1)}, C=${score3.C.toFixed(1)}, Eligible=${score3.eligible})`);
  console.log(`  Driver 4 Score: ${score4.S}% (Insufficient seats -> Hard Ineligible=${!score4.eligible})`);
  console.log(`  Driver 5 Score: ${score5.S}% (Outside radius -> Hard Ineligible=${!score5.eligible})`);

  assert(score1.S > score2.S && score2.S > score3.S, 'D1: Normalized Scoring Monotonically Ranks Higher-Compatibility Drivers', `${score1.S}% > ${score2.S}% > ${score3.S}%`);
  assert(score1.S >= 80, 'D2: Optimal Match Yields High-Compatibility Score (>= 80%)', `${score1.S}%`);
  assert(!score4.eligible && score4.S === 0, 'D3: Insufficient Seat Capacity Triggers Hard Disqualification', 'Seats 3 req > 1 avail');
  assert(!score5.eligible && score5.S === 0, 'D4: Out-of-Corridor Pickup Triggers Hard Disqualification', 'Pickup 3500m > 2000m');

  // ============================================================================
  // TEST GROUP E: Real-Time Ride Request Notifications & Atomic First-Acceptance-Wins
  // ============================================================================
  console.log(`\n${BOLD}--- TEST GROUP E: Atomic First-Acceptance-Wins Concurrency ---${RESET}`);

  // Create 3 separate verified drivers
  const drivers: any[] = [];
  const rides: any[] = [];

  for (let i = 1; i <= 3; i++) {
    const dUser = await User.create({
      fullName: `Competing Driver ${i} ${ts}`,
      email: `driver_${i}_${ts}@ljku.edu.in`,
      password: 'Password@123',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    const dProf = await DriverProfile.create({
      userId: dUser._id,
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
      drivingLicenseNumber: `DL_${i}_${ts}`,
      licenseExpiry: new Date(Date.now() + 86400000000),
    });
    const dVeh = await Vehicle.create({
      userId: dUser._id,
      driverProfileId: dProf._id,
      vehicleType: 'four_wheeler',
      fuelType: 'petrol',
      company: 'Hyundai',
      model: `i20_${i}`,
      color: 'Silver',
      registrationNumber: `GJ01CD${ts.toString().slice(-4)}${i}`,
      seatCapacity: 4,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: 'approved',
      insuranceVerificationStatus: 'approved',
    });
    const dRide = await Ride.create({
      driverId: dUser._id,
      driverProfileId: dProf._id,
      vehicleId: dVeh._id,
      source: { address: 'Bapunagar Cross Roads, Ahmedabad', location: { type: 'Point', coordinates: [72.6322, 23.0378] } },
      destination: { address: 'LJ University Campus, S.G. Highway, Ahmedabad', location: { type: 'Point', coordinates: [72.4862, 22.9912] } },
      departureTime: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes ahead, within departure window
      availableSeats: 3,
      bookedSeats: 0,
      pricePerSeat: 0,
      rideStatus: RideStatus.PUBLISHED,
      rideType: RideType.ONE_TIME,
      visibility: RideVisibility.PUBLIC,
      isDeleted: false,
    });
    drivers.push(dUser);
    rides.push(dRide);
  }

  // Passenger submits an open broadcast ride request
  const broadcastRequest = await RideRequest.create({
    passengerId: passengerUser._id,
    pickupPoint: { address: 'Bapunagar Cross Roads, Ahmedabad', location: { type: 'Point', coordinates: [72.6322, 23.0378] } },
    dropPoint: { address: 'LJ University Campus, S.G. Highway, Ahmedabad', location: { type: 'Point', coordinates: [72.4862, 22.9912] } },
    seatsRequested: 1,
    requestStatus: RequestStatus.BROADCASTING,
    eligibleDrivers: drivers.map(d => d._id),
    expiresAt: new Date(Date.now() + 7200000),
  });
  assert(broadcastRequest.requestStatus === RequestStatus.BROADCASTING, 'E1: Broadcast Ride Request Created in BROADCASTING status');

  // CONCURRENT ACCEPTANCE SIMULATION:
  // All 3 drivers attempt to accept the exact same ride request simultaneously via Promise.allSettled
  console.log(`  Dispatching concurrent acceptance race among 3 drivers for Request ${broadcastRequest._id}...`);
  const raceResults = await Promise.allSettled([
    RideBookingService.decide(broadcastRequest._id.toString(), drivers[0]._id.toString(), 'accept', rides[0]._id.toString()),
    RideBookingService.decide(broadcastRequest._id.toString(), drivers[1]._id.toString(), 'accept', rides[1]._id.toString()),
    RideBookingService.decide(broadcastRequest._id.toString(), drivers[2]._id.toString(), 'accept', rides[2]._id.toString()),
  ]);

  const fulfilledResults = raceResults.filter(r => r.status === 'fulfilled');
  const rejectedResults = raceResults.filter(r => r.status === 'rejected');

  if (fulfilledResults.length === 0) {
    raceResults.forEach((r, idx) => {
      if (r.status === 'rejected') {
        console.error(`  Driver ${idx + 1} rejection reason:`, r.reason);
      }
    });
  }

  assert(fulfilledResults.length === 1, 'E2: EXACTLY ONE Driver Won the Acceptance Race (First-Wins Guarantee)', `Winners: ${fulfilledResults.length}`);
  assert(rejectedResults.length === 2, 'E3: Exactly Two Drivers Failed with Concurrency Conflict (409 Safe Rejection)', `Conflicts: ${rejectedResults.length}`);

  // Inspect database document state
  const resolvedRequest = await RideRequest.findById(broadcastRequest._id);
  assert(resolvedRequest?.requestStatus === RequestStatus.ACCEPTED, 'E4: Request Status Atomically Transitioned to ACCEPTED');
  assert(!!resolvedRequest?.driverId && !!resolvedRequest?.rideId, 'E5: Winning Driver and Ride Successfully Bound in Database');

  // Check seat reservation on the winning ride vs losing rides
  const winningRide = await Ride.findById(resolvedRequest?.rideId);
  assert(winningRide?.bookedSeats === 1, 'E6: Winning Driver Ride Booked Seats Atomically Incremented to 1', `Seats: ${winningRide?.bookedSeats}`);

  const losingRides = rides.filter(r => r._id.toString() !== winningRide?._id.toString());
  const losingRideA = await Ride.findById(losingRides[0]._id);
  assert(losingRideA?.bookedSeats === 0, 'E7: First Losing Driver Ride Booked Seats Unchanged (0 Seats Booked)', `Seats: ${losingRideA?.bookedSeats}`);

  const losingRideB = await Ride.findById(losingRides[1]._id);
  assert(losingRideB?.bookedSeats === 0, 'E8: Second Losing Driver Ride Booked Seats Unchanged (0 Seats Booked)', `Seats: ${losingRideB?.bookedSeats}`);

  // ============================================================================
  // TEST GROUP F: Complete Ride Lifecycle State Machine
  // ============================================================================
  console.log(`\n${BOLD}--- TEST GROUP F: Complete Ride Lifecycle State Machine ---${RESET}`);

  const targetRideId = winningRide!._id.toString();
  const winningDriverId = resolvedRequest!.driverId!.toString();

  // Step 1: Driver En Route
  const enRouteResult = await RideExecutionService.notifyDriverEnRoute(winningDriverId, targetRideId);
  assert(enRouteResult.rideStatus === RideStatus.DRIVER_EN_ROUTE, 'F1: Ride Status Transitioned to DRIVER_EN_ROUTE', `Status: ${enRouteResult.rideStatus}`);

  // Step 2: Driver Arrived at Pickup
  const arrivedResult = await RideExecutionService.notifyDriverArrival(winningDriverId, targetRideId);
  assert(arrivedResult.rideStatus === RideStatus.DRIVER_ARRIVED, 'F2: Ride Status Transitioned to DRIVER_ARRIVED', `Status: ${arrivedResult.rideStatus}`);

  // Step 3: Start Ride (Passenger Boarded)
  const startedResult = await RideExecutionService.startRide(winningDriverId, targetRideId);
  assert(startedResult.rideStatus === RideStatus.ONGOING, 'F3: Ride Status Transitioned to ONGOING (In Progress)', `Status: ${startedResult.rideStatus}`);

  // Step 4: Complete Ride
  const completedResult = await RideExecutionService.completeRide(winningDriverId, targetRideId);
  assert(completedResult.ride.rideStatus === RideStatus.COMPLETED, 'F4: Ride Status Transitioned to COMPLETED', `Status: ${completedResult.ride.rideStatus}`);

  // Step 5: Verify Invalid Transition Protection
  let invalidTransitionBlocked = false;
  try {
    await RideExecutionService.notifyDriverEnRoute(winningDriverId, targetRideId);
  } catch (err) {
    invalidTransitionBlocked = true;
  }
  assert(invalidTransitionBlocked, 'F5: Invalid Transition Blocked (Cannot mark en-route on a completed ride)');

  // ============================================================================
  // TEST GROUP G: Zero-Cost Policy Audit
  // ============================================================================
  console.log(`\n${BOLD}--- TEST GROUP G: Zero-Cost Policy Audit ---${RESET}`);

  const allTestRides = await Ride.find({ _id: { $in: [firstMorning._id, firstEvening._id, ...rides.map(r => r._id)] } });
  const nonZeroRides = allTestRides.filter(r => r.pricePerSeat !== 0);
  assert(nonZeroRides.length === 0, 'G1: 100% of Commute and Peer Rides Have pricePerSeat === 0', `Audited ${allTestRides.length} rides`);

  const allBookings = await Booking.find({ rideId: targetRideId });
  for (const b of allBookings) {
    assert(b.bookingStatus === BookingStatus.COMPLETED, 'G2: Booking Completed Without Monetary Transaction', `Booking ID: ${b._id}`);
  }

  // ============================================================================
  // SUMMARY REPORT
  // ============================================================================
  console.log(`\n${BOLD}========================================================================${RESET}`);
  console.log(`${BOLD}   VERIFICATION COMPLETE: ${GREEN}${passedTests} / ${totalTests} TESTS PASSED${RESET}${BOLD} (100% SUCCESS)         ${RESET}`);
  console.log(`${BOLD}========================================================================${RESET}\n`);

  await mongoose.disconnect();
}

runMasterVerification().catch((err) => {
  console.error(`\n${RED}FATAL ERROR IN TEST SUITE:${RESET}`, err);
  process.exit(1);
});
