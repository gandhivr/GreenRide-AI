import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';
import { MAIN_GATE, ISCON, geo, getVehicleId, publishRide, tomorrow, istDate } from './rides-fixtures.js';

let server: TestServer;
let studentToken: string;
let driverToken: string;
let vehicleId: string;
let driverUser: any;
let RideRequest: any, RecurringTemplate: any, Ride: any, DriverProfile: any, User: any, Notification: any, Booking: any;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: studentToken } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password));
  ({ token: driverToken } = await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password));
  vehicleId = await getVehicleId(server, driverToken);
  ({ RideRequest } = await import('../src/models/rideRequest.model.js'));
  ({ RecurringTemplate } = await import('../src/models/recurringTemplate.model.js'));
  ({ Ride } = await import('../src/models/ride.model.js'));
  ({ DriverProfile } = await import('../src/models/driverProfile.model.js'));
  ({ User } = await import('../src/models/user.model.js'));
  ({ Notification } = await import('../src/models/notification.model.js'));
  ({ Booking } = await import('../src/models/booking.model.js'));
  driverUser = await User.findOne({ email: TEST_ACCOUNTS.driver.email });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

beforeEach(async () => {
  await RideRequest.deleteMany({});
  await RecurringTemplate.deleteMany({});
  await Ride.deleteMany({});
  await Booking.deleteMany({});
  await Notification.deleteMany({});
});

/** HH:mm of an instant in IST (Asia/Kolkata, UTC+5:30). */
function istHHmm(d: Date, offsetMin = 0): string {
  const t = new Date(d.getTime() + 330 * 60 * 1000 + offsetMin * 60 * 1000);
  return t.toISOString().slice(11, 16);
}

const broadcastBody = (depart = tomorrow()) => ({
  pickupPoint: MAIN_GATE,
  dropPoint: ISCON,
  seatsRequested: 1,
  departureTime: depart.toISOString(),
  departureDate: istDate(depart),
});

async function addTemplate(over: Record<string, any> = {}) {
  const profile = await DriverProfile.findOne({ userId: driverUser._id });
  return RecurringTemplate.create({
    driverId: driverUser._id,
    driverProfileId: profile._id,
    vehicleId,
    name: 'Daily commute',
    source: geo(MAIN_GATE),
    destination: geo(ISCON),
    daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
    departureTime: istHHmm(tomorrow()),
    availableSeats: 3,
    startDate: new Date(Date.now() - 86400000),
    endDate: new Date(Date.now() + 30 * 86400000),
    ...over,
  });
}

test('(a) no rides but a verified driver with an active recurring template on the corridor is notified', async () => {
  await addTemplate();
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
  const doc = await RideRequest.findOne({ requestStatus: 'broadcasting' });
  assert.ok(doc, 'broadcasting request exists');
  assert.deepEqual(doc.eligibleDrivers.map(String), [String(driverUser._id)]);
  assert.equal(doc.candidateRides.length, 0);
  const note = await Notification.findOne({ userId: driverUser._id, type: 'RIDE_REQUEST_RECEIVED' });
  assert.ok(note, 'driver was notified');
});

test('(a2) reverse-direction template (evening trip) also matches', async () => {
  await addTemplate({ source: geo(ISCON), destination: geo(MAIN_GATE) });
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
});

test('(a3) paused template or far-away template does not match', async () => {
  await addTemplate({ status: 'PAUSED' });
  await addTemplate({
    source: geo({ address: 'Somewhere far', latitude: 23.2, longitude: 72.7 }),
    destination: geo(ISCON),
  });
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.equal(r.status, 404);
});

test('(b) no rides and no matching drivers gives a friendly 404', async () => {
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.equal(r.status, 404);
  assert.match(String(r.json?.message), /No nearby eligible drivers/i);
  assert.equal(await RideRequest.countDocuments({}), 0);
});

test('(c) existing behaviour: a published matching ride still succeeds', async () => {
  const ride = await publishRide(server, driverToken, vehicleId);
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
  const doc = await RideRequest.findOne({ requestStatus: 'broadcasting' });
  assert.deepEqual(doc.eligibleDrivers.map(String), [String(driverUser._id)]);
  assert.deepEqual(doc.candidateRides.map(String), [String(ride._id)]);
});

