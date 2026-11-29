import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { RideService } from '../services/ride.service.js';
import { createRideSchema } from '../validations/ride.validation.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

// Dataset under test (mimicking frontend searchAhmedabadLocations in TS)
interface AhmedabadLoc {
  id: string;
  name: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
  aliases: string[];
}

const TEST_LOCATIONS: AhmedabadLoc[] = [
  { id: 'bapunagar', name: 'Bapunagar', area: 'Bapunagar', city: 'Ahmedabad', latitude: 23.042, longitude: 72.631, aliases: ['Bapunagar Cross Roads'] },
  { id: 'maninagar', name: 'Maninagar', area: 'Maninagar', city: 'Ahmedabad', latitude: 22.998, longitude: 72.602, aliases: ['Maninagar Railway Station'] },
  { id: 'lj-campus', name: 'LJ Campus Main Gate', area: 'Sarkhej', city: 'Ahmedabad', latitude: 22.9975, longitude: 72.4888, aliases: ['LJ University', 'LJ Campus'] },
  { id: 'iscon', name: 'Iscon Cross Roads', area: 'SG Highway', city: 'Ahmedabad', latitude: 23.027, longitude: 72.512, aliases: ['Iscon Circle'] },
  { id: 'vastrapur', name: 'Vastrapur', area: 'Vastrapur', city: 'Ahmedabad', latitude: 23.035, longitude: 72.529, aliases: ['Vastrapur Lake'] },
  { id: 'naroda', name: 'Naroda', area: 'Naroda', city: 'Ahmedabad', latitude: 23.067, longitude: 72.658, aliases: ['Naroda Patiya'] },
  { id: 'gota', name: 'Gota', area: 'Gota', city: 'Ahmedabad', latitude: 23.102, longitude: 72.538, aliases: ['Gota Bridge'] },
];

function searchTestLocations(query: string): AhmedabadLoc[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  return TEST_LOCATIONS.filter(
    l => l.name.toLowerCase().includes(q) ||
         l.area.toLowerCase().includes(q) ||
         l.id.toLowerCase().includes(q) ||
         l.aliases.some(a => a.toLowerCase().includes(q))
  );
}

