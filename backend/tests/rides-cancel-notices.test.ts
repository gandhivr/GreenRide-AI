import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { io as ioClient, Socket } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { geo, getVehicleId, ISCON, istDate, MAIN_GATE, publishRide } from './rides-fixtures.js';

/**
 * A cancellation reaches the people it affects: students with a seat, students still waiting for the
 * driver's answer, and the driver when a passenger cancels. Each is told once, after the commit,
 * with the time in India whatever the server's clock is.
 */
process.env.TZ = 'UTC'; // production clock; a developer PC in India would hide a wrong time

let server: TestServer;
let driverToken: string;
let bookedToken: string;
let waitingToken: string;
let vehicleId: string;
let driverId: string;
let bookedId: string;
let waitingId: string;
const M: Record<string, any> = {};

type Emit = { room: string; event: string; payload: any; committed: Promise<boolean> };

/** The next 03:00 UTC that is at least a day away: 8:30 am in India. */
function departureAt830India(): Date {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  d.setUTCHours(3, 0, 0, 0);
  if (d.getTime() < Date.now() + 24 * 3600 * 1000) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

/** "Tue, 30 Dec, 8:30 am", built without the formatter under test. 03:00 UTC is the same day in India. */
function expected830(d: Date): string {
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  const month = d.toISOString().slice(5, 7);
  const names: Record<string, string> = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sept', '10': 'Oct', '11': 'Nov', '12': 'Dec' };
  return `${day}, ${d.getUTCDate()} ${names[month]}, 8:30 am`;
}

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  ({ token: bookedToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  ({ token: waitingToken } = await server.login(TEST_ACCOUNTS.testStudent.email, TEST_ACCOUNTS.testStudent.password));
  vehicleId = await getVehicleId(server, driverToken);
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.RideRequest = (await import('../src/models/rideRequest.model.js')).RideRequest;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
  M.User = (await import('../src/models/user.model.js')).User;
  M.getIO = (await import('../src/socket.js')).getIO;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  const idOf = async (email: string) => String((await M.User.findOne({ email }))._id);
  driverId = await idOf(TEST_ACCOUNTS.driver.email);
  bookedId = await idOf(TEST_ACCOUNTS.student.email);
  waitingId = await idOf(TEST_ACCOUNTS.testStudent.email);
});

after(async () => {
  await server.close();
  await disconnectDb();
});

async function askToJoin(rideId: string, token: string): Promise<string> {
  const r = await server.api(`/rides/${rideId}/requests`, { method: 'POST', token, body: { seatsRequested: 1 } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data.request._id;
}

async function book(rideId: string, token: string): Promise<string> {
  const requestId = await askToJoin(rideId, token);
  const r = await server.api(`/ride-requests/${requestId}/accept`, { method: 'PATCH', token: driverToken, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return String((await M.Booking.findOne({ rideRequestId: requestId }))._id);
}

const cancelRide = (rideId: string) => server.api(`/rides/${rideId}/cancel`, { method: 'PATCH', token: driverToken, body: {} });
const cancelBooking = (bookingId: string, token: string) =>
  server.api(`/bookings/${bookingId}/cancel`, { method: 'PATCH', token, body: {} });

/** Record every emit while `work` runs. `committed` is what another reader sees in the database at that moment. */
async function recordEmits<T>(isCommitted: () => Promise<boolean>, work: () => Promise<T>): Promise<{ result: T; emits: Emit[] }> {
  const io: any = M.getIO();
  const originalTo = io.to;
  const emits: Emit[] = [];
  io.to = (room: string) => ({
    emit: (event: string, payload: any) => {
      emits.push({ room, event, payload, committed: isCommitted() });
      return true;
    },
  });
  try {
    return { result: await work(), emits };
  } finally {
    io.to = originalTo;
  }
}

/** Make the first commit fail as a transient error (after aborting, as a real failed commit would). */
async function withFailedFirstCommit<T>(work: () => Promise<T>): Promise<T> {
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
  try {
    const result = await work();
    assert.ok(calls >= 2, 'the transaction was retried after the simulated commit failure');
    return result;
  } finally {
    proto.commitTransaction = original;
  }
}

const notices = (userId: string, since: Date) => M.Notification.find({ userId, createdAt: { $gte: since } }).lean();
const inRoom = (emits: Emit[], room: string, event: string) => emits.filter((e) => e.room === room && e.event === event);
const rideCancelled = (rideId: string) => () => M.Ride.exists({ _id: rideId, rideStatus: 'cancelled' }).then(Boolean);

/** The open app gets the text that was stored, in the shape the app already reads. */
function assertSameNotice(emit: Emit, stored: any) {
  const { createdAt, ...rest } = emit.payload;
  assert.ok(createdAt instanceof Date);
  assert.deepEqual(rest, { type: stored.type, title: stored.title, message: stored.message, actionUrl: stored.actionUrl, isRead: false });
}

test('a driver cancelling tells the booked and the waiting student once, after the commit, even when it retries', async () => {
  assert.equal(new Date().getTimezoneOffset(), 0, 'this test must run on a UTC clock');
  const departure = departureAt830India();
  const ride = await publishRide(server, driverToken, vehicleId, departure);
  const rideId = String(ride._id);
  const bookingId = await book(rideId, bookedToken);
  const requestId = await askToJoin(rideId, waitingToken);

  const since = new Date();
  const { result, emits } = await recordEmits(rideCancelled(rideId), () => withFailedFirstCommit(() => cancelRide(rideId)));
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.equal((await M.Booking.findById(bookingId)).bookingStatus, 'cancelled');
  assert.equal((await M.RideRequest.findById(requestId)).requestStatus, 'cancelled', 'the waiting request is closed');

  const when = new RegExp(expected830(departure));
  const waiting = await notices(waitingId, since);
  assert.equal(waiting.length, 1, 'the waiting student has one stored notification');
  assert.equal(waiting[0].type, 'RIDE_REQUEST_CANCELLED');
  assert.equal(waiting[0].actionUrl, '/student/bookings');
  assert.match(waiting[0].message, when);
  assert.match(waiting[0].message, /asked to join/);
  assert.match(waiting[0].message, /search for another ride/);

  const booked = await notices(bookedId, since);
  assert.equal(booked.length, 1, 'the booked student has one stored notification');
  assert.equal(booked[0].actionUrl, '/student/bookings');
  assert.match(booked[0].message, when);

  for (const [userId, stored] of [[waitingId, waiting[0]], [bookedId, booked[0]]] as const) {
    const sent = inRoom(emits, `user:${userId}`, 'new_notification');
    assert.equal(sent.length, 1, 'one message to each open app');
    assertSameNotice(sent[0], stored);
  }
  const status = emits.filter((e) => e.event === 'ride_status_updated');
  assert.deepEqual(status.map((e) => e.room), [`ride:${rideId}`], 'the status goes to the ride room only');
  assert.equal(status[0].payload.rideId, rideId);
  assert.equal(status[0].payload.status, 'cancelled');
  assert.ok(status[0].payload.message);
  for (const e of emits) assert.equal(await e.committed, true, `${e.event} to ${e.room} was sent before the commit`);

  // Cancelling again changes nothing and tells nobody.
  const again = await recordEmits(rideCancelled(rideId), () => cancelRide(rideId));
  assert.equal(again.result.status, 200, JSON.stringify(again.result.json));
  assert.equal(again.emits.length, 0, 'nothing is sent on a second cancel');
  assert.equal((await notices(waitingId, since)).length, 1);
  assert.equal((await notices(bookedId, since)).length, 1);
});

test('a student with a seat and a waiting request on the same ride is told once', async () => {
  const ride = await publishRide(server, driverToken, vehicleId);
  const rideId = String(ride._id);
  const requestId = await askToJoin(rideId, bookedToken);
  const rideDoc = await M.Ride.findById(rideId);
  await M.Booking.create({
    rideId, passengerId: bookedId, driverId, driverProfileId: rideDoc.driverProfileId, seatsBooked: 1, bookingStatus: 'confirmed',
  });

  const since = new Date();
  const { result, emits } = await recordEmits(rideCancelled(rideId), () => cancelRide(rideId));
  assert.equal(result.status, 200, JSON.stringify(result.json));
  assert.equal((await M.RideRequest.findById(requestId)).requestStatus, 'cancelled');
  assert.equal((await notices(bookedId, since)).length, 1);
  assert.equal(inRoom(emits, `user:${bookedId}`, 'new_notification').length, 1);
});

test('every other way to cancel a ride also closes the waiting requests and tells those students once', async () => {
  const { RecurringTemplate } = await import('../src/models/recurringTemplate.model.js');
  const { DriverProfile } = await import('../src/models/driverProfile.model.js');
  const { AdminService } = await import('../src/services/admin.service.js');
  const profile = await DriverProfile.findOne({ userId: driverId });
  const departure = departureAt830India();
  const date = istDate(departure);
  const api = (method: string, path: string, body?: any) => server.api(path, { method, token: driverToken, ...(body && { body }) });

  const ways: Record<string, (templateId: string, rideId: string) => Promise<any>> = {
    'skip a date': (t) => api('POST', `/recurring-templates/${t}/exception`, { date, action: 'skip' }),
    'skip a date (old address)': (t) => api('POST', `/recurring-templates/${t}/skip-date`, { date }),
    'end the regular commute': (t) => api('DELETE', `/recurring-templates/${t}`),
    'delete the ride': (_t, r) => api('DELETE', `/rides/${r}`),
    'driver approval withdrawn': () => AdminService.revokeDriverEligibility(waitingId, driverId, 'Synthetic test reason'),
  };
  for (const [way, cancel] of Object.entries(ways)) {
    const template = await RecurringTemplate.create({
      driverId, driverProfileId: profile!._id, vehicleId, name: 'Daily commute', source: geo(MAIN_GATE), destination: geo(ISCON),
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6], departureTime: '08:30', availableSeats: 3,
      startDate: new Date(Date.now() - 86400000), endDate: new Date(Date.now() + 30 * 86400000),
    } as any);
    const ride = await publishRide(server, driverToken, vehicleId, departure);
    await M.Ride.updateOne({ _id: ride._id }, { $set: { recurringTemplateId: template._id, occurrenceDate: date, rideStatus: 'scheduled' } });
    const requestId = await askToJoin(String(ride._id), waitingToken);

    const since = new Date();
    const { result, emits } = await recordEmits(rideCancelled(String(ride._id)), () => cancel(String(template._id), String(ride._id)));
    if (result.status) assert.equal(result.status, 200, `${way}: ${JSON.stringify(result.json)}`);
    assert.equal((await M.Ride.findById(ride._id)).rideStatus, 'cancelled', way);
    assert.equal((await M.RideRequest.findById(requestId)).requestStatus, 'cancelled', way);
    const stored = await notices(waitingId, since);
    assert.equal(stored.length, 1, way);
    assert.equal(stored[0].type, 'RIDE_REQUEST_CANCELLED');
    assert.match(stored[0].message, new RegExp(`asked to join \\(${expected830(departure)}\\) was cancelled`));
    const sent = inRoom(emits, `user:${waitingId}`, 'new_notification');
    assert.equal(sent.length, 1, way);
    assertSameNotice(sent[0], stored[0]);
    assert.equal(await sent[0].committed, true, way);
  }
  await DriverProfile.updateOne({ _id: profile!._id }, { $set: { verificationStatus: 'VERIFIED' }, $unset: { revokedAt: 1, revokedBy: 1, rejectionReason: 1 } });
  await RecurringTemplate.deleteMany({});
});

test('skipping a date never cancels a ride of that day that is under way or finished', async () => {
  const { RecurringTemplate } = await import('../src/models/recurringTemplate.model.js');
  const departure = departureAt830India();
  const date = istDate(departure);
  const first = await publishRide(server, driverToken, vehicleId, departure);
  const template = await RecurringTemplate.create({
    driverId, driverProfileId: first.driverProfileId, vehicleId, name: 'Daily commute', source: geo(MAIN_GATE), destination: geo(ISCON),
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6], departureTime: '08:30', availableSeats: 3,
    startDate: new Date(Date.now() - 86400000), endDate: new Date(Date.now() + 30 * 86400000),
  } as any);
  for (const path of ['exception', 'skip-date']) {
    for (const rideStatus of ['ongoing', 'completed']) {
      await M.Ride.updateOne({ _id: first._id }, { $set: { recurringTemplateId: template._id, occurrenceDate: date, rideStatus } });
      const r = await server.api(`/recurring-templates/${template._id}/${path}`, { method: 'POST', token: driverToken, body: { date, action: 'skip' } });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal((await M.Ride.findById(first._id)).rideStatus, rideStatus, path);
    }
  }
  await RecurringTemplate.deleteMany({});
  await M.Ride.deleteOne({ _id: first._id });
});

test('a passenger cancelling tells the driver once, after the commit, even when it retries', async () => {
  const departure = departureAt830India();
  const ride = await publishRide(server, driverToken, vehicleId, departure);
  const rideId = String(ride._id);
  const bookingId = await book(rideId, bookedToken);

  const since = new Date();
  const committed = () => M.Booking.exists({ _id: bookingId, bookingStatus: 'cancelled' }).then(Boolean);
  const { result, emits } = await recordEmits(committed, () => withFailedFirstCommit(() => cancelBooking(bookingId, bookedToken)));
  assert.equal(result.status, 200, JSON.stringify(result.json));

  const stored = await notices(driverId, since);
  assert.equal(stored.length, 1);
  assert.equal(stored[0].actionUrl, '/driver/manage');
  assert.match(stored[0].message, new RegExp(expected830(departure)));
  const sent = inRoom(emits, `user:${driverId}`, 'new_notification');
  assert.equal(sent.length, 1);
  assertSameNotice(sent[0], stored[0]);
  assert.equal(await sent[0].committed, true, 'sent only after the commit');

  const again = await recordEmits(committed, () => cancelBooking(bookingId, bookedToken));
  assert.equal(again.result.status, 400, 'a second cancel is refused as before');
  assert.equal(again.emits.length, 0);
  assert.equal((await notices(driverId, since)).length, 1);
  assert.equal((await cancelRide(rideId)).status, 200);
});

function joinRide(token: string, rideId: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(server.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect_error', reject);
    s.once('chat_error', (e: any) => reject(new Error(e.message)));
    s.once('joined_room', () => resolve(s));
    s.once('connect', () => s.emit('join_room', { rideId }));
  });
}

test('a passenger who cancels leaves the ride room, and a failing socket does not fail the cancellation', async () => {
  const ride = await publishRide(server, driverToken, vehicleId);
  const rideId = String(ride._id);
  const bookingId = await book(rideId, bookedToken);
  const passenger = await joinRide(bookedToken, rideId);
  const driver = await joinRide(driverToken, rideId);
  const io: any = M.getIO();
  const originalTo = io.to;
  const members = async () => (await io.in(`ride:${rideId}`).fetchSockets()).map((s: any) => s.id).sort();
  try {
    assert.deepEqual(await members(), [passenger.id, driver.id].sort());

    io.to = () => { throw new Error('socket down'); };
    const cancelled = await cancelBooking(bookingId, bookedToken);
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.json));
    assert.deepEqual(await members(), [driver.id], 'only the passenger who cancelled left the room');

    const rideCancel = await cancelRide(rideId);
    assert.equal(rideCancel.status, 200, JSON.stringify(rideCancel.json));
    assert.equal(rideCancel.json.data.rideStatus, 'cancelled');
  } finally {
    io.to = originalTo;
    passenger.disconnect();
    driver.disconnect();
  }
});

