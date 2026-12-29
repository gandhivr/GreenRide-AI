import { TEST_ACCOUNTS, setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

let server: TestServer;
let token: string;
let booker: string;
let waiter: string;
/** The routine exactly as the form sends it. */
let form: Record<string, unknown>;

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  token = (await server.login(TEST_ACCOUNTS.driver.email, TEST_ACCOUNTS.driver.password)).token;
  booker = (await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password)).token;
  waiter = (await server.login(TEST_ACCOUNTS.testStudent.email, TEST_ACCOUNTS.testStudent.password)).token;
});

const profile = async () => (await server.api('/commute/profile', { token })).json.data;
const save = (body: Record<string, unknown>) => server.api('/commute/profile', { method: 'POST', token, body });
const askToJoin = async (rideId: string, student: string): Promise<string> => {
  const r = await server.api(`/rides/${rideId}/requests`, { method: 'POST', token: student, body: { seatsRequested: 1 } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json.data.request._id;
};

after(async () => {
  await server.close();
  await disconnectDb();
});

test('GET /api/commute/profile exists and returns an empty profile before setup', async () => {
  const r = await server.api('/commute/profile', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal(r.json.data.profile, null);
});

test('GET /api/rides/vehicles lists the approved vehicle', async () => {
  const r = await server.api('/rides/vehicles', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.ok(Array.isArray(r.json.data.vehicles));
  assert.ok(r.json.data.vehicles.length >= 1);
});

test('driver can save the regular commute routine exactly as the form sends it, then read it back', async () => {
  const veh = await server.api('/rides/vehicles', { token });
  const vehicleId = veh.json.data.vehicles[0]._id;
  form = {
    homeAddress: 'Bapunagar, Ahmedabad',
    homeLat: 23.0378,
    homeLng: 72.6322,
    // M5 (N19): the form now sends the chosen gate and its coordinates from GET /api/geo/campus. The old
    // payload (72.4862) was 0.27 km from the gate the server used - the mismatch this milestone removes.
    collegeAddress: 'LJ Campus Main Gate',
    collegeLat: 22.9975,
    collegeLng: 72.4888,
    collegeGateId: 'lj-main-gate',
    morningDepartureTime: '08:00',
    eveningReturnTime: '16:30',
    activeDays: [1, 2, 3, 4, 5],
    availableSeats: 2,
    vehicleId,
    maxPickupRadiusMeters: 2000,
    maxRouteDeviationKm: 3,
    preferredPickupAreas: ['Bapunagar', 'Iscon'],
  };
  const saved = await save(form);
  assert.ok(saved.status >= 200 && saved.status < 300, JSON.stringify(saved.json));

  const get = await server.api('/commute/profile', { token });
  assert.equal(get.status, 200);
  assert.equal(get.json.data.profile.homeLocation.address, 'Bapunagar, Ahmedabad');
  assert.equal(get.json.data.profile.morningDepartureTime, '08:00');

  const tpl = await server.api('/commute/recurring-templates', { token });
  assert.equal(tpl.status, 200, JSON.stringify(tpl.json));
});

test('the profile says whether the routine is paused, in the field the driver page reads', async () => {
  const { template } = await profile();
  assert.equal(template.status, 'ACTIVE');
  const turn = (what: string) => server.api(`/commute/recurring-templates/${template._id}/${what}`, { method: 'PATCH', token });
  assert.equal((await turn('pause')).status, 200);
  assert.equal((await profile()).template.status, 'PAUSED');
  assert.equal((await turn('resume')).status, 200);
  assert.equal((await profile()).template.status, 'ACTIVE');
});

test('a skipped day leaves the list of upcoming rides', async () => {
  const { template, upcomingRides } = await profile();
  const date = upcomingRides[0].occurrenceDate;
  const skip = await server.api(`/commute/recurring-templates/${template._id}/exception`, { method: 'POST', token, body: { date, action: 'skip' } });
  assert.equal(skip.status, 200, JSON.stringify(skip.json));
  const left = (await profile()).upcomingRides;
  assert.ok(left.length > 0);
  assert.ok(!left.some((r: any) => r.occurrenceDate === date), 'the skipped day is still listed');
});

test('a changed routine reaches the rides it already created; a booked ride stays as it was booked', async () => {
  const before = (await profile()).upcomingRides;
  const [booked, asked] = before.filter((r: any) => r.commuteType === 'morning');
  const evening = before.filter((r: any) => r.commuteType === 'evening').map((r: any) => r._id);
  const requestId = await askToJoin(booked._id, booker);
  const accepted = await server.api(`/ride-requests/${requestId}/accept`, { method: 'PATCH', token, body: {} });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.json));
  await askToJoin(asked._id, waiter);

  // Saved again without a change: every ride stays, and so does the waiting request.
  const same = await save(form);
  assert.equal(same.json.data.bookedRidesKept, 0);
  assert.deepEqual((await profile()).upcomingRides.map((r: any) => r._id), before.map((r: any) => r._id));

  // 08:00 becomes 09:15 in the morning.
  const changed = await save({ ...form, morningDepartureTime: '09:15' });
  assert.equal(changed.status, 200, JSON.stringify(changed.json));
  assert.equal(changed.json.data.bookedRidesKept, 1);
  const after = (await profile()).upcomingRides;
  const utc = (r: any) => new Date(r.departureTime).toISOString().slice(11, 16);
  for (const r of after.filter((x: any) => x.commuteType === 'morning')) {
    assert.equal(utc(r), r._id === booked._id ? '02:30' : '03:45', `${r.occurrenceDate} leaves at ${utc(r)} UTC`);
  }
  assert.ok(after.some((r: any) => r._id === booked._id), 'the booked ride is still there');
  assert.ok(!after.some((r: any) => r._id === asked._id), 'the unbooked ride with the old time is gone');
  assert.deepEqual(after.filter((r: any) => r.commuteType === 'evening').map((r: any) => r._id), evening, 'the evening rides did not change');

  // The student who was waiting for an answer is told, and the request is closed.
  const mine = (await server.api('/ride-requests/my', { token: waiter })).json.data.requests;
  assert.equal(mine.find((r: any) => String(r.rideId?._id ?? r.rideId) === asked._id)?.requestStatus, 'cancelled', JSON.stringify(mine).slice(0, 400));
  const notes = (await server.api('/notifications', { token: waiter })).json.data.notifications;
  assert.equal(notes.filter((n: any) => n.type === 'RIDE_REQUEST_CANCELLED').length, 1);

  // Fewer days and one seat: no ride is left on a day that was taken out, and the seats follow.
  const lastDay = new Date(`${after.at(-1).occurrenceDate}T00:00:00Z`).getUTCDay();
  const fewer = await save({ ...form, morningDepartureTime: '09:15', availableSeats: 1, activeDays: [1, 2, 3, 4, 5].filter((d) => d !== lastDay) });
  assert.equal(fewer.status, 200, JSON.stringify(fewer.json));
  for (const r of (await profile()).upcomingRides) {
    if (r._id === booked._id) continue;
    assert.notEqual(new Date(`${r.occurrenceDate}T00:00:00Z`).getUTCDay(), lastDay, `${r.occurrenceDate} is no longer a commute day`);
    assert.equal(r.availableSeats, 1);
  }
});

test('a changed routine leaves alone: the seats of a ride with another vehicle, and the ride the driver is online with', async () => {
  const { Ride } = await import('../src/models/ride.model.js');
  const { CommuteSession } = await import('../src/models/commuteSession.model.js');
  const [other, live] = (await profile()).upcomingRides;
  await Ride.updateOne({ _id: other._id }, { $set: { vehicleId: new mongoose.Types.ObjectId(), bookedSeats: 1, availableSeats: 1 } });
  await CommuteSession.collection.insertOne({ driverId: (await Ride.findById(live._id))!.driverId, status: 'online', rideId: new mongoose.Types.ObjectId(live._id) } as never);

  const saved = await save({ ...form, morningDepartureTime: '10:05', eveningReturnTime: '18:05', availableSeats: 2 });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  assert.equal((await Ride.findById(other._id))!.availableSeats, 1, 'a full motorbike ride must not get the seats of the car');
  const kept = (await Ride.findById(live._id))!;
  assert.deepEqual([kept.isDeleted, kept.departureTime.toISOString()], [false, live.departureTime]);
});