test('(d) a driver without any ride cannot accept a template-based broadcast: clear 4xx, no crash', async () => {
  await addTemplate();
  const b = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  const id = b.json?.data?.request?._id;
  assert.ok(id, JSON.stringify(b.json));
  const doc = await RideRequest.findById(id);
  assert.ok(doc);
  const acc = await server.api(`/ride-requests/${id}/accept`, { method: 'PATCH', token: driverToken, body: {} });
  assert.ok(acc.status >= 400 && acc.status < 500, `status ${acc.status} ${JSON.stringify(acc.json)}`);
  assert.match(String(acc.json?.message), /Publish a ride for this route first/);
  assert.equal((await RideRequest.findById(id)).requestStatus, 'broadcasting');
});

test('(e) template that only starts next month is not notified', async () => {
  await addTemplate({ startDate: new Date(Date.now() + 30 * 86400000), endDate: new Date(Date.now() + 90 * 86400000) });
  const r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody() });
  assert.equal(r.status, 404, JSON.stringify(r.json));
});

test('(f) template time of day must be within 90 minutes of the request (return time also counts)', async () => {
  const depart = tomorrow();
  // Far from the requested time, no return time: not notified.
  await addTemplate({ departureTime: istHHmm(depart, 6 * 60) });
  let r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.equal(r.status, 404, JSON.stringify(r.json));

  // Just outside the window.
  await RecurringTemplate.deleteMany({});
  await addTemplate({ departureTime: istHHmm(depart, 100) });
  r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.equal(r.status, 404, JSON.stringify(r.json));

  // Return time matches even though the outbound time does not.
  await RecurringTemplate.deleteMany({});
  await addTemplate({ departureTime: istHHmm(depart, 6 * 60), returnDepartureTime: istHHmm(depart, -60), commuteType: 'both' });
  r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.ok(r.status === 200 || r.status === 201, `return time: ${r.status} ${JSON.stringify(r.json)}`);

  // Inside the window.
  await RecurringTemplate.deleteMany({});
  await RideRequest.deleteMany({});
  await addTemplate({ departureTime: istHHmm(depart, 80) });
  r = await server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });
  assert.ok(r.status === 200 || r.status === 201, `in window: ${r.status} ${JSON.stringify(r.json)}`);
});

// ---- A broadcast works end to end: the asked driver sees it, answers it, and the student is told ----

/** 12:00 IST on the day 26 hours from now: other rides of that day can be placed around it. */
const noon = () => new Date(`${istDate(tomorrow())}T12:00:00+05:30`);
const plusMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

const broadcast = (depart = tomorrow()) =>
  server.api('/ride-requests/broadcast', { method: 'POST', token: studentToken, body: broadcastBody(depart) });

async function openBroadcast(depart = tomorrow()): Promise<string> {
  const r = await broadcast(depart);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data.request._id;
}

