import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { io as ioClient, Socket } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { getVehicleId, publishRide, ISCON, MAIN_GATE } from './rides-fixtures.js';

/**
 * M1 (failing-first for N10 and the N7 stop-gap):
 * - booking events go out once, only after the transaction commits (even when it is retried);
 * - the public radar (REST + socket) never carries a permanent driver id or route endpoints,
 *   and campus-only rides are not broadcast to the campus-wide radar.
 */
let server: TestServer;
let driverToken: string;
let studentToken: string;
let vehicleId: string;
const M: Record<string, any> = {};
let student: any;

const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  vehicleId = await getVehicleId(server, driverToken);
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.User = (await import('../src/models/user.model.js')).User;
  M.getIO = (await import('../src/socket.js')).getIO;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  student = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

/** Make the first commit fail as a transient error (after aborting, as a real failed commit would). */
function failFirstCommitTransiently() {
  const proto: any = (mongoose as any).mongo.ClientSession.prototype;
  const original = proto.commitTransaction;
  let calls = 0;
  proto.commitTransaction = async function (this: any, ...args: any[]) {
    if (calls++ === 0) {
      await this.abortTransaction();
      throw new (mongoose as any).mongo.MongoServerError({
        errmsg: 'simulated write conflict at commit',
        code: 112,
        errorLabels: ['TransientTransactionError'],
      });
    }
    return original.apply(this, args);
  };
  return { restore: () => { proto.commitTransaction = original; }, commits: () => calls };
}

test('accepting a request announces it exactly once, only after the booking is committed, even when the transaction retries', async () => {
  const ride = await publishRide(server, driverToken, vehicleId, minutesFromNow(60), 3, ISCON);
  const req = await server.api(`/rides/${ride._id}/requests`, { method: 'POST', token: studentToken, body: { seatsRequested: 1 } });
  assert.equal(req.status, 201, JSON.stringify(req.json));
  const requestId = req.json.data.request._id;

  const io: any = M.getIO();
  const originalTo = io.to;
  const emits: { room: string; event: string; bookingCommitted: Promise<boolean> }[] = [];
  io.to = (room: string) => ({
    emit: (event: string) => {
      emits.push({ room, event, bookingCommitted: M.Booking.exists({ rideRequestId: requestId }).then(Boolean) });
      return true;
    },
  });
  const commit = failFirstCommitTransiently();
  let acc: any;
  try {
    acc = await server.api(`/ride-requests/${requestId}/accept`, { method: 'PATCH', token: driverToken, body: {} });
  } finally {
    commit.restore();
    io.to = originalTo;
  }
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  assert.ok(commit.commits() >= 2, 'the transaction was retried after the simulated commit failure');

  const passengerRoom = `user:${student._id}`;
  const accepted = emits.filter((e) => e.event === 'ride_accepted' && e.room === passengerRoom);
  assert.equal(accepted.length, 1, `ride_accepted must be emitted exactly once (got ${accepted.length})`);
  for (const e of emits) {
    assert.equal(await e.bookingCommitted, true, `${e.event} to ${e.room} was emitted before the booking was committed`);
  }
  assert.equal(await M.Booking.countDocuments({ rideRequestId: requestId }), 1, 'exactly one booking');
});

test('the radar REST payload has no permanent driver id or route endpoints', async () => {
  await publishRide(server, driverToken, vehicleId, minutesFromNow(90), 3, ISCON);
  const r = await server.api(`/rides/live-available?pickupLat=${MAIN_GATE.latitude}&pickupLng=${MAIN_GATE.longitude}`, { token: studentToken });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const drivers = r.json.data.drivers;
  assert.ok(drivers.length >= 1, 'a published public ride is on the radar');
  for (const d of drivers) {
    for (const key of ['driverId', 'source', 'destination', 'driverPhone']) {
      assert.equal(key in d, false, `radar entry exposes ${key}`);
    }
  }
});

test('a driver shows a rating only after someone has really rated them', async () => {
  const { RatingReview } = await import('../src/models/ratingReview.model.js');
  const { DriverProfile } = await import('../src/models/driverProfile.model.js');
  const driver = await M.User.findOne({ email: TEST_ACCOUNTS.driver.email });
  const profile = (await DriverProfile.findOne({ userId: driver._id }))!;
  await RatingReview.deleteMany({ driverProfileId: profile._id });
  assert.ok(profile.averageRating > 0, 'the profile carries a default score');

  const read = async () => {
    const radar = await server.api(`/rides/live-available?pickupLat=${MAIN_GATE.latitude}&pickupLng=${MAIN_GATE.longitude}`, { token: studentToken });
    const details = await server.api('/driver/verification/details', { token: driverToken });
    return { ratings: radar.json.data.drivers.map((d: any) => d.driverRating ?? null), reviewCount: details.json.data.reviewCount };
  };

  const before = await read();
  assert.ok(before.ratings.length >= 1);
  assert.ok(before.ratings.every((r: unknown) => r === null), 'the default score is not shown as a rating');
  assert.equal(before.reviewCount, 0);

  await RatingReview.create({ rideId: new mongoose.Types.ObjectId(), driverId: driver._id, driverProfileId: profile._id, passengerId: student._id, rating: 4 });
  const after = await read();
  assert.ok(after.ratings.includes(profile.averageRating), 'a reviewed driver shows the score');
  assert.equal(after.reviewCount, 1);
});

function connect(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(server.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

function nextRadarEvent(s: Socket, ms: number): Promise<any | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      s.off('live_driver_moved', handler);
      resolve(null);
    }, ms);
    const handler = (payload: any) => {
      clearTimeout(timer);
      resolve(payload);
    };
    s.once('live_driver_moved', handler);
  });
}

test('the radar socket never broadcasts campus-only rides and never carries driver id or endpoints', async () => {
  const campusOnly = await publishRide(server, driverToken, vehicleId, minutesFromNow(30), 3, ISCON);
  await M.Ride.updateOne({ _id: campusOnly._id }, { $set: { rideVisibility: 'campus_only' } });
  const publicRide = await publishRide(server, driverToken, vehicleId, minutesFromNow(31), 3, ISCON);

  const watcher = await connect(studentToken);
  const driverSocket = await connect(driverToken);
  try {
    watcher.emit('join_corridor_radar');
    await new Promise((r) => setTimeout(r, 300));

    const loc = { latitude: 23.0, longitude: 72.49, heading: 0, speed: 5, accuracyMeters: 10 };
    const hidden = nextRadarEvent(watcher, 1500);
    driverSocket.emit('driver_location_emit', { rideId: String(campusOnly._id), ...loc });
    assert.equal(await hidden, null, 'a campus-only ride must not appear on the campus-wide radar');

    const shown = nextRadarEvent(watcher, 3000);
    driverSocket.emit('driver_location_emit', { rideId: String(publicRide._id), ...loc });
    const payload = await shown;
    assert.ok(payload, 'a public ride with free seats is broadcast');
    for (const key of ['driverId', 'source', 'destination', 'driverPhone']) {
      assert.equal(key in payload, false, `radar socket payload exposes ${key}`);
    }
  } finally {
    watcher.disconnect();
    driverSocket.disconnect();
  }
});
