import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus as VS } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { RideService } from '../services/ride.service.js';
import { RideBookingService } from '../services/rideBooking.service.js';
import { RideTrackingService } from '../services/rideTracking.service.js';
import rideRoutes from '../routes/ride.routes.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function run() {
  console.log('🚀 Starting Phase 4 Matching & Location Quality Test Suite...');
  await mongoose.connect(env.MONGO_URI);
  await Ride.init();
  await Booking.init();

  const app = express();
  app.use(express.json());
  app.use('/api/rides', rideRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/rides`;

  const ids: mongoose.Types.ObjectId[] = [];
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void>) => {
    await fn();
    console.log(`PASS ${++passed}: ${name}`);
  };

  async function makeUser(role: UserRole, prefix = 'p4') {
    const u = await User.create({
      fullName: `User ${prefix}`,
      email: `${prefix}-${new mongoose.Types.ObjectId()}@example.edu`,
      password: 'Test-password-123',
      role,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    ids.push(u._id);
    return u;
  }

  async function request(u: any, path: string, method = 'GET', body?: any) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (u) {
      headers.Authorization = `Bearer ${generateAccessToken({ userId: u._id.toString(), role: u.role })}`;
    }
    const res = await fetch(base + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  }

  try {
    const driver = await makeUser(UserRole.DRIVER, 'driver');
    const passenger1 = await makeUser(UserRole.STUDENT, 'pass1');
    const passenger2 = await makeUser(UserRole.STUDENT, 'pass2');
    const outsider = await makeUser(UserRole.STUDENT, 'outsider');

    const dp = await DriverProfile.create({
      userId: driver._id,
      drivingLicenseNumber: `DL${driver._id}`,
      licenseExpiry: new Date(Date.now() + 365 * 86400000),
      verificationStatus: VS.VERIFIED,
    });

    const vehicle = await Vehicle.create({
      userId: driver._id,
      driverProfileId: dp._id,
      registrationNumber: `GJ01AB${driver._id.toString().slice(-4)}`,
      company: 'Honda',
      model: 'City',
      vehicleType: 'four_wheeler',
      fuelType: 'petrol',
      seatCapacity: 4,
      verificationStatus: 'approved',
      rcVerificationStatus: 'approved',
      rcDocumentFront: 'PRIVATE',
    });

    const departureDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const departureTime = new Date(`${departureDate}T09:00:00+05:30`);

    // Corridor: LJ Campus (72.4888, 22.9975) -> Pakwan (72.5180, 23.0380) -> Gota (72.5360, 23.1050)
    const baseRidePayload = {
      vehicleId: vehicle._id.toString(),
      source: {
        address: 'LJ Campus Main Gate',
        location: { type: 'Point' as const, coordinates: [72.4888, 22.9975] as [number, number] },
      },
      intermediateStops: [
        {
          name: 'Pakwan Cross Roads',
          location: { type: 'Point' as const, coordinates: [72.518, 23.038] as [number, number] },
          stopOrder: 1,
        },
      ],
      destination: {
        address: 'Gota Cross Roads',
        location: { type: 'Point' as const, coordinates: [72.536, 23.105] as [number, number] },
      },
      departureTime: departureTime.toISOString(),
      availableSeats: 3,
      pricePerSeat: 50,
      allowLuggage: true,
      helmetAvailable: false,
    };

    const ride = await RideService.createRide(driver._id.toString(), baseRidePayload);

    // Standard search helper
    const search = (changes: Record<string, string> = {}) => {
      const q: Record<string, string> = {
        source: 'LJ Campus',
        destination: 'Gota',
        sourceLng: '72.4888',
        sourceLat: '22.9975',
        destinationLng: '72.536',
        destinationLat: '23.105',
        departureDate,
        preferredTime: departureTime.toISOString(),
        availableSeats: '1',
        pickupRadius: '2000',
        destinationRadius: '2000',
        ...changes,
      };
      return request(passenger1, '?' + new URLSearchParams(q));
    };

    // 1. Hard Eligibility Filters
    await test('1. Active verified ride matches and returns full explainable score and reasons', async () => {
      const res = await search();
      assert.equal(res.status, 200);
      assert.equal(res.body.data.rides.length, 1);
      const matched = res.body.data.rides[0];
      assert.equal(matched._id, ride._id.toString());
      assert.equal(matched.matchScore, 100);
      assert.equal(matched.matchLabel, 'Excellent Match');
      assert.equal(matched.remainingSeats, 3);
      assert(matched.pickupDistance <= 10);
      assert(matched.destinationDistance <= 10);
      assert(Array.isArray(matched.matchReasons));
      assert(matched.matchReasons.length >= 3);
      assert(matched.matchReasons.some((r: string) => r.includes('Pickup is')));
      assert(matched.matchReasons.some((r: string) => r.includes('Destination is')));
      assert(matched.matchReasons.some((r: string) => r.includes('remaining')));
    });

    await test('2. Hard filter: Capacity constraint rejects rides where remainingSeats < availableSeats', async () => {
      const res = await search({ availableSeats: '4' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, 0);
      assert.equal(res.body.data.rides.length, 0);
    });

    await test('3. Hard filter: Suspended driver is excluded from matching', async () => {
      await User.updateOne({ _id: driver._id }, { $set: { accountStatus: AccountStatus.SUSPENDED } });
      const res = await search();
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, 0);
      await User.updateOne({ _id: driver._id }, { $set: { accountStatus: AccountStatus.ACTIVE } });
    });

    await test('4. Hard filter: Unapproved vehicle is excluded from matching', async () => {
      await Vehicle.updateOne({ _id: vehicle._id }, { $set: { rcVerificationStatus: 'pending' } });
      const res = await search();
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, 0);
      await Vehicle.updateOne({ _id: vehicle._id }, { $set: { rcVerificationStatus: 'approved' } });
    });

    await test('5. Hard filter: Waypoint direction safety excludes reversed passenger corridor', async () => {
      // Passenger searching Gota -> LJ Campus (reverse of driver's LJ -> Gota)
      const res = await search({
        source: 'Gota',
        destination: 'LJ Campus',
        sourceLng: '72.536',
        sourceLat: '23.105',
        destinationLng: '72.4888',
        destinationLat: '22.9975',
        pickupRadius: '5000',
        destinationRadius: '5000',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, 0);
      assert.equal(res.body.data.rides.length, 0);
    });

    await test('6. Intermediate stop matching: Passenger boarding at intermediate stop works correctly', async () => {
      // Passenger Pakwan -> Gota
      const res = await search({
        source: 'Pakwan',
        destination: 'Gota',
        sourceLng: '72.518',
        sourceLat: '23.038',
        destinationLng: '72.536',
        destinationLat: '23.105',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.rides.length, 1);
      assert.equal(res.body.data.rides[0]._id, ride._id.toString());
      assert(res.body.data.rides[0].pickupDistance <= 10);
    });

    // 2. Time Matching and Asia/Kolkata Calendar
    await test('7. Time window: Preferred time within tolerance scores higher than outside tolerance', async () => {
      const exact = await search({ preferredTime: departureTime.toISOString() });
      const later = await search({ preferredTime: new Date(departureTime.getTime() + 45 * 60000).toISOString() });
      assert(exact.body.data.rides[0].matchScore > later.body.data.rides[0].matchScore);
      assert.equal(exact.body.data.rides[0].matchLabel, 'Excellent Match');

      // Beyond tolerance (180 mins) is excluded
      const tooFar = await search({ preferredTime: new Date(departureTime.getTime() + 190 * 60000).toISOString() });
      assert.equal(tooFar.body.data.total, 0);
    });

    await test('8. Campus calendar: Date boundaries outside the selected IST date are rejected', async () => {
      const nextDayTime = new Date(departureTime.getTime() + 86400000).toISOString();
      const res = await search({ preferredTime: nextDayTime });
      assert.equal(res.status, 400);
      assert(res.body.message.includes('Preferred time must fall on the selected campus date'));
    });

    // 3. Spatial and Input Validation
    await test('9. Input validation: Longitude, latitude and radius boundaries enforced', async () => {
      const invalidLng = await search({ sourceLng: '195' });
      assert.equal(invalidLng.status, 400);

      const invalidLat = await search({ sourceLat: '-95' });
      assert.equal(invalidLat.status, 400);

      const invalidRadius = await search({ pickupRadius: '50' }); // min is 100
      assert.equal(invalidRadius.status, 400);

      const sameOriginDest = await search({ destinationLng: '72.4888', destinationLat: '22.9975' });
      assert.equal(sameOriginDest.status, 400);
      assert(sameOriginDest.body.message.includes('Pickup and destination must be different'));
    });

    // 4. Ranking Stability and Pagination
    await test('10. Ranking before pagination: multiple candidate rides are scored and ordered stably', async () => {
      // Create a second ride departing 25 mins later
      const ride2 = await RideService.createRide(driver._id.toString(), {
        ...baseRidePayload,
        departureTime: new Date(departureTime.getTime() + 25 * 60000).toISOString(),
      });

      const page1 = await search({ limit: '1', page: '1' });
      const page2 = await search({ limit: '1', page: '2' });

      assert.equal(page1.body.data.total, 2);
      assert.equal(page1.body.data.pages, 2);
      assert.equal(page1.body.data.rides[0]._id, ride._id.toString());
      assert.equal(page2.body.data.rides[0]._id, ride2._id.toString());
      assert(page1.body.data.rides[0].matchScore > page2.body.data.rides[0].matchScore);

      await Ride.deleteOne({ _id: ride2._id });
    });

    // 5. Bounded No-Match Guidance (Suggestions)
    await test('11. Bounded suggestions generated when zero rides match', async () => {
      // Search with 4 seats requested (only 3 available) -> should suggest FEWER_SEATS
      const res = await search({ availableSeats: '4' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, 0);
      assert(Array.isArray(res.body.data.suggestions));
      assert(res.body.data.suggestions.length > 0);

      const seatSug = res.body.data.suggestions.find((s: any) => s.type === 'FEWER_SEATS');
      assert(seatSug, 'FEWER_SEATS suggestion should be generated');
      assert.equal(seatSug.criteriaOverride.availableSeats, '1');

      // The original query was not silently altered
      assert.equal(res.body.data.rides.length, 0);
    });

    await test('12. Bounded suggestion for walking radius when origin is slightly out of range', async () => {
      // Search with narrow radius (500m) at 1.5km away
      const res = await search({
        sourceLng: '72.515',
        sourceLat: '23.010',
        pickupRadius: '500',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total, 0);
      const radSug = res.body.data.suggestions.find((s: any) => s.type === 'WIDER_WALKING_RADIUS');
      assert(radSug, 'WIDER_WALKING_RADIUS suggestion should be present');
      assert.equal(radSug.criteriaOverride.pickupRadius, '5000');
    });

    // 6. Action-Time Revalidation
    await test('13. Action-time: Stale capacity rejection returns 409 Conflict when seats are taken', async () => {
      // Fill all 3 seats on the ride
      await Ride.updateOne({ _id: ride._id }, { $set: { bookedSeats: 3 } });

      // Passenger tries to submit request for 1 seat
      await assert.rejects(
        async () => {
          await RideBookingService.submit(ride._id.toString(), passenger1._id.toString(), { seatsRequested: 1 });
        },
        (err: any) => {
          assert.equal(err.statusCode, 409);
          assert.equal(err.message, 'Not enough seats remain');
          return true;
        }
      );

      // Restore seats
      await Ride.updateOne({ _id: ride._id }, { $set: { bookedSeats: 0 } });
    });

    await test('14. Action-time: Ride status transition to CANCELLED returns 409 Conflict', async () => {
      await Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: RideStatus.CANCELLED } });

      await assert.rejects(
        async () => {
          await RideBookingService.submit(ride._id.toString(), passenger1._id.toString(), { seatsRequested: 1 });
        },
        (err: any) => {
          assert.equal(err.statusCode, 409);
          assert.equal(err.message, 'This ride is no longer available for requests');
          return true;
        }
      );

      await Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: RideStatus.UPCOMING } });
    });

    // 7. Live Location Truthfulness & Freshness
    await test('15. Location tracking: Active ride with recent location reports fresh coordinates', async () => {
      // Put ride in ACTIVE status
      await Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: RideStatus.ACTIVE } });

      // Create a confirmed booking for passenger1 so passenger is authorized
      const booking = await Booking.create({
        rideId: ride._id,
        passengerId: passenger1._id,
        driverId: driver._id,
        seatsBooked: 1,
        bookingStatus: BookingStatus.CONFIRMED,
        bookingTime: new Date(),
        boardingCode: '123456',
        boardingCodeHash: 'testhash',
        OTPVerified: false,
      });

      // Driver updates location
      const locRes = await RideTrackingService.updateDriverLocation(
        driver._id.toString(),
        ride._id.toString(),
        {
          latitude: 23.001,
          longitude: 72.504,
          accuracyMeters: 10,
          speed: 25,
          heading: 90,
          clientTimestamp: Date.now(),
        }
      );
      assert.equal(locRes.ignoredStaleSample, false);

      // Passenger retrieves tracking status
      const tracking = await RideTrackingService.getRideTracking(passenger1._id.toString(), ride._id.toString());
      assert.equal(tracking.trackingActive, true);
      assert.equal(tracking.isStale, false);
      assert(tracking.location !== null);
      assert.equal(tracking.location?.latitude, 23.001);
      assert.equal(tracking.location?.longitude, 72.504);
      assert.equal(tracking.location?.speed, 25);
      assert(tracking.secondsSinceUpdate !== undefined && tracking.secondsSinceUpdate < 5);

      await Booking.deleteOne({ _id: booking._id });
    });

    await test('16. Location tracking: Stale update (>120s ago) reports isStale: true truthfully', async () => {
      const booking = await Booking.create({
        rideId: ride._id,
        passengerId: passenger1._id,
        driverId: driver._id,
        seatsBooked: 1,
        bookingStatus: BookingStatus.CONFIRMED,
        bookingTime: new Date(),
        boardingCode: '123456',
        boardingCodeHash: 'testhash',
        OTPVerified: false,
      });

      // Manually set locationUpdatedAt to 3 minutes ago
      const threeMinutesAgo = new Date(Date.now() - 180 * 1000);
      await Ride.updateOne(
        { _id: ride._id },
        {
          $set: {
            locationUpdatedAt: threeMinutesAgo,
            locationCapturedAt: threeMinutesAgo,
          },
        }
      );

      const tracking = await RideTrackingService.getRideTracking(passenger1._id.toString(), ride._id.toString());
      assert.equal(tracking.trackingActive, true);
      assert.equal(tracking.isStale, true);
      assert(tracking.secondsSinceUpdate !== undefined && tracking.secondsSinceUpdate >= 180);

      await Booking.deleteOne({ _id: booking._id });
    });

    await test('17. Location tracking privacy: Terminal completed ride hides live location coordinates', async () => {
      const booking = await Booking.create({
        rideId: ride._id,
        passengerId: passenger1._id,
        driverId: driver._id,
        seatsBooked: 1,
        bookingStatus: BookingStatus.CONFIRMED,
        bookingTime: new Date(),
        boardingCode: '123456',
        boardingCodeHash: 'testhash',
        OTPVerified: true,
      });

      // Complete the ride
      await Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: RideStatus.COMPLETED } });

      const tracking = await RideTrackingService.getRideTracking(passenger1._id.toString(), ride._id.toString());
      assert.equal(tracking.trackingActive, false);
      assert.equal(tracking.location, null);
      assert.equal(tracking.isStale, true);
      assert(tracking.message?.includes('Live tracking is inactive'));

      await Booking.deleteOne({ _id: booking._id });
      await Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: RideStatus.UPCOMING } });
    });

    await test('18. Location tracking authorization: Non-participant user is denied with 403', async () => {
      await assert.rejects(
        async () => {
          await RideTrackingService.getRideTracking(outsider._id.toString(), ride._id.toString());
        },
        (err: any) => {
          assert.equal(err.statusCode, 403);
          assert.equal(err.message, 'You are not authorized to view tracking for this ride');
          return true;
        }
      );
    });

    await test('19. Location quality: Impossible GPS jump (>160 km/h) is rejected', async () => {
      const fourSecondsAgo = new Date(Date.now() - 4000);
      await Ride.updateOne(
        { _id: ride._id },
        {
          $set: {
            rideStatus: RideStatus.ACTIVE,
            locationUpdatedAt: fourSecondsAgo,
            locationCapturedAt: fourSecondsAgo,
            currentLocation: {
              address: 'Point A',
              location: { type: 'Point', coordinates: [72.503, 23.0] },
              accuracyMeters: 10,
            },
          },
        }
      );

      // Attempt to jump 55km in 4 seconds (~49,500 km/h)
      await assert.rejects(
        async () => {
          await RideTrackingService.updateDriverLocation(driver._id.toString(), ride._id.toString(), {
            latitude: 23.5, // ~55 km away
            longitude: 72.5,
            accuracyMeters: 10,
            clientTimestamp: Date.now(),
          });
        },
        (err: any) => {
          assert.equal(err.statusCode, 400);
          assert(err.message.includes('Impossible location jump detected'));
          return true;
        }
      );
    });

    await test('20. Location quality: Out-of-order stale GPS sample is safely ignored without regressing coordinates', async () => {
      const baseTime = Date.now();
      // Initialize with exact target coordinates so speed calculation is 0 km/h
      await Ride.updateOne(
        { _id: ride._id },
        {
          $set: {
            locationUpdatedAt: new Date(baseTime - 5000),
            locationCapturedAt: new Date(baseTime - 5000),
            currentLocation: {
              address: 'Point A',
              location: { type: 'Point', coordinates: [72.505, 23.002] },
              accuracyMeters: 10,
            },
          },
        }
      );

      // First update with newer timestamp (baseTime - 1000)
      await RideTrackingService.updateDriverLocation(driver._id.toString(), ride._id.toString(), {
        latitude: 23.002,
        longitude: 72.505,
        accuracyMeters: 15,
        clientTimestamp: baseTime - 1000,
      });

      // Clear throttle on doc before stale check
      await Ride.updateOne(
        { _id: ride._id },
        { $set: { locationUpdatedAt: new Date(Date.now() - 4000) } }
      );

      // Second update with older captured timestamp (baseTime - 6000)
      const res = await RideTrackingService.updateDriverLocation(driver._id.toString(), ride._id.toString(), {
        latitude: 23.001,
        longitude: 72.504,
        accuracyMeters: 15,
        clientTimestamp: baseTime - 6000,
      });

      assert.equal(res.ignoredStaleSample, true);
      const current = await Ride.findById(ride._id);
      assert.equal(current?.currentLocation?.location?.coordinates[0], 72.505);
      assert.equal(current?.currentLocation?.location?.coordinates[1], 23.002);
    });

    console.log(`\n========================================`);
    console.log(`Phase 4 Matching & Location Quality: ${passed} PASSED, 0 FAILED`);
    console.log(`========================================\n`);
  } finally {
    await Ride.deleteMany({ driverId: { $in: ids } });
    await Vehicle.deleteMany({ userId: { $in: ids } });
    await DriverProfile.deleteMany({ userId: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    await new Promise<void>(resolve => server.close(() => resolve()));
    await mongoose.disconnect();
  }
}

run().catch(error => {
  console.error('Phase 4 Test Suite Failed:', error);
  process.exitCode = 1;
});