test('a driver and a passenger cancelling at the same moment leave a clean state and tell each person at most once', async () => {
  const ride = await publishRide(server, driverToken, vehicleId);
  const rideId = String(ride._id);
  const bookingId = await book(rideId, bookedToken);
  await askToJoin(rideId, waitingToken);

  const since = new Date();
  const { result, emits } = await recordEmits(rideCancelled(rideId), () =>
    Promise.all([cancelRide(rideId), cancelRide(rideId), cancelBooking(bookingId, bookedToken)]));
  assert.equal(result[0].status, 200, JSON.stringify(result[0].json));
  assert.equal(result[1].status, 200, JSON.stringify(result[1].json));
  assert.ok([200, 400].includes(result[2].status), JSON.stringify(result[2].json));

  const saved = await M.Ride.findById(rideId);
  assert.equal(saved.rideStatus, 'cancelled');
  assert.equal(saved.bookedSeats, 0);
  assert.equal((await M.Booking.findById(bookingId)).bookingStatus, 'cancelled');
  assert.equal((await notices(waitingId, since)).length, 1);
  assert.equal(inRoom(emits, `user:${waitingId}`, 'new_notification').length, 1);
  // Exactly one of the two cancelled the seat, so exactly one of the two people hears about it.
  assert.equal((await notices(bookedId, since)).length + (await notices(driverId, since)).length, 1);
  const seatEmits = [...inRoom(emits, `user:${bookedId}`, 'new_notification'), ...inRoom(emits, `user:${driverId}`, 'new_notification')];
  assert.equal(seatEmits.length, 1);
});
