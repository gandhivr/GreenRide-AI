import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide, geo, MAIN_GATE, ISCON, roadKm } from './rides-fixtures.js';

const GANDHINAGAR = { address: 'Gandhinagar Sector 11', latitude: 23.2156, longitude: 72.6369 };

let server: TestServer;
let driverToken: string;
let studentToken: string;
let vehicleId: string;
let M: Record<string, any> = {};
let driver: any, student: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  vehicleId = await getVehicleId(server, driverToken);
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.RideRequest = (await import('../src/models/rideRequest.model.js')).RideRequest;
  M.GreenPoints = (await import('../src/models/greenPoints.model.js')).GreenPoints;
  M.CarbonSaving = (await import('../src/models/carbonSaving.model.js')).CarbonSaving;
  M.User = (await import('../src/models/user.model.js')).User;
  M.Exec = (await import('../src/services/rideExecution.service.js')).RideExecutionService;
  // Collections/indexes must exist before concurrent multi-document transactions touch them.
  const mongoose = (await import('mongoose')).default;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  driver = await M.User.findOne({ email: TEST_ACCOUNTS.driver.email });
  student = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

/** A published ride that is already ONGOING with one boarded passenger, ready to complete. */
async function ongoingRide(dest = ISCON, hoursAhead = 26, requestPoints?: { pickup: any; drop: any }) {
  const ride = await publishRide(server, driverToken, vehicleId, new Date(Date.now() + hoursAhead * 3600000), 3, dest);
  await M.Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: 'ongoing', estimatedDistance: 0 } });
  let rideRequestId: any;
  if (requestPoints) {
    const rr = await M.RideRequest.create({
      rideId: ride._id, passengerId: student._id, driverId: driver._id, requestStatus: 'accepted',
      pickupPoint: geo(requestPoints.pickup), dropPoint: geo(requestPoints.drop), seatsRequested: 1,
    });
    rideRequestId = rr._id;
  }
  await M.Booking.create({
    rideId: ride._id, passengerId: student._id, driverId: driver._id, seatsBooked: 1,
    bookingStatus: 'ongoing', otpVerified: true, rideRequestId,
  });
  return ride;
}

async function balance(userId: any): Promise<number> {
  const token = userId.equals(driver._id) ? driverToken : studentToken;
  const r = await server.api('/green-points/my', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data.currentBalance;
}

test('concurrent completions for the same users lose no points', async () => {
  const r1 = await ongoingRide(ISCON, 26);
  const r2 = await ongoingRide(GANDHINAGAR, 27);
  await Promise.all([
    M.Exec.completeRide(driver._id.toString(), r1._id),
    M.Exec.completeRide(driver._id.toString(), r2._id),
  ]);
  for (const u of [student, driver]) {
    const rows = await M.GreenPoints.find({ userId: u._id });
    assert.equal(rows.length, 2, 'one ledger row per ride');
    const sum = rows.reduce((a: number, x: any) => a + x.earnedPoints, 0);
    assert.equal(await balance(u._id), sum, `balance for ${u.email} equals the sum of both awards`);
    const balances = rows.map((x: any) => x.currentBalance).sort((a: number, b: number) => a - b);
    assert.equal(balances[1], sum, 'highest ledger balance is the total');
  }
});

test('ride without estimatedDistance uses haversine x 1.3 (not a flat 5 km), passenger from own points', async () => {
  await M.GreenPoints.deleteMany({});
  await M.CarbonSaving.deleteMany({});
  // Passenger rides only Main Gate -> Iscon on a driver trip that goes on to Gandhinagar.
  const ride = await ongoingRide(GANDHINAGAR, 30, { pickup: MAIN_GATE, drop: ISCON });
  await M.Exec.completeRide(driver._id.toString(), ride._id);

  const pKm = roadKm(MAIN_GATE, ISCON);
  const dKm = roadKm(MAIN_GATE, GANDHINAGAR);
  assert.ok(dKm > 20, 'sanity: long trip');

  const pRow = await M.GreenPoints.findOne({ userId: student._id });
  assert.equal(pRow.earnedPoints, 20 + Math.round(pKm * 2));
  const pCarbon = await M.CarbonSaving.findOne({ userId: student._id });
  assert.equal(pCarbon.carbonSaved, Number((0.1 * pKm).toFixed(3)));

  const dRow = await M.GreenPoints.findOne({ userId: driver._id });
  assert.equal(dRow.earnedPoints, 30 + Math.round(dKm * 2 * 1));
});

test('awardGreenPoints without a session: concurrent first-ever awards for a new user neither throw nor lose points', async () => {
  const mongoose = (await import('mongoose')).default;
  const { GreenPointsBalance } = await import('../src/models/greenPoints.model.js');
  for (let round = 0; round < 5; round++) {
    const userId = new mongoose.Types.ObjectId();
    const rides = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
    const results = await Promise.all(rides.map((rideId) => M.Exec.awardGreenPoints(userId, rideId, 10)));
    assert.equal(results.filter((x: any) => x === null).length, 0);
    const bal = await GreenPointsBalance.findOne({ userId });
    assert.equal(bal!.balance, 40, `round ${round}: balance is the sum of all awards`);
    assert.equal(await M.GreenPoints.countDocuments({ userId }), 4);
  }
});
