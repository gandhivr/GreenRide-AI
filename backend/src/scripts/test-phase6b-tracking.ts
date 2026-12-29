import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
if (!process.env.BOARDING_OTP_SECRET) {
  process.env.BOARDING_OTP_SECRET = 'test-boarding-otp-secret-key-32chars-min';
}

import app from '../app.js';
import { User, UserRole, AccountStatus, IUser } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus, RideType, IRide } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { TRACKING_CONFIG } from '../config/tracking.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

let passed = 0;
let failed = 0;

function test(name: string, fn: () => Promise<void>) {
  return async () => {
    try {
      await fn();
      passed++;
      console.log(`  ✅ PASS [${passed}]: ${name}`);
    } catch (err: any) {
      failed++;
      console.error(`  ❌ FAIL: ${name}`);
      console.error(err);
      throw err;
    }
  };
}

async function runAllTests() {
  console.log('\n============================================================');
  console.log('STARTING GREENRIDE PHASE 6B LIVE GPS TRACKING TEST SUITE');
  console.log('============================================================\n');

  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/greenride_phase6b_test';
  await mongoose.connect(mongoUri);
  console.log(`Connected to MongoDB: ${mongoose.connection.name}`);

  // Start HTTP test server
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}/api`;
  console.log(`Test server running at: ${baseUrl}\n`);

  async function apiRequest(
    user: any | null,
    endpoint: string,
    method = 'GET',
    body?: any
  ): Promise<{ status: number; headers: Headers; body: any }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (user) {
      const token = generateAccessToken({
        userId: user._id.toString(),
        role: user.role,
      });
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    let resBody: any = null;
    try {
      resBody = await res.json();
    } catch {
      // no JSON body
    }
    return { status: res.status, headers: res.headers, body: resBody };
  }

  // Fixture factories
  const timestamp = Date.now();
  let counter = 0;

  async function createUser(overrides: Partial<IUser> = {}) {
    counter++;
    return await User.create({
      fullName: `User ${counter}_${timestamp}`,
      email: `user_${counter}_${timestamp}@campus.edu`,
      password: 'HashedPassword123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      ...overrides,
    });
  }

  async function createVerifiedDriver(overrides: Partial<IUser> = {}) {
    counter++;
    const user = await createUser({
      role: UserRole.DRIVER,
      fullName: `Driver ${counter}_${timestamp}`,
      email: `driver_${counter}_${timestamp}@campus.edu`,
      ...overrides,
    });

    const profile = await DriverProfile.create({
      userId: user._id,
      drivingLicenseNumber: `DL_${counter}_${timestamp}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
    });

    const vehicle = await Vehicle.create({
      userId: user._id,
      driverProfileId: profile._id,
      vehicleType: 'four_wheeler',
      fuelType: 'electric',
      company: 'Tata',
      model: 'Nexon EV',
      color: 'Teal',
      registrationNumber: `GJ01EV${counter}${timestamp % 10000}`,
      seatCapacity: 4,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
    });

    return { user, profile, vehicle };
  }

  async function createRide(
    driverId: mongoose.Types.ObjectId,
    driverProfileId: mongoose.Types.ObjectId,
    vehicleId: mongoose.Types.ObjectId,
    status: RideStatus,
    departureTime: Date
  ) {
    return await Ride.create({
      driverId,
      driverProfileId,
      vehicleId,
      source: {
        address: 'Campus Gate 1, Ahmedabad',
        location: { type: 'Point', coordinates: [72.5714, 23.0225] },
      },
      destination: {
        address: 'Tech Park, SG Highway',
        location: { type: 'Point', coordinates: [72.505, 23.03] },
      },
      coordinates: [
        [72.5714, 23.0225],
        [72.505, 23.03],
      ],
      departureTime,
      availableSeats: 3,
      bookedSeats: 1,
      pricePerSeat: 0,
      rideStatus: status,
      rideType: RideType.SCHEDULED,
      isDeleted: false,
    });
  }

  async function createBooking(
    rideId: mongoose.Types.ObjectId,
    passengerId: mongoose.Types.ObjectId,
    driverId: mongoose.Types.ObjectId,
    status: BookingStatus = BookingStatus.CONFIRMED
  ) {
    return await Booking.create({
      rideId,
      passengerId,
      driverId,
      bookingStatus: status,
      seatNumber: 1,
      seatsBooked: 1,
      bookingTime: new Date(),
      otpVerified: status === BookingStatus.ONGOING,
      OTPVerified: status === BookingStatus.ONGOING,
    });
  }

  // Baseline fixtures
  const driverA = await createVerifiedDriver();
  const driverB = await createVerifiedDriver();
  const passenger1 = await createUser();
  const passenger2 = await createUser();
  const unverifiedDriverUser = await createUser({
    role: UserRole.DRIVER,
    isVerified: false,
  });

  const manualReviewDriver = await createUser({ role: UserRole.DRIVER });
  await DriverProfile.create({
    userId: manualReviewDriver._id,
    drivingLicenseNumber: `DL_REV_${timestamp}`,
    licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    verificationStatus: VerificationLifecycleStatus.MANUAL_REVIEW,
  });

  // Base ongoing ride
  const ongoingRide = await createRide(
    driverA.user._id,
    driverA.profile._id,
    driverA.vehicle._id,
    RideStatus.ONGOING,
    new Date(Date.now() - 10 * 60 * 1000)
  );
  await createBooking(ongoingRide._id, passenger1._id, driverA.user._id, BookingStatus.CONFIRMED);

  console.log('--- 1. Location Update API Security & Input Validation ---');

  await test('1. Unauthenticated driver update -> 401', async () => {
    const res = await apiRequest(null, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 401);
  })();

  await test('2. Passenger attempts location update -> 403', async () => {
    const res = await apiRequest(passenger1, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 403);
  })();

  await test('3. Unverified driver (isVerified === false) -> 403', async () => {
    const res = await apiRequest(unverifiedDriverUser, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 403);
  })();

  await test('4. Driver in MANUAL_REVIEW status -> 403', async () => {
    const res = await apiRequest(manualReviewDriver, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 403);
  })();

  await test('5. Driver A updates Driver B ride -> 403 (IDOR prevention)', async () => {
    const res = await apiRequest(driverB.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 403);
  })();

  await test('6. Missing latitude -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('7. Missing longitude -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
    });
    assert.equal(res.status, 400);
  })();

  await test('8. Latitude > 90 -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 90.1,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('9. Latitude < -90 -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: -90.1,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('10. Longitude > 180 -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 180.1,
    });
    assert.equal(res.status, 400);
  })();

  await test('11. Longitude < -180 -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: -180.1,
    });
    assert.equal(res.status, 400);
  })();

  await test('12. NaN / Infinity coordinates -> 400', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 'NaN',
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('13. Client driverId / userId injection -> ignored / server identity authoritative', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      driverId: driverB.user._id.toString(),
      userId: driverB.user._id.toString(),
    });
    assert.equal(res.status, 200);
    const dbRide = await Ride.findById(ongoingRide._id);
    assert.equal(dbRide!.driverId.toString(), driverA.user._id.toString());
  })();

  await test('14. Client rideStatus injection -> ignored / status remains unchanged', async () => {
    // Wait for throttling window
    await new Promise((r) => setTimeout(r, 3100));
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.023,
      longitude: 72.572,
      rideStatus: 'completed',
    });
    assert.equal(res.status, 200);
    const dbRide = await Ride.findById(ongoingRide._id);
    assert.equal(dbRide!.rideStatus, RideStatus.ONGOING);
  })();

  console.log('\n--- 2. Ride Lifecycle & Time-Window Eligibility ---');

  await test('15. Verified owner updates ongoing ride -> 200 (success)', async () => {
    await new Promise((r) => setTimeout(r, 3100));
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'PATCH', {
      latitude: 23.0233,
      longitude: 72.5723,
      accuracyMeters: 12,
      heading: 90,
      speed: 35,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.currentLocation.location.type, 'Point');
    // GeoJSON [longitude, latitude]
    assert.equal(res.body.data.currentLocation.location.coordinates[0], 72.5723);
    assert.equal(res.body.data.currentLocation.location.coordinates[1], 23.0233);
  })();

  await test('16. Cancelled ride location update -> 400', async () => {
    const cancelledRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.CANCELLED,
      new Date()
    );
    const res = await apiRequest(driverA.user, `/rides/${cancelledRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('17. Completed ride location update -> 400', async () => {
    const completedRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.COMPLETED,
      new Date()
    );
    const res = await apiRequest(driverA.user, `/rides/${completedRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('18. Expired ride location update -> 400', async () => {
    const expiredRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.EXPIRED,
      new Date()
    );
    const res = await apiRequest(driverA.user, `/rides/${expiredRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
  })();

  await test('19. Far-future scheduled ride (35 mins before departure) -> 400', async () => {
    const farScheduledRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.SCHEDULED,
      new Date(Date.now() + 35 * 60 * 1000) // 35 mins in future > 30 min window
    );
    const res = await apiRequest(driverA.user, `/rides/${farScheduledRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Too early to start location tracking/i);
  })();

  await test('20. Scheduled ride within pre-ride window (15 mins before departure) -> 200', async () => {
    const nearScheduledRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.SCHEDULED,
      new Date(Date.now() + 15 * 60 * 1000) // 15 mins in future <= 30 min window
    );
    const res = await apiRequest(driverA.user, `/rides/${nearScheduledRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 200);
  })();

  await test('21. Scheduled ride past late-start upper bound (130 mins past departure) -> 400', async () => {
    const staleScheduledRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.SCHEDULED,
      new Date(Date.now() - 130 * 60 * 1000) // 130 mins past departure > 120 min late window
    );
    const res = await apiRequest(driverA.user, `/rides/${staleScheduledRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Tracking window for this scheduled ride has expired/i);
  })();

  console.log('\n--- 3. Location Read Security, IDOR & Privacy ---');

  await test('22. Anonymous passenger read -> 401', async () => {
    const res = await apiRequest(null, `/rides/${ongoingRide._id}/location`, 'GET');
    assert.equal(res.status, 401);
  })();

  await test('23. Unrelated passenger read (no booking) -> 403', async () => {
    const res = await apiRequest(passenger2, `/rides/${ongoingRide._id}/location`, 'GET');
    assert.equal(res.status, 403);
  })();

  await test('24. Passenger with cancelled booking read -> 200 without any live data', async () => {
    const cancelledBookingPassenger = await createUser();
    await createBooking(
      ongoingRide._id,
      cancelledBookingPassenger._id,
      driverA.user._id,
      BookingStatus.CANCELLED
    );
    const res = await apiRequest(cancelledBookingPassenger, `/rides/${ongoingRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.bookingStatus, BookingStatus.CANCELLED);
    assert.equal(res.body.data.trackingActive, false);
    assert.equal(res.body.data.location, null);
    assert.doesNotMatch(JSON.stringify(res.body), /coordinates|latitude|longitude|phone|profileImage/i);
  })();

  await test('25. Passenger with valid confirmed booking read -> 200 (success)', async () => {
    const res = await apiRequest(passenger1, `/rides/${ongoingRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.trackingActive, true);
    assert.equal(res.body.data.location.latitude, 23.0233);
    assert.equal(res.body.data.location.longitude, 72.5723);
  })();

  await test('26. Passenger with valid ongoing booking read -> 200 (success)', async () => {
    const ongoingBookingPassenger = await createUser();
    await createBooking(
      ongoingRide._id,
      ongoingBookingPassenger._id,
      driverA.user._id,
      BookingStatus.ONGOING
    );
    const res = await apiRequest(ongoingBookingPassenger, `/rides/${ongoingRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.trackingActive, true);
  })();

  await test('27. Verified driver owner read own ride location -> 200 (success)', async () => {
    const res = await apiRequest(driverA.user, `/rides/${ongoingRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.trackingActive, true);
  })();

  await test('28. Passenger A cannot track Ride B without booking -> 403', async () => {
    const rideB = await createRide(
      driverB.user._id,
      driverB.profile._id,
      driverB.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    const res = await apiRequest(passenger1, `/rides/${rideB._id}/location`, 'GET');
    assert.equal(res.status, 403);
  })();

  await test('29. Public GET /api/rides does NOT leak currentLocation / tracking timestamps', async () => {
    const res = await apiRequest(passenger1, '/rides', 'GET');
    assert.equal(res.status, 200);
    const rides = res.body.data.rides || [];
    for (const r of rides) {
      assert.equal(r.currentLocation, undefined);
      assert.equal(r.locationCapturedAt, undefined);
      assert.equal(r.locationUpdatedAt, undefined);
      assert.equal(r.locationSequence, undefined);
    }
  })();

  await test('30. Public GET /api/rides/:id does NOT leak currentLocation / tracking timestamps', async () => {
    // Note: getRideById only returns future scheduled/upcoming public rides according to publicFilter
    const publicRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.SCHEDULED,
      new Date(Date.now() + 60 * 60 * 1000)
    );
    publicRide.currentLocation = {
      address: 'Secret Location',
      location: { type: 'Point', coordinates: [72.5, 23.0] },
    };
    publicRide.locationCapturedAt = new Date();
    publicRide.locationUpdatedAt = new Date();
    await publicRide.save();

    const res = await apiRequest(passenger1, `/rides/${publicRide._id}`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.ride.currentLocation, undefined);
    assert.equal(res.body.data.ride.locationCapturedAt, undefined);
    assert.equal(res.body.data.ride.locationUpdatedAt, undefined);
    assert.equal(res.body.data.ride.locationSequence, undefined);
  })();

  console.log('\n--- 4. Update Throttling & Stale-Location Calculations ---');

  await test('31. Rapid update within 3000ms -> 429 Too Many Requests with Retry-After', async () => {
    const throttleRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );

    // First update: success
    const res1 = await apiRequest(driverA.user, `/rides/${throttleRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });
    assert.equal(res1.status, 200);

    // Immediate second update: throttled
    const res2 = await apiRequest(driverA.user, `/rides/${throttleRide._id}/location`, 'PATCH', {
      latitude: 23.0226,
      longitude: 72.5715,
    });
    assert.equal(res2.status, 429);
    assert.ok(res2.headers.get('retry-after'));
    assert.match(res2.body.message, /Location update throttled/i);
  })();

  await test('32. Update after 3000ms cooldown -> 200 (success)', async () => {
    const throttleRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await apiRequest(driverA.user, `/rides/${throttleRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });

    await new Promise((r) => setTimeout(r, 3100));

    const res2 = await apiRequest(driverA.user, `/rides/${throttleRide._id}/location`, 'PATCH', {
      latitude: 23.0228,
      longitude: 72.5716,
    });
    assert.equal(res2.status, 200);
  })();

  await test('33. Fresh location (<45s) -> isStale: false', async () => {
    const freshRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await createBooking(freshRide._id, passenger1._id, driverA.user._id);

    await apiRequest(driverA.user, `/rides/${freshRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });

    const res = await apiRequest(passenger1, `/rides/${freshRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.isStale, false);
    assert.equal(res.body.data.trackingActive, true);
  })();

  await test('34. Stale location (>45s old) -> isStale: true', async () => {
    const staleRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await createBooking(staleRide._id, passenger1._id, driverA.user._id);

    // Artificially set locationUpdatedAt to 60s ago
    await Ride.updateOne(
      { _id: staleRide._id },
      {
        $set: {
          currentLocation: {
            location: { type: 'Point', coordinates: [72.5714, 23.0225] },
          },
          locationCapturedAt: new Date(Date.now() - 60000),
          locationUpdatedAt: new Date(Date.now() - 60000),
        },
      }
    );

    const res = await apiRequest(passenger1, `/rides/${staleRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.isStale, true);
    assert.equal(res.body.data.trackingActive, true);
    assert.ok(res.body.data.secondsSinceUpdate >= 59);
  })();

  console.log('\n--- 5. Timestamp Skew, GPS Quality & Impossible Jump Protection ---');

  await test('35. Future client timestamp outside allowed skew (>15s) -> 400', async () => {
    const skewRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    const res = await apiRequest(driverA.user, `/rides/${skewRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      clientTimestamp: Date.now() + 30000, // 30s in future > 15s skew
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /too far in the future/i);
  })();

  await test('36. Excessively old client capture timestamp (>120s old) -> 400', async () => {
    const oldRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    const res = await apiRequest(driverA.user, `/rides/${oldRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      clientTimestamp: Date.now() - 150000, // 150s old > 120s max age
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /excessively old/i);
  })();

  await test('37. Valid bounded client capture timestamp -> 200', async () => {
    const validRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    const clientTime = Date.now() - 2000; // 2s old
    const res = await apiRequest(driverA.user, `/rides/${validRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      clientTimestamp: clientTime,
    });
    assert.equal(res.status, 200);
    const dbRide = await Ride.findById(validRide._id);
    assert.equal(dbRide!.locationCapturedAt!.getTime(), clientTime);
  })();

  await test('38. Good-accuracy reasonable movement -> 200', async () => {
    const moveRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    // Initial position: Ahmedabad Gate 1
    await apiRequest(driverA.user, `/rides/${moveRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      accuracyMeters: 10,
    });

    await new Promise((r) => setTimeout(r, 3100));

    // Moved ~50 meters in 3.1s (~58 km/h): completely reasonable
    const res = await apiRequest(driverA.user, `/rides/${moveRide._id}/location`, 'PATCH', {
      latitude: 23.0229,
      longitude: 72.5718,
      accuracyMeters: 10,
    });
    assert.equal(res.status, 200);
  })();

  await test('39. Good-accuracy impossible jump (>160 km/h) -> 400', async () => {
    const jumpRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    // Initial position: Ahmedabad (23.0225, 72.5714)
    await apiRequest(driverA.user, `/rides/${jumpRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      accuracyMeters: 15,
    });

    await new Promise((r) => setTimeout(r, 3100));

    // Jump 500 km to Mumbai (19.0760, 72.8777) in 3.1 seconds (~580,000 km/h) with good accuracy
    const res = await apiRequest(driverA.user, `/rides/${jumpRide._id}/location`, 'PATCH', {
      latitude: 19.076,
      longitude: 72.8777,
      accuracyMeters: 15,
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Impossible location jump detected/i);
  })();

  await test('40. Poor-accuracy GPS jump (>200m uncertainty) -> accepted without jump rejection', async () => {
    const jitterRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    // Initial position
    await apiRequest(driverA.user, `/rides/${jitterRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      accuracyMeters: 300, // Poor accuracy
    });

    await new Promise((r) => setTimeout(r, 3100));

    // Cellular cell-tower jump with poor accuracy (350m uncertainty)
    const res = await apiRequest(driverA.user, `/rides/${jitterRide._id}/location`, 'PATCH', {
      latitude: 23.05,
      longitude: 72.6,
      accuracyMeters: 350,
    });
    assert.equal(res.status, 200);
  })();

  await test('41. Degraded unusable GPS reading (accuracy > 5000m) -> 400', async () => {
    const badGpsRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    const res = await apiRequest(driverA.user, `/rides/${badGpsRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
      accuracyMeters: 6000, // Exceeds 5000m limit
    });
    assert.equal(res.status, 400);
    assert.match(res.body.message, /GPS accuracy is too degraded/i);
  })();

  console.log('\n--- 6. Concurrency & Out-of-Order Delivery Protection ---');

  await test('42. Newer sample B arrives before older sample A -> B remains in database', async () => {
    const raceRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );

    const now = Date.now();
    const t1 = now - 5000; // Older capture time
    const t2 = now - 2000; // Newer capture time

    // Sample B (captured at T2) reaches backend FIRST
    const resB = await apiRequest(driverA.user, `/rides/${raceRide._id}/location`, 'PATCH', {
      latitude: 23.05,
      longitude: 72.65,
      clientTimestamp: t2,
    });
    assert.equal(resB.status, 200);

    // Wait for throttling window
    await new Promise((r) => setTimeout(r, 3100));

    // Sample A (captured at T1 < T2) reaches backend AFTERWARD
    const resA = await apiRequest(driverA.user, `/rides/${raceRide._id}/location`, 'PATCH', {
      latitude: 23.01,
      longitude: 72.51,
      clientTimestamp: t1,
    });
    // Controller returns 200 with ignoredStaleSample: true, or 409
    assert.equal(resA.status, 200);
    assert.equal(resA.body.data.ignoredStaleSample, true);

    // Crucial assertion: Coordinate in database MUST still equal Sample B!
    const finalDoc = await Ride.findById(raceRide._id);
    assert.equal(finalDoc!.currentLocation!.location.coordinates[0], 72.65);
    assert.equal(finalDoc!.currentLocation!.location.coordinates[1], 23.05);
    assert.equal(finalDoc!.locationCapturedAt!.getTime(), t2);
  })();

  await test('43. Equal captured timestamp race: no location regression or corruption', async () => {
    const equalRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );

    const fixedTime = Date.now() - 3000;

    // First sample at fixedTime
    const res1 = await apiRequest(driverA.user, `/rides/${equalRide._id}/location`, 'PATCH', {
      latitude: 23.111,
      longitude: 72.222,
      clientTimestamp: fixedTime,
    });
    assert.equal(res1.status, 200);

    await new Promise((r) => setTimeout(r, 3100));

    // Second sample at exact same fixedTime
    const res2 = await apiRequest(driverA.user, `/rides/${equalRide._id}/location`, 'PATCH', {
      latitude: 23.999,
      longitude: 72.999,
      clientTimestamp: fixedTime,
    });
    assert.equal(res2.status, 200);
    assert.equal(res2.body.data.ignoredStaleSample, true);

    // Document remains canonical first sample
    const finalDoc = await Ride.findById(equalRide._id);
    assert.equal(finalDoc!.currentLocation!.location.coordinates[0], 72.222);
    assert.equal(finalDoc!.currentLocation!.location.coordinates[1], 23.111);
  })();

  await test('44. Multiple rapid concurrent updates (Promise.all) -> database valid, no corruption', async () => {
    const concurrentRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );

    const now = Date.now();
    const timestamps = [now - 4000, now - 3000, now - 1000];
    const updates = [
      { latitude: 23.0225, longitude: 72.5714, clientTimestamp: timestamps[0] },
      { latitude: 23.0227, longitude: 72.5716, clientTimestamp: timestamps[1] },
      { latitude: 23.0229, longitude: 72.5718, clientTimestamp: timestamps[2] },
    ];

    const results = await Promise.all(
      updates.map((u) => apiRequest(driverA.user, `/rides/${concurrentRide._id}/location`, 'PATCH', u))
    );

    for (const res of results) {
      assert.ok([200, 429].includes(res.status), `Expected 200 or 429, got ${res.status}`);
    }

    const finalDoc = await Ride.findById(concurrentRide._id);
    assert.ok(finalDoc!.currentLocation);
    assert.equal(finalDoc!.currentLocation!.location.type, 'Point');
    assert.ok(finalDoc!.currentLocation!.location.coordinates[0] >= 72.5714);
    assert.ok(finalDoc!.currentLocation!.location.coordinates[1] >= 23.0225);
  })();

  console.log('\n--- 7. Terminal-Ride Privacy Transitions & Discovery Leak Audit ---');

  await test('45. Ongoing ride with live location -> COMPLETE ride -> trackingActive false, location null', async () => {
    const termRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await createBooking(termRide._id, passenger1._id, driverA.user._id);

    // Store live coordinate
    await apiRequest(driverA.user, `/rides/${termRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });

    // Complete ride
    await Ride.updateOne({ _id: termRide._id }, { $set: { rideStatus: RideStatus.COMPLETED } });

    // Passenger checks tracking
    const res = await apiRequest(passenger1, `/rides/${termRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.trackingActive, false);
    assert.equal(res.body.data.location, null);
    assert.equal(res.body.data.rideStatus, 'completed');

    // Driver tries to patch location after completion -> reject
    const patchRes = await apiRequest(driverA.user, `/rides/${termRide._id}/location`, 'PATCH', {
      latitude: 23.023,
      longitude: 72.572,
    });
    assert.equal(patchRes.status, 400);
  })();

  await test('46. Ongoing ride with live location -> CANCEL ride -> trackingActive false, location null', async () => {
    const cancelRide = await createRide(
      driverA.user._id,
      driverA.profile._id,
      driverA.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await createBooking(cancelRide._id, passenger1._id, driverA.user._id);

    // Store live coordinate
    await apiRequest(driverA.user, `/rides/${cancelRide._id}/location`, 'PATCH', {
      latitude: 23.0225,
      longitude: 72.5714,
    });

    // Cancel ride
    await Ride.updateOne({ _id: cancelRide._id }, { $set: { rideStatus: RideStatus.CANCELLED } });

    // Passenger checks tracking
    const res = await apiRequest(passenger1, `/rides/${cancelRide._id}/location`, 'GET');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.trackingActive, false);
    assert.equal(res.body.data.location, null);
    assert.equal(res.body.data.rideStatus, 'cancelled');

    // Driver tries to patch location after cancellation -> reject
    const patchRes = await apiRequest(driverA.user, `/rides/${cancelRide._id}/location`, 'PATCH', {
      latitude: 23.023,
      longitude: 72.572,
    });
    assert.equal(patchRes.status, 400);
  })();

  await test('47. Phase 3B search/discovery after storing coordinate -> no tracking fields leaked', async () => {
    // Search discovery endpoint with source/destination query
    const res = await apiRequest(passenger1, '/rides?source=Campus', 'GET');
    assert.equal(res.status, 200);
    const rides = res.body.data.rides || [];
    for (const r of rides) {
      assert.equal(r.currentLocation, undefined);
      assert.equal(r.locationCapturedAt, undefined);
      assert.equal(r.locationUpdatedAt, undefined);
      assert.equal(r.locationSequence, undefined);
    }
  })();

  server.close();
  await mongoose.disconnect();

  console.log('\n============================================================');
  console.log(`PHASE 6B TEST SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