async function list(which: 'my' | 'incoming', token: string, query = '') {
  const r = await server.api(`/ride-requests/${which}${query}`, { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data as { requests: any[]; total: number; pages: number };
}

const answer = (id: string, action: 'accept' | 'reject', token = driverToken, body = {}) =>
  server.api(`/ride-requests/${id}/${action}`, { method: 'PATCH', token, body });

/** A copy of a published ride with some fields changed, stored directly. */
async function copyRide(ride: any, over: Record<string, any>) {
  const { _id, createdAt, updatedAt, ...doc } = await Ride.findById(ride._id).lean();
  return Ride.create({ ...doc, ...over });
}

test('(g) the asked driver sees the broadcast, accepts it, and the student then has that ride', async () => {
  const depart = noon();
  const ride = await publishRide(server, driverToken, vehicleId, depart);
  const id = await openBroadcast(depart);

  const incoming = await list('incoming', driverToken);
  assert.equal(incoming.total, 1);
  assert.equal(incoming.requests.length, 1, 'the broadcast is in the driver list');
  const seen = incoming.requests[0];
  assert.equal(seen._id, id);
  assert.equal(seen.requestStatus, 'broadcasting');
  assert.equal(seen.effectiveStatus, 'broadcasting');
  assert.ok(!seen.rideId);
  assert.equal(new Date(seen.departureTime).getTime(), depart.getTime());
  assert.equal(seen.pickupPoint.address, MAIN_GATE.address);
  assert.ok(seen.passengerId.fullName);

  // The list of one ride only has requests for that ride.
  const one = await server.api(`/rides/${ride._id}/requests`, { token: driverToken });
  assert.equal(one.json.data.total, 0);

  const mine = await list('my', studentToken);
  assert.equal(mine.requests[0].effectiveStatus, 'broadcasting');
  for (const r of [seen, mine.requests[0]]) assert.equal('eligibleDrivers' in r, false, 'other drivers are never listed');

  const acc = await answer(id, 'accept');
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  assert.equal('eligibleDrivers' in acc.json.data.request, false);
  const after = (await list('my', studentToken)).requests[0];
  assert.equal(after.requestStatus, 'accepted');
  assert.equal(after.rideId._id, String(ride._id));
});

test('(h) broadcasts and direct requests share one sorted, paginated list', async () => {
  const depart = noon();
  const ride = await publishRide(server, driverToken, vehicleId, depart);
  const { token: otherStudent } = await server.login(TEST_ACCOUNTS.testStudent.email, TEST_ACCOUNTS.testStudent.password);
  const direct = await server.api(`/rides/${ride._id}/requests`, { method: 'POST', token: otherStudent, body: { seatsRequested: 1 } });
  assert.equal(direct.status, 201, JSON.stringify(direct.json));
  const id = await openBroadcast(depart);

  const first = await list('incoming', driverToken, '?limit=1&page=1');
  const second = await list('incoming', driverToken, '?limit=1&page=2');
  assert.deepEqual([first.total, first.pages], [2, 2]);
  assert.deepEqual([first.requests[0]._id, second.requests[0]._id], [id, direct.json.data.request._id], 'newest first');
});

test('(i) a driver who was not asked does not see the broadcast and cannot accept it', async () => {
  await publishRide(server, driverToken, vehicleId);
  const id = await openBroadcast();
  const { token: otherDriver } = await server.login(TEST_ACCOUNTS.testDriver.email, TEST_ACCOUNTS.testDriver.password);
  assert.equal((await list('incoming', otherDriver)).total, 0);
  assert.equal((await answer(id, 'accept', otherDriver)).status, 409);
});

test('(j) a live request is not listed, does not turn expired here, and is not closed by a new broadcast', async () => {
  await publishRide(server, driverToken, vehicleId);
  const student = await User.findOne({ email: TEST_ACCOUNTS.student.email });
  const live = await RideRequest.create({
    passengerId: student._id, mode: 'live', requestStatus: 'broadcasting', seatsRequested: 1,
    pickupPoint: geo(MAIN_GATE), dropPoint: geo(ISCON),
    eligibleDrivers: [driverUser._id], expiresAt: new Date(Date.now() + 60_000),
  });
  assert.equal((await list('incoming', driverToken)).total, 0);

  await RideRequest.updateOne({ _id: live._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await list('my', studentToken)).requests[0].effectiveStatus, 'broadcasting');
  assert.equal((await broadcast()).status, 409);
  assert.equal((await RideRequest.findById(live._id)).requestStatus, 'broadcasting');
});

test('(k) an expired broadcast is not listed, cannot be accepted, shows expired and does not block a new one', async () => {
  await publishRide(server, driverToken, vehicleId);
  const id = await openBroadcast();
  assert.equal((await broadcast()).status, 409, 'an open broadcast still blocks a second one');

  await RideRequest.updateOne({ _id: id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await list('incoming', driverToken)).total, 0);
  assert.equal((await list('my', studentToken)).requests[0].effectiveStatus, 'expired');
  const acc = await answer(id, 'accept');
  assert.equal(acc.status, 409, JSON.stringify(acc.json));
  assert.match(acc.json.message, /expired/i);
  assert.equal(await Booking.countDocuments({}), 0);

  const next = await openBroadcast();
  assert.notEqual(next, id);
  assert.equal((await RideRequest.findById(id)).requestStatus, 'expired');
});

test('(l) a waiting request blocks a broadcast only while its ride is still open', async () => {
  await addTemplate();
  for (const [change, status] of [
    [{}, 409],
    [{ rideStatus: 'cancelled' }, 201],
    [{ isDeleted: true }, 201],
    [{ departureTime: new Date(Date.now() - 60_000) }, 201],
  ] as const) {
    await RideRequest.deleteMany({});
    await Ride.deleteMany({});
    const ride = await publishRide(server, driverToken, vehicleId);
    const direct = await server.api(`/rides/${ride._id}/requests`, { method: 'POST', token: studentToken, body: { seatsRequested: 1 } });
    assert.equal(direct.status, 201, JSON.stringify(direct.json));
    await Ride.updateOne({ _id: ride._id }, { $set: change });
    const r = await broadcast();
    assert.equal(r.status, status, `${JSON.stringify(change)}: ${JSON.stringify(r.json)}`);
  }
});

test('(m) accepting picks the fitting ride, not one in the other direction or on another day', async () => {
  const depart = noon();
  const wrongDay = await publishRide(server, driverToken, vehicleId, plusMinutes(depart, 24 * 60));
  await copyRide(wrongDay, { departureTime: depart, source: geo(ISCON), destination: geo(MAIN_GATE) });
  await copyRide(wrongDay, { departureTime: depart, bookedSeats: 3 });
  await addTemplate({ departureTime: istHHmm(depart) });

  // No fitting ride yet: the driver is told to publish one, also when naming a ride that does not fit.
  const id = await openBroadcast(depart);
  for (const body of [{}, { rideId: String(wrongDay._id) }]) {
    const none = await answer(id, 'accept', driverToken, body);
    assert.equal(none.status, 404, JSON.stringify(none.json));
    assert.match(none.json.message, /Publish a ride for this route first/);
  }

  await copyRide(wrongDay, { departureTime: plusMinutes(depart, -100) });
  const closest = await copyRide(wrongDay, { departureTime: plusMinutes(depart, 30) });
  const acc = await answer(id, 'accept');
  assert.equal(acc.status, 200, JSON.stringify(acc.json));
  assert.equal(acc.json.data.request.rideId._id, String(closest._id));
});

test('(m2) a ride that passes far from the drop is not taken, although it starts at the same place and time', async () => {
  const depart = noon();
  const nextDay = await publishRide(server, driverToken, vehicleId, plusMinutes(depart, 24 * 60));
  const vatva = { address: 'Vatva', latitude: 22.96, longitude: 72.62 }; // Iscon is 3.7 km off this road
  await copyRide(nextDay, { departureTime: depart, destination: geo(vatva), intermediateStops: [] });
  await addTemplate({ departureTime: istHHmm(depart) });

  const none = await answer(await openBroadcast(depart), 'accept');
  assert.equal(none.status, 404, JSON.stringify(none.json));
  assert.match(none.json.message, /Publish a ride for this route first/);
  assert.equal(await Booking.countDocuments({}), 0);
});

test('(n) the ride closest to the wanted time is taken; a ride the driver names comes first', async () => {
  const depart = noon();
  const found = await publishRide(server, driverToken, vehicleId, plusMinutes(depart, 60));
  let id = await openBroadcast(depart);
  const closer = await copyRide(found, { departureTime: depart });
  let acc = await answer(id, 'accept');
  assert.equal(acc.json.data?.request.rideId._id, String(closer._id), JSON.stringify(acc.json));

  // The student is told which ride it is.
  const student = await User.findOne({ email: TEST_ACCOUNTS.student.email });
  const told = await Notification.findOne({ userId: student._id, type: 'RIDE_REQUEST_ACCEPTED' });
  assert.match(told.message, /confirmed for your ride on .*12:00 pm/i);

  await Booking.deleteMany({});
  await RideRequest.deleteMany({});
  id = await openBroadcast(depart);
  acc = await answer(id, 'accept', driverToken, { rideId: String(found._id) });
  assert.equal(acc.json.data?.request.rideId._id, String(found._id), JSON.stringify(acc.json));

  // Without a wanted time, the ride that was found for the student comes first.
  await Booking.deleteMany({});
  await RideRequest.deleteMany({});
  id = await openBroadcast(depart);
  await RideRequest.updateOne({ _id: id }, { $set: { candidateRides: [found._id] }, $unset: { departureTime: 1 } });
  acc = await answer(id, 'accept');
  assert.equal(acc.json.data?.request.rideId._id, String(found._id), JSON.stringify(acc.json));
});

test('(n2) only drivers who leave within 90 minutes of the wanted time are asked, and only such a ride is taken', async () => {
  const depart = noon();
  const early = await publishRide(server, driverToken, vehicleId, plusMinutes(depart, -100));
  assert.equal((await broadcast(depart)).status, 404, 'a ride 100 minutes earlier is no reason to ask its driver');

  // A driver who usually leaves at that time is asked instead, and may not answer with the early ride.
  await addTemplate({ departureTime: istHHmm(depart) });
  const id = await openBroadcast(depart);
  assert.equal((await RideRequest.findById(id)).candidateRides.length, 0);
  assert.equal((await answer(id, 'accept')).status, 404);
  assert.equal((await answer(id, 'accept', driverToken, { rideId: String(early._id) })).status, 404);
  const fitting = await copyRide(early, { departureTime: plusMinutes(depart, -80) });
  const acc = await answer(id, 'accept');
  assert.equal(acc.json.data?.request.rideId._id, String(fitting._id), JSON.stringify(acc.json));
});

test('(n3) a ride this student has booked before is not offered again: it can be booked only once', async () => {
  const depart = noon();
  const ride = await publishRide(server, driverToken, vehicleId, depart);
  const id = await openBroadcast(depart);
  assert.equal((await answer(id, 'accept')).status, 200);
  await Booking.updateMany({}, { $set: { bookingStatus: 'cancelled' } });
  await RideRequest.updateMany({}, { $set: { requestStatus: 'cancelled' } });
  await Ride.updateOne({ _id: ride._id }, { $set: { bookedSeats: 0 } });

  assert.equal((await broadcast(depart)).status, 404, 'the only ride was booked before');
  const other = await copyRide(ride, { departureTime: plusMinutes(depart, 45) });
  const again = await openBroadcast(depart);
  assert.deepEqual((await RideRequest.findById(again)).candidateRides.map(String), [String(other._id)]);
  const acc = await answer(again, 'accept');
  assert.equal(acc.json.data?.request.rideId._id, String(other._id), JSON.stringify(acc.json));
});

test('(n5) a driver who asks for a ride is never asked to drive it, and cannot accept the own request', async () => {
  const depart = noon();
  const ride = await publishRide(server, driverToken, vehicleId, depart);
  const ask = () => server.api('/ride-requests/broadcast', { method: 'POST', token: driverToken, body: broadcastBody(depart) });
  assert.equal((await ask()).status, 404, 'the only ride is their own');

  // A request from before this rule, still open with the requester among the asked drivers.
  const id = await openBroadcast(depart);
  await RideRequest.updateOne({ _id: id }, { $set: { passengerId: driverUser._id } });
  const own = await answer(id, 'accept');
  assert.equal(own.status, 400, JSON.stringify(own.json));
  assert.equal(await Booking.countDocuments({}), 0);
  assert.equal((await Ride.findById(ride._id)).bookedSeats, 0);
});

test('(n4) before accepting, an asked driver never gets the exact pickup or drop', async () => {
  await addTemplate();
  const { getIO } = await import('../src/socket.js');
  const io: any = getIO();
  const originalTo = io.to;
  const sent: any[] = [];
  io.to = () => ({ emit: (event: string, payload: any) => { sent.push({ event, payload }); return true; } });
  let id: string;
  try {
    // The app's GPS button and map write the position into the address itself.
    const r = await server.api('/ride-requests/broadcast', {
      method: 'POST',
      token: studentToken,
      body: {
        ...broadcastBody(),
        pickupPoint: { ...MAIN_GATE, address: 'Current Location (22.99751, 72.48882)' },
        dropPoint: { ...ISCON, address: 'Selected Location (23.0273, 72.5075)' },
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    id = r.json.data.request._id;
  } finally {
    io.to = originalTo;
  }
  const seen = (await list('incoming', driverToken)).requests[0];
  assert.deepEqual(seen.pickupPoint, { address: 'Current Location' });
  assert.deepEqual(seen.dropPoint, { address: 'Selected Location' });

  const note = await Notification.findOne({ userId: driverUser._id, type: 'RIDE_REQUEST_RECEIVED' });
  const declined = await answer(id, 'reject');
  assert.equal(declined.status, 200, JSON.stringify(declined.json));
  for (const [where, value] of Object.entries({ list: seen, live: sent, notice: note.message, declined: declined.json }))
    assert.doesNotMatch(JSON.stringify(value), /22\.99|72\.48|23\.02|72\.50/, where);

  // The student still sees their own exact points.
  assert.equal((await list('my', studentToken)).requests[0].pickupPoint.location.coordinates[0], MAIN_GATE.longitude);
});

test('(o) rejecting works without a ride; the last asked driver closes the request and the student is told', async () => {
  await addTemplate();
  const id = await openBroadcast();
  const other = await User.findOne({ email: TEST_ACCOUNTS.testDriver.email });
  const { token: otherDriver } = await server.login(TEST_ACCOUNTS.testDriver.email, TEST_ACCOUNTS.testDriver.password);
  await RideRequest.updateOne({ _id: id }, { $addToSet: { eligibleDrivers: other._id } });

  const student = await User.findOne({ email: TEST_ACCOUNTS.student.email });
  const told = () => Notification.find({ userId: student._id, type: 'RIDE_REQUEST_REJECTED' });

  const first = await answer(id, 'reject');
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal((await list('incoming', driverToken)).total, 0, 'gone for the driver who declined');
  assert.equal((await list('incoming', otherDriver)).total, 1, 'still open for the other driver');
  assert.equal((await RideRequest.findById(id)).requestStatus, 'broadcasting');
  assert.equal((await told()).length, 0);

  const last = await answer(id, 'reject', otherDriver);
  assert.equal(last.status, 200, JSON.stringify(last.json));
  assert.equal((await RideRequest.findById(id)).requestStatus, 'rejected');
  const notes = await told();
  assert.equal(notes.length, 1);
  assert.match(notes[0].message, /search again/i);
  await openBroadcast();
});

test('(p) each asked driver gets new_notification once, in the same shape as other booking notifications', async () => {
  await addTemplate();
  const { getIO } = await import('../src/socket.js');
  const io: any = getIO();
  const originalTo = io.to;
  const emits: { room: string; event: string; payload: any }[] = [];
  io.to = (room: string) => ({ emit: (event: string, payload: any) => { emits.push({ room, event, payload }); return true; } });
  try {
    await openBroadcast();
  } finally {
    io.to = originalTo;
  }
  const mine = emits.filter((e) => e.room === `user:${driverUser._id}`);
  const notes = mine.filter((e) => e.event === 'new_notification');
  assert.equal(notes.length, 1);
  assert.deepEqual(Object.keys(notes[0].payload).sort(), ['actionUrl', 'createdAt', 'isRead', 'message', 'title', 'type']);
  assert.equal(notes[0].payload.type, 'RIDE_REQUEST_RECEIVED');
  assert.equal(notes[0].payload.actionUrl, '/driver/requests');
  assert.equal(mine.filter((e) => e.event === 'new_ride_request').length, 1);
  assert.equal(await Notification.countDocuments({ userId: driverUser._id, type: 'RIDE_REQUEST_RECEIVED' }), 1);
});
