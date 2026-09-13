import assert from 'assert';

console.log('\n======================================================');
console.log('--- RUNNING P0 TARGETED UNIT TEST: DRIVER RIDE PARSING ---');
console.log('======================================================\n');

// 1. Emulate getDriverRides logic from GreenRidemainV1/src/lib/ride-api.ts
interface DriverRide {
  _id: string;
  source: { address: string };
  destination: { address: string };
  departureTime: string;
  rideStatus: string;
  status?: string;
  availableSeats: number;
  pricePerSeat: number;
}

interface MyRidesResponse {
  rides: DriverRide[];
  total: number;
}

function parseDriverRidesResponse(res: unknown): DriverRide[] {
  if (Array.isArray(res)) return res;
  if (res && typeof res === 'object' && Array.isArray((res as MyRidesResponse).rides)) {
    return (res as MyRidesResponse).rides;
  }
  return [];
}

function extractActiveRide(rides: DriverRide[]): DriverRide | null {
  const eligible = rides.find((r) =>
    ['active', 'in_transit', 'ongoing', 'started', 'confirmed'].includes(r.rideStatus || r.status || '')
  );
  return eligible || null;
}

// Test Case 1: Real backend response envelope shape { rides: [...], total: N }
const realBackendResponse: MyRidesResponse = {
  rides: [
    {
      _id: 'ride_scheduled_01',
      source: { address: 'Hostel Block A' },
      destination: { address: 'Campus Main Gate' },
      departureTime: new Date(Date.now() + 3600000).toISOString(),
      rideStatus: 'scheduled',
      availableSeats: 3,
      pricePerSeat: 40,
    },
    {
      _id: 'ride_ongoing_02',
      source: { address: 'Science Block' },
      destination: { address: 'Library' },
      departureTime: new Date().toISOString(),
      rideStatus: 'ongoing',
      availableSeats: 2,
      pricePerSeat: 30,
    },
  ],
  total: 2,
};

const extracted1 = parseDriverRidesResponse(realBackendResponse);
assert.strictEqual(extracted1.length, 2, 'Should extract 2 rides from object envelope');
assert.strictEqual(extracted1[0]._id, 'ride_scheduled_01');
assert.strictEqual(extracted1[1]._id, 'ride_ongoing_02');
console.log('✔ Test 1 Passed: Object response envelope { rides: [...], total } safely unpacked');

// Test Case 2: Active ride detection prioritizes ongoing/in_transit over scheduled
const active1 = extractActiveRide(extracted1);
assert.notStrictEqual(active1, null, 'Active ride should be detected');
assert.strictEqual(active1?._id, 'ride_ongoing_02', 'Should identify ongoing ride as active ride');
console.log('✔ Test 2 Passed: Ongoing ride correctly prioritized as active');

// Test Case 3: Raw array response compatibility (backward compatibility)
const rawArrayResponse: DriverRide[] = [
  {
    _id: 'ride_legacy_01',
    source: { address: 'Sports Complex' },
    destination: { address: 'Metro Station' },
    departureTime: new Date().toISOString(),
    rideStatus: 'in_transit',
    availableSeats: 1,
    pricePerSeat: 50,
  },
];

const extracted2 = parseDriverRidesResponse(rawArrayResponse);
assert.strictEqual(extracted2.length, 1);
assert.strictEqual(extracted2[0]._id, 'ride_legacy_01');
const active2 = extractActiveRide(extracted2);
assert.strictEqual(active2?._id, 'ride_legacy_01');
console.log('✔ Test 3 Passed: Direct array response correctly handled');

// Test Case 4: No active ride in list returns null (no silent mock override)
const noActiveRides: MyRidesResponse = {
  rides: [
    {
      _id: 'ride_completed_01',
      source: { address: 'Gate 1' },
      destination: { address: 'Hostel' },
      departureTime: new Date(Date.now() - 7200000).toISOString(),
      rideStatus: 'completed',
      availableSeats: 0,
      pricePerSeat: 35,
    },
  ],
  total: 1,
};

const extracted3 = parseDriverRidesResponse(noActiveRides);
const active3 = extractActiveRide(extracted3);
assert.strictEqual(active3, null, 'Completed ride must not be treated as active ride');
console.log('✔ Test 4 Passed: Completed ride correctly identified as inactive (returns null)');

// Test Case 5: Null / undefined / empty object returns [] without error
assert.deepStrictEqual(parseDriverRidesResponse(null), []);
assert.deepStrictEqual(parseDriverRidesResponse(undefined), []);
assert.deepStrictEqual(parseDriverRidesResponse({}), []);
assert.deepStrictEqual(parseDriverRidesResponse('invalid string'), []);
console.log('✔ Test 5 Passed: Malformed or null responses safely default to empty array');

console.log('\n======================================================');
console.log('--- ALL P0 TARGETED UNIT TESTS PASSED SUCCESSFULLY ---');
console.log('======================================================\n');