async function runTests() {
  console.log('--- 1. Testing Ahmedabad Location Autocomplete Logic ---');

  // Test 1: "bapu" returns Bapunagar
  const bapuResults = searchTestLocations('bapu');
  console.log(`[PASS] "bapu" search returned ${bapuResults.length} matches:`, bapuResults.map(r => r.name));
  assert.ok(bapuResults.length > 0, 'Expected "bapu" to return results');
  assert.equal(bapuResults[0].name, 'Bapunagar');

  // Test 2: "mani" returns Maninagar
  const maniResults = searchTestLocations('mani');
  console.log(`[PASS] "mani" search returned ${maniResults.length} matches:`, maniResults.map(r => r.name));
  assert.ok(maniResults.length > 0, 'Expected "mani" to return results');
  assert.equal(maniResults[0].name, 'Maninagar');

  // Test 3: "lj" returns LJ Campus
  const ljResults = searchTestLocations('lj');
  console.log(`[PASS] "lj" search returned ${ljResults.length} matches:`, ljResults.map(r => r.name));
  assert.ok(ljResults.length > 0, 'Expected "lj" to return results');
  assert.ok(ljResults.some(r => r.name.includes('LJ Campus')), 'Expected LJ Campus match');

  // Test 4: selected location returns valid lat/lng
  const selectedBapunagar = bapuResults[0];
  assert.ok(selectedBapunagar.latitude >= 22.8 && selectedBapunagar.latitude <= 23.3, 'Latitude must be within Ahmedabad bounds');
  assert.ok(selectedBapunagar.longitude >= 72.4 && selectedBapunagar.longitude <= 72.8, 'Longitude must be within Ahmedabad bounds');
  console.log(`[PASS] Bapunagar coordinates are valid: [${selectedBapunagar.longitude}, ${selectedBapunagar.latitude}]`);

  // Test 5: unknown location returns no-result state
  const unknownResults = searchTestLocations('xyzunknownplace999');
  assert.equal(unknownResults.length, 0, 'Unknown location query must return empty list');
  console.log('[PASS] Unknown location correctly returns empty list');

  console.log('\n--- 2. Connecting Database for Backend Ride & Matching Tests ---');
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/greenride_db';
  await mongoose.connect(mongoUri);

  try {
    // Setup test driver and vehicle
    let driver = await User.findOne({ email: 'driver_test_ahmedabad@greenride.ai' });
    if (!driver) {
      driver = await User.create({
        fullName: 'Ahmedabad Test Driver',
        email: 'driver_test_ahmedabad@greenride.ai',
        password: 'Password123!',
        role: UserRole.DRIVER,
        accountStatus: AccountStatus.ACTIVE,
        isPhoneVerified: true,
        isVerified: true,
      });
    } else {
      driver.isVerified = true;
      driver.accountStatus = AccountStatus.ACTIVE;
      await driver.save();
    }

    const { DriverProfile, VerificationLifecycleStatus } = await import('../models/driverProfile.model.js');
    let dp = await DriverProfile.findOne({ userId: driver._id });
    if (!dp) {
      dp = await DriverProfile.create({
        userId: driver._id,
        drivingLicenseNumber: `DL${driver._id.toString().slice(-6)}`,
        licenseExpiry: new Date(Date.now() + 365 * 86400000),
        verificationStatus: VerificationLifecycleStatus.VERIFIED,
      });
    }

    let vehicle = await Vehicle.findOne({ userId: driver._id });
    if (!vehicle) {
      vehicle = await Vehicle.create({
        userId: driver._id,
        driverProfileId: dp._id,
        company: 'Tata',
        model: 'Nexon EV',
        year: 2024,
        color: 'Teal',
        registrationNumber: `GJ01AH${driver._id.toString().slice(-4)}`,
        vehicleType: 'four_wheeler',
        fuelType: 'electric',
        seatCapacity: 4,
        verificationStatus: 'approved',
        rcVerificationStatus: 'approved',
        rcDocumentFront: 'PRIVATE',
      });
    } else {
      vehicle.driverProfileId = dp._id;
      vehicle.verificationStatus = 'approved' as any;
      vehicle.rcVerificationStatus = 'approved' as any;
      await vehicle.save();
    }

    // Test 6: Ride creation fails when coordinates are missing or invalid
    console.log('\n--- 3. Testing Backend Ride Creation Validation ---');
    const invalidCoordsPayload = {
      body: {
        vehicleId: vehicle._id.toString(),
        source: { address: 'Bapunagar', location: { type: 'Point', coordinates: [NaN, 23.0] } },
        destination: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.503, 23.0] } },
        departureTime: new Date(Date.now() + 86400000).toISOString(),
        availableSeats: 3,
        pricePerSeat: 0,
      },
    };
    const invalidZodResult = createRideSchema.safeParse(invalidCoordsPayload);
    assert.equal(invalidZodResult.success, false, 'Schema must reject NaN / invalid coordinates');
    console.log('[PASS] Zod validation correctly rejected invalid coordinates (NaN)');

    // Test 6b: Ride creation fails when pickup and destination are the exact same
    const sameLocPayload = {
      body: {
        vehicleId: vehicle._id.toString(),
        source: { address: 'Bapunagar, Ahmedabad', location: { type: 'Point', coordinates: [72.631, 23.042] } },
        destination: { address: 'Bapunagar, Ahmedabad', location: { type: 'Point', coordinates: [72.631, 23.042] } },
        departureTime: new Date(Date.now() + 86400000).toISOString(),
        availableSeats: 3,
        pricePerSeat: 0,
      },
    };
    const sameLocResult = createRideSchema.safeParse(sameLocPayload);
    assert.equal(sameLocResult.success, false, 'Schema must reject same pickup and destination');
    console.log('[PASS] Zod validation correctly rejected identical pickup and destination');

    // Test 7: Ride creation succeeds when selected Bapunagar has real coordinates
    const targetDeparture = new Date(Date.now() + 24 * 3600000);
    const departureTime = targetDeparture.toISOString();
    const validRidePayload = {
      vehicleId: vehicle._id.toString(),
      source: {
        address: 'LJ Campus Main Gate, Ahmedabad',
        location: { type: 'Point' as const, coordinates: [72.4888, 22.9975] as [number, number] },
      },
      destination: {
        address: 'Bapunagar, Ahmedabad',
        location: { type: 'Point' as const, coordinates: [72.631, 23.042] as [number, number] },
      },
      departureTime,
      availableSeats: 3,
      pricePerSeat: 0,
      intermediateStops: [
        {
          name: 'Pakwan Cross Roads',
          location: { type: 'Point' as const, coordinates: [72.518, 23.038] as [number, number] },
          stopOrder: 1,
        },
      ],
    };

    const ride = await RideService.createRide(driver._id.toString(), validRidePayload);
    assert.ok(ride && ride._id, 'Ride should be created successfully');
    console.log(`[PASS] Ride successfully created with Bapunagar destination! Ride ID: ${ride._id}`);

    // Test 8: Passenger search works with Ahmedabad-wide selected places
    console.log('\n--- 4. Testing Passenger Search with Ahmedabad-Wide Places ---');
    const rideDate = new Date(new Date(departureTime).getTime() + 330 * 60000).toISOString().split('T')[0];
    const searchRes = await RideService.searchRides({
      sourceLng: '72.4888',
      sourceLat: '22.9975',
      destinationLng: '72.631',
      destinationLat: '23.042',
      departureDate: rideDate,
      pickupRadius: '3000',
      destinationRadius: '3000',
      page: '1',
      limit: '10',
    });

    assert.ok(searchRes.rides.length > 0, 'Passenger search should find the ride for LJ -> Bapunagar');
    const matchedRide = searchRes.rides.find(r => r._id.toString() === ride._id.toString());
    assert.ok(matchedRide, 'Newly created LJ -> Bapunagar ride must be in passenger search results');
    console.log(`[PASS] Passenger search found matching ride: "${matchedRide.source.address}" → "${matchedRide.destination.address}"`);

    // Test 9: Corridor matching direction safety still passes (Reverse route must not match)
    console.log('\n--- 5. Testing Direction Safety (Reverse Corridor Should Not Match) ---');
    const reverseSearch = await RideService.searchRides({
      sourceLng: '72.631', // Bapunagar pickup
      sourceLat: '23.042',
      destinationLng: '72.4888', // LJ destination
      destinationLat: '22.9975',
      departureDate: rideDate,
      pickupRadius: '2000',
      destinationRadius: '2000',
      page: '1',
      limit: '10',
    });

    const falseMatch = reverseSearch.rides.find(r => r._id.toString() === ride._id.toString());
    assert.equal(falseMatch, undefined, 'Direction safety: Ride in opposite direction must NOT match');
    console.log('[PASS] Direction safety verified: Reverse Bapunagar -> LJ query does not match LJ -> Bapunagar ride');

    // Clean up created test ride
    await Ride.deleteOne({ _id: ride._id });
    console.log('\n[PASS] Cleaned up test ride.');

    console.log('\n======================================================');
    console.log('ALL 9 AUTOMATED AHMEDABAD LOCATION SEARCH TESTS PASSED!');
    console.log('======================================================\n');
  } finally {
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('[FAIL] Test error:', err);
  process.exit(1);
});
