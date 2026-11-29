import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide, ISCON } from './rides-fixtures.js';

let server: TestServer;
let driverToken: string;
let vehicleId: string;
let M: Record<string, any> = {};
let driver: any, student: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  vehicleId = await getVehicleId(server, driverToken);
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.User = (await import('../src/models/user.model.js')).User;
  M.Exec = (await import('../src/services/rideExecution.service.js')).RideExecutionService;
  M.getIO = (await import('../src/socket.js')).getIO;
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

async function ongoingRide() {
  const ride = await publishRide(server, driverToken, vehicleId, new Date(Date.now() + 26 * 3600000), 3, ISCON);
  await M.Ride.updateOne({ _id: ride._id }, { $set: { rideStatus: 'ongoing', estimatedDistance: 0 } });
  await M.Booking.create({
    rideId: ride._id, passengerId: student._id, driverId: driver._id, seatsBooked: 1,
    bookingStatus: 'ongoing', otpVerified: true,
  });
  return ride;
}

/** Spy on io.to(room).emit; each emit also snapshots the persisted ride status at emit time. */
function spyIO() {
  const io: any = M.getIO();
  assert.ok(io, 'test server initialised socket.io');
  const original = io.to;
  const calls: { room: string; event: string; persisted: Promise<string | undefined> }[] = [];
  io.to = (room: string) => ({
    emit: (event: string, payload: any) => {
      calls.push({ room, event, persisted: M.Ride.findById(payload?.rideId).then((r: any) => r?.rideStatus) });
      return true;
    },
  });
  return { calls, restore: () => { io.to = original; } };
}

/** Make the first commit fail with a TransientTransactionError so withTransaction retries. */
function failFirstCommitTransiently() {
  const proto: any = (mongoose as any).mongo.ClientSession.prototype;
  const original = proto.commitTransaction;
  let failed = 0;
  proto.commitTransaction = async function (this: any, ...args: any[]) {
    if (failed++ === 0) {
      throw Object.assign(new Error('simulated write conflict'), {
        hasErrorLabel: (l: string) => l === 'TransientTransactionError',
      });
    }
    return original.apply(this, args);
  };
  return { restore: () => { proto.commitTransaction = original; }, failures: () => failed };
}

test('completeRide emits ride_status_updated exactly once per room, only after commit, even when the transaction retries', async () => {
  const ride = await ongoingRide();
  const spy = spyIO();
  const fail = failFirstCommitTransiently();
  try {
    await M.Exec.completeRide(driver._id.toString(), ride._id);
  } finally {
    fail.restore();
    spy.restore();
  }
  assert.ok(fail.failures() >= 2, 'a retry really happened (commit called at least twice)');
  const rideRoom = spy.calls.filter((c) => c.room === `ride:${ride._id}`);
  const userRoom = spy.calls.filter((c) => c.room === `user:${student._id}`);
  assert.equal(rideRoom.length, 1, 'one ride-room emit');
  assert.equal(userRoom.length, 1, 'one passenger emit');
  for (const c of spy.calls) {
    assert.equal(await c.persisted, 'completed', 'ride was persisted as completed when the emit fired');
  }
});
