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
import { User, UserRole, AdminRole, AccountStatus, IUser } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus, RideType } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { SOS, ISOS, EmergencyStatus } from '../models/sos.model.js';
import { Notification } from '../models/notification.model.js';
import { EmailService } from '../services/email.service.js';
import { SosService } from '../services/sos.service.js';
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
  console.log('STARTING GREENRIDE PHASE 6A EMERGENCY SOS TEST SUITE');
  console.log('============================================================\n');

  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/greenride_phase6a_test';
  await mongoose.connect(mongoUri);
  console.log(`Connected to MongoDB: ${mongoose.connection.name}`);

  // 1. Build and verify SOS collection indexes
  await SOS.init();
  const indexes = await SOS.collection.indexes();
  console.log(`SOS indexes count: ${indexes.length}`);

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
  ): Promise<{ status: number; body: any }> {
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
    return { status: res.status, body: resBody };
  }

  // Fixture factories
  const timestamp = Date.now();
  let counter = 0;

  async function createUser(overrides: Partial<IUser> = {}) {
    counter++;
    return await User.create({
      fullName: `Test User ${counter}_${timestamp}`,
      email: `user_${counter}_${timestamp}@campus.edu`,
      password: 'HashedPassword123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      ...overrides,
    });
  }

  async function createVerifiedDriver() {
    counter++;
    const user = await createUser({
      role: UserRole.DRIVER,
      fullName: `Driver User ${counter}_${timestamp}`,
      email: `driver_${counter}_${timestamp}@campus.edu`,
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
        location: { type: 'Point', coordinates: [72.5065, 23.0338] },
      },
      departureTime,
      availableSeats: 3,
      totalSeats: 3,
      bookedSeats: 0,
      pricePerSeat: 0, // rides are free (model enforces max 0)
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
      seatsBooked: 1,
      totalPrice: 50,
      bookingStatus: status,
      rideOTP: '123456',
      pickupLocation: {
        address: 'Campus Gate 1',
        location: { type: 'Point', coordinates: [72.5714, 23.0225] },
      },
      dropoffLocation: {
        address: 'Tech Park',
        location: { type: 'Point', coordinates: [72.5065, 23.0338] },
      },
    });
  }

  try {
    // -------------------------------------------------------------
    // 1. Partial Unique Index Verification
    // -------------------------------------------------------------
    await test('Index Audit: Partial Unique Index on { rideId: 1, userId: 1 } for active statuses', async () => {
      const sosIndexes = await SOS.collection.indexes();
      const uniqueIdx = sosIndexes.find(
        (idx) => idx.key && idx.key.rideId === 1 && idx.key.userId === 1
      );
      assert(uniqueIdx, 'Partial unique index on { rideId: 1, userId: 1 } must exist');
      assert.equal(uniqueIdx.unique, true, 'Index must be marked unique');
      assert(uniqueIdx.partialFilterExpression, 'Index must have partialFilterExpression');
      const inStatuses = uniqueIdx.partialFilterExpression.emergencyStatus?.$in;
      assert(Array.isArray(inStatuses), 'emergencyStatus $in filter must be an array');
      assert(inStatuses.includes('triggered'), 'Filter must include triggered');
      assert(inStatuses.includes('acknowledged'), 'Filter must include acknowledged');
      assert(!inStatuses.includes('resolved'), 'Filter must NOT include resolved');
      assert(!inStatuses.includes('false_alarm'), 'Filter must NOT include false_alarm');
    })();

    // -------------------------------------------------------------
    // 2. Authentication and Authorization Guards
    // -------------------------------------------------------------
    const driver1 = await createVerifiedDriver();
    const student1 = await createUser();
    const adminUser = await createUser({ role: UserRole.ADMIN, adminRole: AdminRole.SYSTEM_ADMIN, email: `admin_${timestamp}@campus.edu` });

    // Ongoing ride
    const ongoingRide = await createRide(
      driver1.user._id,
      driver1.profile._id,
      driver1.vehicle._id,
      RideStatus.ONGOING,
      new Date(Date.now() - 15 * 60 * 1000)
    );
    const validBooking1 = await createBooking(
      ongoingRide._id,
      student1._id,
      driver1.user._id,
      BookingStatus.CONFIRMED
    );

    await test('Auth Guard: Unauthenticated request rejected with 401', async () => {
      const res = await apiRequest(null, `/rides/${ongoingRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    })();

    await test('Auth Guard: Inactive/suspended user rejected with 403', async () => {
      const suspendedUser = await createUser({ accountStatus: AccountStatus.SUSPENDED });
      const res = await apiRequest(suspendedUser, `/rides/${ongoingRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 403);
    })();

    await test('Auth Guard: Blocked account (accountStatus = BLOCKED) explicitly rejected with 403', async () => {
      const blockedUser = await createUser({ accountStatus: AccountStatus.BLOCKED });
      const res = await apiRequest(blockedUser, `/rides/${ongoingRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 403);
    })();

    await test('Ride Guard: Malformed rideId returns 400', async () => {
      const res = await apiRequest(student1, `/rides/invalid-hex-id/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 400);
    })();

    await test('Ride Guard: Non-existent rideId returns 404', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await apiRequest(student1, `/rides/${nonExistentId}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 404);
    })();

    // -------------------------------------------------------------
    // 3. Ineligible Ride Statuses (Terminal Rides Explicit Matrix)
    // -------------------------------------------------------------
    await test('Ride Status Guard: Cancelled ride (RideStatus.CANCELLED) explicitly rejected with 400', async () => {
      const cancelledRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.CANCELLED,
        new Date(Date.now() - 3600000)
      );
      await createBooking(cancelledRide._id, student1._id, driver1.user._id, BookingStatus.CONFIRMED);
      const res = await apiRequest(student1, `/rides/${cancelledRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 400);
      assert(res.body.message.includes('cancelled'));
    })();

    await test('Ride Status Guard: Completed ride (RideStatus.COMPLETED) explicitly rejected with 400', async () => {
      const completedRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.COMPLETED,
        new Date(Date.now() - 3600000)
      );
      await createBooking(completedRide._id, student1._id, driver1.user._id, BookingStatus.CONFIRMED);
      const res = await apiRequest(student1, `/rides/${completedRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 400);
      assert(res.body.message.includes('completed'));
    })();

    await test('Ride Status Guard: Expired ride (RideStatus.EXPIRED) explicitly rejected with 400', async () => {
      const expiredRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.EXPIRED,
        new Date(Date.now() - 3600000)
      );
      await createBooking(expiredRide._id, student1._id, driver1.user._id, BookingStatus.CONFIRMED);
      const res = await apiRequest(student1, `/rides/${expiredRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 400);
      assert(res.body.message.includes('expired'));
    })();

    // -------------------------------------------------------------
    // 4. Pre-Ride Time Window Enforcement (Lower Bound -60m, Upper Bound +120m)
    // -------------------------------------------------------------
    await test('Time Window: Scheduled ride too early (>60 mins prior) rejected with 400', async () => {
      // 90 minutes in future
      const futureRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.SCHEDULED,
        new Date(Date.now() + 90 * 60 * 1000)
      );
      await createBooking(futureRide._id, student1._id, driver1.user._id, BookingStatus.CONFIRMED);

      const res = await apiRequest(student1, `/rides/${futureRide._id}/sos`, 'POST', {
        emergencyType: 'accident',
      });
      assert.equal(res.status, 400);
      assert(res.body.message.includes('Too early'));
    })();

    await test('Time Window: Stale scheduled ride past upper window (>120 mins past) rejected with 400', async () => {
      // 130 minutes in past but still scheduled
      const staleRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.SCHEDULED,
        new Date(Date.now() - 130 * 60 * 1000)
      );
      await createBooking(staleRide._id, student1._id, driver1.user._id, BookingStatus.CONFIRMED);

      const res = await apiRequest(student1, `/rides/${staleRide._id}/sos`, 'POST', {
        emergencyType: 'accident',
      });
      assert.equal(res.status, 400);
      assert(res.body.message.includes('departure window has expired'));
    })();

    await test('Time Window: Scheduled ride within pre-ride window (30 mins prior) allowed', async () => {
      const validPreRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.SCHEDULED,
        new Date(Date.now() + 30 * 60 * 1000)
      );
      await createBooking(validPreRide._id, student1._id, driver1.user._id, BookingStatus.CONFIRMED);

      const res = await apiRequest(student1, `/rides/${validPreRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        message: 'Pre-departure emergency at pickup gate',
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.incident.emergencyStatus, 'triggered');
    })();

    // -------------------------------------------------------------
    // 5. Backend Role Derivation & Eligibility
    // -------------------------------------------------------------
    const studentUnrelated = await createUser();
    await test('Role Guard: Passenger without booking rejected with 403', async () => {
      const res = await apiRequest(studentUnrelated, `/rides/${ongoingRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 403);
      assert(res.body.message.includes('do not have a booking'));
    })();

    await test('Role Guard: Passenger with cancelled booking rejected with 403', async () => {
      const studentCancelled = await createUser();
      await createBooking(ongoingRide._id, studentCancelled._id, driver1.user._id, BookingStatus.CANCELLED);

      const res = await apiRequest(studentCancelled, `/rides/${ongoingRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(res.status, 403);
      assert(res.body.message.includes('booking in status'));
    })();

    await test('Role Guard: Unverified driver profile rejected with 403', async () => {
      const driverUnverified = await createUser({ role: UserRole.DRIVER });
      const unverifiedProfile = await DriverProfile.create({
        userId: driverUnverified._id,
        drivingLicenseNumber: `DL_UNVER_${timestamp}`,
        licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        verificationStatus: VerificationLifecycleStatus.MANUAL_REVIEW,
      });
      const unverifiedVehicle = await Vehicle.create({
        userId: driverUnverified._id,
        driverProfileId: unverifiedProfile._id,
        vehicleType: 'two_wheeler',
        fuelType: 'petrol',
        company: 'Honda',
        model: 'Activa',
        registrationNumber: `GJ01XX${timestamp % 10000}`,
        seatCapacity: 1,
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      });
      const unverifiedRide = await createRide(
        driverUnverified._id,
        unverifiedProfile._id,
        unverifiedVehicle._id,
        RideStatus.ONGOING,
        new Date()
      );

      const res = await apiRequest(driverUnverified, `/rides/${unverifiedRide._id}/sos`, 'POST', {
        emergencyType: 'unsafe_driving',
      });
      assert.equal(res.status, 403);
    })();

    await test('Role Derivation: Verified driver riding as passenger gets derived role "passenger"', async () => {
      const driver2 = await createVerifiedDriver();
      await createBooking(ongoingRide._id, driver2.user._id, driver1.user._id, BookingStatus.CONFIRMED);

      const res = await apiRequest(driver2.user, `/rides/${ongoingRide._id}/sos`, 'POST', {
        emergencyType: 'harassment',
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.incident.actorRole, 'passenger');
    })();

    await test('Role Derivation: Verified owning driver triggers SOS on eligible ride inside window -> 201 & actorRole "driver"', async () => {
      const owningDriverRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      const res = await apiRequest(driver1.user, `/rides/${owningDriverRide._id}/sos`, 'POST', {
        emergencyType: 'accident',
        message: 'Driver reported vehicle breakdown / accident on highway',
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.incident.actorRole, 'driver');
      assert.equal(res.body.data.incident.emergencyStatus, 'triggered');
    })();

    // -------------------------------------------------------------
    // 6. Coordinates & Payload Validation (Atomic Pair & Bounds)
    // -------------------------------------------------------------
    const studentCoords = await createUser();
    const coordsRide = await createRide(
      driver1.user._id,
      driver1.profile._id,
      driver1.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await createBooking(coordsRide._id, studentCoords._id, driver1.user._id, BookingStatus.CONFIRMED);

    await test('Zod Refine: Latitude provided without Longitude rejected with 400', async () => {
      const res = await apiRequest(studentCoords, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        latitude: 23.0225,
      });
      assert.equal(res.status, 400);
      assert(JSON.stringify(res.body).includes('Both latitude and longitude must be provided together'));
    })();

    await test('Zod Refine: Longitude provided without Latitude rejected with 400', async () => {
      const res = await apiRequest(studentCoords, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        longitude: 72.5714,
      });
      assert.equal(res.status, 400);
    })();

    await test('Bounds Check: Out-of-bounds latitude (>90) rejected with 400', async () => {
      const res = await apiRequest(studentCoords, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        latitude: 91.5,
        longitude: 72.5714,
      });
      assert.equal(res.status, 400);
    })();

    await test('Bounds Check: Out-of-bounds accuracy meters (>50000) rejected with 400', async () => {
      const res = await apiRequest(studentCoords, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        latitude: 23.0225,
        longitude: 72.5714,
        accuracyMeters: 50001,
      });
      assert.equal(res.status, 400);
    })();

    await test('Optional GPS: Valid SOS created when coordinates omitted (201)', async () => {
      const studentNoGps = await createUser();
      await createBooking(coordsRide._id, studentNoGps._id, driver1.user._id, BookingStatus.CONFIRMED);

      const res = await apiRequest(studentNoGps, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'other',
        message: 'Manual emergency trigger without GPS',
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.incident.currentLocation, undefined);
      assert.equal(res.body.data.incident.emergencyStatus, 'triggered');
    })();

    await test('Valid GPS: Stored with GeoJSON order [longitude, latitude]', async () => {
      const res = await apiRequest(studentCoords, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        latitude: 23.0225,
        longitude: 72.5714,
        accuracyMeters: 15,
        address: 'Opposite Library, Gate 2',
      });
      assert.equal(res.status, 201);
      const inc = res.body.data.incident;
      assert.equal(inc.currentLocation.location.type, 'Point');
      assert.equal(inc.currentLocation.location.coordinates[0], 72.5714);
      assert.equal(inc.currentLocation.location.coordinates[1], 23.0225);
    })();

    // -------------------------------------------------------------
    // 7. Concurrency & Idempotency Tests
    // -------------------------------------------------------------
    const studentRace = await createUser();
    const raceRide = await createRide(
      driver1.user._id,
      driver1.profile._id,
      driver1.vehicle._id,
      RideStatus.ONGOING,
      new Date()
    );
    await createBooking(raceRide._id, studentRace._id, driver1.user._id, BookingStatus.CONFIRMED);

    await test('Direct DB Insert: Partial unique index blocks duplicate active incident (E11000)', async () => {
      // First insert directly
      const inc1 = await SOS.create({
        userId: studentRace._id,
        rideId: raceRide._id,
        actorRole: 'passenger',
        emergencyType: 'accident',
        emergencyStatus: EmergencyStatus.TRIGGERED,
      });
      assert(inc1._id);

      // Second direct insert must fail with E11000
      let duplicateThrew = false;
      try {
        await SOS.create({
          userId: studentRace._id,
          rideId: raceRide._id,
          actorRole: 'passenger',
          emergencyType: 'medical',
          emergencyStatus: EmergencyStatus.TRIGGERED,
        });
      } catch (err: any) {
        duplicateThrew = true;
        assert(err.code === 11000, `Expected error code 11000 but got ${err.code}`);
      }
      assert(duplicateThrew, 'Duplicate active SOS must throw Mongo duplicate key error 11000');
    })();

    await test('Sequential Duplicate API Call: Returns 200 with isDuplicate: true', async () => {
      const res = await apiRequest(studentRace, `/rides/${raceRide._id}/sos`, 'POST', {
        emergencyType: 'accident',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.isDuplicate, true);
      assert.equal(res.body.data.incident.emergencyStatus, 'triggered');
    })();

    await test('Concurrent Races: 3 simultaneous requests result in exactly 1 active DB record', async () => {
      const studentConcurrent = await createUser();
      const concurrentRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      await createBooking(concurrentRide._id, studentConcurrent._id, driver1.user._id, BookingStatus.CONFIRMED);

      const promises = [
        apiRequest(studentConcurrent, `/rides/${concurrentRide._id}/sos`, 'POST', { emergencyType: 'medical' }),
        apiRequest(studentConcurrent, `/rides/${concurrentRide._id}/sos`, 'POST', { emergencyType: 'medical' }),
        apiRequest(studentConcurrent, `/rides/${concurrentRide._id}/sos`, 'POST', { emergencyType: 'medical' }),
      ];

      const responses = await Promise.all(promises);
      for (const r of responses) {
        assert([200, 201].includes(r.status), `Unexpected status ${r.status}`);
      }

      // Assert DB has exactly 1 record for this (rideId, userId)
      const count = await SOS.countDocuments({
        rideId: concurrentRide._id,
        userId: studentConcurrent._id,
      });
      assert.equal(count, 1, 'Database must contain exactly 1 SOS record after race');
    })();

    // -------------------------------------------------------------
    // 8. Secondary Notification Isolation (Primary Emergency NEVER Lost)
    // -------------------------------------------------------------
    await test('Secondary Isolation: Injected Notification.create failure does NOT abort SOS', async () => {
      const studentNotifFail = await createUser();
      const notifFailRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      await createBooking(notifFailRide._id, studentNotifFail._id, driver1.user._id, BookingStatus.CONFIRMED);

      // Monkey-patch Notification.create to throw
      const originalNotifCreate = Notification.create;
      Notification.create = (async () => {
        throw new Error('SIMULATED NOTIFICATION OUTAGE / DB TIMEOUT');
      }) as any;

      try {
        const res = await apiRequest(studentNotifFail, `/rides/${notifFailRide._id}/sos`, 'POST', {
          emergencyType: 'medical',
        });
        assert.equal(res.status, 201, 'SOS creation must succeed even if Notification service fails');
        const dbRecord = await SOS.findOne({ rideId: notifFailRide._id, userId: studentNotifFail._id });
        assert(dbRecord, 'SOS document must exist in database');
      } finally {
        Notification.create = originalNotifCreate;
      }
    })();

    await test('Secondary Isolation: Injected EmailService failure does NOT abort SOS', async () => {
      const studentEmailFail = await createUser();
      const emailFailRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      await createBooking(emailFailRide._id, studentEmailFail._id, driver1.user._id, BookingStatus.CONFIRMED);

      const originalEmailSend = EmailService.sendEmergencyAlert;
      let stubCalls = 0;
      // The alert email is only attempted when an alert inbox is configured (review #40: without this
      // the stub was never reached and the test passed for the wrong reason).
      process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
      EmailService.sendEmergencyAlert = (async () => {
        stubCalls += 1;
        throw new Error('SIMULATED SMTP CONNECTION FAILURE');
      }) as any;

      try {
        const res = await apiRequest(studentEmailFail, `/rides/${emailFailRide._id}/sos`, 'POST', {
          emergencyType: 'medical',
        });
        assert.equal(res.status, 201, 'SOS creation must succeed even if EmailService fails');
        let dbRecord: any = null;
        for (let i = 0; i < 100 && (dbRecord?.delivery?.email?.status ?? 'sending') === 'sending'; i++) {
          await new Promise((r) => setTimeout(r, 50));
          dbRecord = await SOS.findOne({ rideId: emailFailRide._id, userId: studentEmailFail._id });
        }
        assert(dbRecord, 'SOS document must exist in database');
        assert.equal(stubCalls, 1, 'the failing email step really ran');
        assert.equal(dbRecord.delivery.email.status, 'failed');
        assert.equal(dbRecord.delivery.email.attempts, 1);
      } finally {
        EmailService.sendEmergencyAlert = originalEmailSend;
        delete process.env.ADMIN_ALERT_EMAIL;
      }
    })();

    await test('Secondary Isolation: Injected failure in BOTH Notification and EmailService does NOT abort SOS', async () => {
      const studentBothFail = await createUser();
      const bothFailRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      await createBooking(bothFailRide._id, studentBothFail._id, driver1.user._id, BookingStatus.CONFIRMED);

      const originalNotifCreate = Notification.create;
      const originalEmailSend = EmailService.sendEmergencyAlert;
      let emailStubCalls = 0;

      Notification.create = (async () => {
        throw new Error('SIMULATED CONCURRENT NOTIFICATION OUTAGE');
      }) as any;

      // Without an alert inbox the email step is skipped and this stub is never reached (review #40).
      process.env.ADMIN_ALERT_EMAIL = 'safety-inbox@greenride.test';
      EmailService.sendEmergencyAlert = (async () => {
        emailStubCalls += 1;
        throw new Error('SIMULATED CONCURRENT SMTP OUTAGE');
      }) as any;

      try {
        const res = await apiRequest(studentBothFail, `/rides/${bothFailRide._id}/sos`, 'POST', {
          emergencyType: 'harassment',
          message: 'Both notifications simulated failing together',
        });
        assert.equal(res.status, 201, 'SOS creation must return 201 even when both secondary channels fail');
        assert.equal(res.body.data.incident.emergencyStatus, 'triggered');

        // Exactly one SOS incident exists in MongoDB
        const dbIncidents = await SOS.find({ rideId: bothFailRide._id, userId: studentBothFail._id });
        assert.equal(dbIncidents.length, 1, 'Exactly one incident must exist in MongoDB');
        assert.equal(dbIncidents[0].emergencyStatus, 'triggered');

        // The email is sent in the background: wait for its recorded outcome.
        let dbRecord: any = dbIncidents[0];
        for (let i = 0; i < 100 && (dbRecord?.delivery?.email?.status ?? 'sending') === 'sending'; i++) {
          await new Promise((r) => setTimeout(r, 50));
          dbRecord = await SOS.findById(dbIncidents[0]._id);
        }
        assert.equal(emailStubCalls, 1, 'the failing email step really ran');
        assert.equal(dbRecord.delivery.email.status, 'failed', 'the email failure is recorded');
        assert.equal(dbRecord.delivery.email.attempts, 1);
        assert.equal(dbRecord.delivery.staffNotified.count, 0, 'no in-app alert could be stored');

        // Admin GET /api/sos/active returns the incident
        const adminActive = await apiRequest(adminUser, '/sos/active', 'GET');
        const found = adminActive.body.data.incidents.find((i: any) => i._id === dbIncidents[0]._id.toString());
        assert(found, 'Active incident must appear in admin active queue');
      } finally {
        Notification.create = originalNotifCreate;
        EmailService.sendEmergencyAlert = originalEmailSend;
        delete process.env.ADMIN_ALERT_EMAIL;
      }

      // Verify normal notification behavior works again
      const testNotif = await Notification.create({
        userId: studentBothFail._id,
        title: 'Recovery Test',
        message: 'Normal notification channel operational',
      });
      assert(testNotif._id, 'Notification channel successfully restored');
    })();

    // -------------------------------------------------------------
    // 9. Admin Active Queue, Retrieval, and IDOR Checks
    // -------------------------------------------------------------
    await test('Admin Active Queue: Lists active incidents with pagination', async () => {
      const res = await apiRequest(adminUser, '/sos/active?page=1&limit=10', 'GET');
      assert.equal(res.status, 200);
      assert(Array.isArray(res.body.data.incidents));
      assert(res.body.data.incidents.length > 0);
      assert.equal(res.body.data.pagination.page, 1);
      assert(res.body.data.pagination.totalCount > 0);
    })();

    await test('Admin Active Queue: Non-admin access rejected with 403', async () => {
      const res = await apiRequest(student1, '/sos/active', 'GET');
      assert.equal(res.status, 403);
    })();

    // Target incident for details, acknowledge, and resolve
    const activeIncidentDoc = await SOS.findOne({
      emergencyStatus: EmergencyStatus.TRIGGERED,
      userId: studentCoords._id,
    });
    assert(activeIncidentDoc, 'Expected active incident doc to exist');
    const targetIncId = activeIncidentDoc._id.toString();

    await test('IDOR Guard: Unauthorized passenger cannot view another user\'s incident (403)', async () => {
      const res = await apiRequest(studentUnrelated, `/sos/${targetIncId}`, 'GET');
      assert.equal(res.status, 403);
    })();

    await test('Authorized Read: Incident owner can view incident details (200)', async () => {
      const res = await apiRequest(studentCoords, `/sos/${targetIncId}`, 'GET');
      assert.equal(res.status, 200);
      assert.equal(res.body.data._id, targetIncId);
    })();

    await test('Authorized Read: Admin can view any incident details (200)', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}`, 'GET');
      assert.equal(res.status, 200);
      assert.equal(res.body.data._id, targetIncId);
    })();

    // -------------------------------------------------------------
    // 10. Incident Lifecycle: Acknowledge & Resolve Transitions
    // -------------------------------------------------------------
    await test('Role Guard: Student cannot acknowledge incident (403)', async () => {
      const res = await apiRequest(studentCoords, `/sos/${targetIncId}/acknowledge`, 'PATCH');
      assert.equal(res.status, 403);
    })();

    await test('Admin Acknowledge: Transitions TRIGGERED -> ACKNOWLEDGED (200)', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}/acknowledge`, 'PATCH');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.emergencyStatus, 'acknowledged');
      assert(res.body.data.acknowledgedAt);
      assert.equal(res.body.data.acknowledgedBy, adminUser._id.toString());
    })();

    await test('Admin Acknowledge Idempotency: Repeated call returns 200 without error', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}/acknowledge`, 'PATCH');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.emergencyStatus, 'acknowledged');
    })();

    await test('Concurrency: Parallel admin acknowledgements (Promise.all) resolve cleanly and idempotently', async () => {
      const studentAckRace = await createUser();
      const ackRaceRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      await createBooking(ackRaceRide._id, studentAckRace._id, driver1.user._id, BookingStatus.CONFIRMED);

      const triggerRes = await apiRequest(studentAckRace, `/rides/${ackRaceRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
      });
      assert.equal(triggerRes.status, 201);
      const incId = triggerRes.body.data.incident._id;

      // Run REAL concurrent execution via Promise.all
      const [res1, res2] = await Promise.all([
        apiRequest(adminUser, `/sos/${incId}/acknowledge`, 'PATCH'),
        apiRequest(adminUser, `/sos/${incId}/acknowledge`, 'PATCH'),
      ]);

      assert.equal(res1.status, 200);
      assert.equal(res2.status, 200);
      assert.equal(res1.body.data.emergencyStatus, 'acknowledged');
      assert.equal(res2.body.data.emergencyStatus, 'acknowledged');

      const doc = await SOS.findById(incId);
      assert.equal(doc?.emergencyStatus, EmergencyStatus.ACKNOWLEDGED);
      assert(doc?.acknowledgedAt);
      assert.equal(doc?.acknowledgedBy?.toString(), adminUser._id.toString());
    })();

    await test('Concurrency: Acknowledge vs Resolve race (Promise.allSettled) preserves valid lifecycle without corruption', async () => {
      const studentRaceState = await createUser();
      const stateRaceRide = await createRide(
        driver1.user._id,
        driver1.profile._id,
        driver1.vehicle._id,
        RideStatus.ONGOING,
        new Date()
      );
      await createBooking(stateRaceRide._id, studentRaceState._id, driver1.user._id, BookingStatus.CONFIRMED);

      const triggerRes = await apiRequest(studentRaceState, `/rides/${stateRaceRide._id}/sos`, 'POST', {
        emergencyType: 'accident',
      });
      assert.equal(triggerRes.status, 201);
      const incId = triggerRes.body.data.incident._id;

      const results = await Promise.allSettled([
        apiRequest(adminUser, `/sos/${incId}/acknowledge`, 'PATCH'),
        apiRequest(adminUser, `/sos/${incId}/resolve`, 'PATCH', {
          resolutionNotes: 'Race test resolution',
          status: 'resolved',
        }),
      ]);

      for (const r of results) {
        if (r.status === 'fulfilled') {
          assert([200, 400].includes(r.value.status), `Unexpected HTTP status: ${r.value.status}`);
        }
      }

      const finalDoc = await SOS.findById(incId);
      assert(finalDoc, 'Incident document must exist');
      assert([EmergencyStatus.ACKNOWLEDGED, EmergencyStatus.RESOLVED].includes(finalDoc.emergencyStatus));
      if (finalDoc.emergencyStatus === EmergencyStatus.RESOLVED) {
        assert(finalDoc.resolvedAt, 'resolvedAt must be valid');
        assert.equal(finalDoc.resolvedBy?.toString(), adminUser._id.toString());
        assert.equal(finalDoc.resolutionNotes, 'Race test resolution');

        // Verify terminal state cannot regress to acknowledged
        const regressAttempt = await apiRequest(adminUser, `/sos/${incId}/acknowledge`, 'PATCH');
        assert.equal(regressAttempt.status, 400, 'Terminal status cannot regress to acknowledged');
      }
    })();

    await test('Validation: Resolve requires minimum 3 character notes (400)', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}/resolve`, 'PATCH', {
        resolutionNotes: 'ok',
      });
      assert.equal(res.status, 400);
    })();

    await test('Admin Resolve: Transitions ACKNOWLEDGED -> RESOLVED with audit trail (200)', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}/resolve`, 'PATCH', {
        resolutionNotes: 'Security dispatched and student escorted safely to campus gate.',
        status: 'resolved',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.emergencyStatus, 'resolved');
      assert(res.body.data.resolvedAt);
      assert.equal(res.body.data.resolvedBy, adminUser._id.toString());
      assert.equal(
        res.body.data.resolutionNotes,
        'Security dispatched and student escorted safely to campus gate.'
      );
    })();

    await test('Queue Exclusion: Resolved incident removed from active queue', async () => {
      const res = await apiRequest(adminUser, '/sos/active', 'GET');
      const found = res.body.data.incidents.find((i: any) => i._id === targetIncId);
      assert(!found, 'Resolved incident must not appear in active incidents queue');
    })();

    await test('Illegal Transition: Cannot acknowledge already resolved incident (400)', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}/acknowledge`, 'PATCH');
      assert.equal(res.status, 400);
    })();

    await test('Illegal Transition: Cannot resolve already resolved incident (400)', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}/resolve`, 'PATCH', {
        resolutionNotes: 'Attempting second resolution',
      });
      assert.equal(res.status, 400);
    })();

    // -------------------------------------------------------------
    // 11. Partial Index Freedom: Post-Resolution Re-Triggering Allowed
    // -------------------------------------------------------------
    await test('Partial Index Freedom: Same user can create new SOS on same ride after previous resolved (201)', async () => {
      const res = await apiRequest(studentCoords, `/rides/${coordsRide._id}/sos`, 'POST', {
        emergencyType: 'accident',
        message: 'Second incident on same trip after initial resolution',
      });
      assert.equal(res.status, 201);
      assert.notEqual(res.body.data.incident._id, targetIncId);
      assert.equal(res.body.data.incident.emergencyStatus, 'triggered');
    })();

    // -------------------------------------------------------------
    // 12. Sensitive Data Leak Audit
    // -------------------------------------------------------------
    await test('Data Sanitization: Responses never leak passwords, OTPs, or auth secrets', async () => {
      const res = await apiRequest(adminUser, `/sos/${targetIncId}`, 'GET');
      const responseString = JSON.stringify(res.body);

      assert(!responseString.includes('HashedPassword123'), 'Must not leak password hash');
      assert(!responseString.includes('BOARDING_OTP_SECRET'), 'Must not leak secret');
      assert(!responseString.includes('drivingLicenseNumber'), 'Must not leak DL number in public/admin summary');
    })();

    console.log('\n============================================================');
    console.log(`PHASE 6A EMERGENCY SOS SUITE COMPLETED: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');
  } finally {
    server.close();
    await mongoose.disconnect();
  }

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
