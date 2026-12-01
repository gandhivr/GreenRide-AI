import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, disconnectDb } from './helpers.js';
import { makeDriver, makeRide } from './admin-fixtures.js';

/**
 * N47 (failing-first): searching "today" late in the evening must still find the next ride when it
 * leaves just after midnight. The search window used to stop at 23:59 IST of the chosen date, so a
 * ride published at 23:52 for 00:22 was invisible to riders (found by the M1 rerun on 1 Dec).
 * The clock is fixed in this process so the test does not depend on when it runs.
 */
const M: Record<string, any> = {};
const realNow = Date.now;
const ist = (iso: string) => Date.parse(`${iso}+05:30`);

before(async () => {
  await setupTestDb();
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.User = (await import('../src/models/user.model.js')).User;
  M.Vehicle = (await import('../src/models/vehicle.model.js')).Vehicle;
  M.RideService = (await import('../src/services/ride.service.js')).RideService;
});
after(async () => {
  Date.now = realNow;
  await disconnectDb();
});

async function publicRideAt(departureMs: number) {
  const d = await makeDriver({ status: 'VERIFIED' });
  await M.User.updateOne({ _id: d.user._id }, { $set: { role: 'Driver' } });
  await M.Vehicle.updateOne({ _id: d.vehicle._id }, { $set: { verificationStatus: 'approved', rcVerificationStatus: 'approved' } });
  const ride = await makeRide(d);
  await M.Ride.updateOne({ _id: ride._id }, { $set: { departureTime: new Date(departureMs), rideStatus: 'upcoming', rideVisibility: 'public' } });
  return String(ride._id);
}
const search = (departureDate: string) =>
  M.RideService.searchRides({
    sourceLng: '72.5',
    sourceLat: '23.0',
    destinationLng: '72.6',
    destinationLat: '23.1',
    departureDate,
    availableSeats: '1',
  } as any);
const ids = (r: any) => r.rides.map((x: any) => String(x._id));

test('a "today" search at 23:50 finds a ride leaving at 00:20, but not one hours later', async () => {
  const soon = await publicRideAt(ist('2027-01-16T00:20:00'));
  const later = await publicRideAt(ist('2027-01-16T03:30:00'));
  Date.now = () => ist('2027-01-15T23:50:00');
  try {
    const today = await search('2027-01-15');
    assert.ok(ids(today).includes(soon), 'the next ride, just after midnight, is shown');
    assert.ok(!ids(today).includes(later), 'rides more than 3 hours ahead belong to tomorrow\'s search');
    const tomorrow = await search('2027-01-16');
    assert.ok(ids(tomorrow).includes(soon) && ids(tomorrow).includes(later), 'tomorrow\'s search still lists both');
  } finally {
    Date.now = realNow;
  }
});

test('a daytime search is unchanged: only the chosen date', async () => {
  const evening = await publicRideAt(ist('2027-02-10T18:00:00'));
  const nextMorning = await publicRideAt(ist('2027-02-11T08:00:00'));
  Date.now = () => ist('2027-02-10T09:00:00');
  try {
    const r = await search('2027-02-10');
    assert.ok(ids(r).includes(evening));
    assert.ok(!ids(r).includes(nextMorning));
  } finally {
    Date.now = realNow;
  }
});
