/** M5 migration: dry run first; users unassigned / roster-verified; routines flagged, never deleted; rides untouched. */
import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { makeActiveDriver } from './affiliation-fixtures.js';

let server: TestServer;
const M: Record<string, any> = {};
const F: Record<string, any> = {};

const loc = (address: string, lat: number, lng: number) => ({ address, location: { type: 'Point', coordinates: [lng, lat] } });

async function legacyTemplate(driver: any, destination: any) {
  return M.RecurringTemplate.create({
    driverId: driver.user._id,
    driverProfileId: driver.profile._id,
    vehicleId: driver.vehicle._id,
    name: 'Daily College Commute',
    source: loc('Bapunagar, Ahmedabad', 23.0378, 72.6322),
    destination,
    daysOfWeek: [1, 2, 3, 4, 5],
    departureTime: '08:00',
    availableSeats: 2,
    startDate: new Date(),
    endDate: new Date(Date.now() + 30 * 86400000),
  });
}

const snapshot = async () => ({
  users: await M.User.find({}).sort({ _id: 1 }).lean(),
  templates: await M.RecurringTemplate.find({}).sort({ _id: 1 }).lean(),
  rides: await M.Ride.find({}).sort({ _id: 1 }).lean(),
  bookings: await M.Booking.find({}).sort({ _id: 1 }).lean(),
});

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.StudentMaster = (await import('../src/models/studentMaster.model.js')).StudentMaster;
  M.RecurringTemplate = (await import('../src/models/recurringTemplate.model.js')).RecurringTemplate;
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.migration = await import('../src/scripts/migrate-affiliation.js');
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  // Legacy data, as it exists before M5 (no affiliation field anywhere).
  await M.User.updateMany({}, { $unset: { affiliation: 1 } });
  const roster = await M.StudentMaster.create({ enrollmentNumber: `DEMOMIG${Date.now().toString(36)}`.toUpperCase(), studentName: 'Demo Migration Rostered', universityName: 'LJ University', instituteCode: 'DEMO-INST' });
  F.oldDefault = await makeActiveDriver(server);
  F.rostered = await makeActiveDriver(server, { extra: { studentVerification: { status: 'roster_verified', rosterRecordId: roster._id, at: new Date() } } });
  F.unconfirmed = await makeActiveDriver(server);
  await M.User.updateMany({ _id: { $in: [F.oldDefault.user._id, F.rostered.user._id, F.unconfirmed.user._id] } }, { $unset: { affiliation: 1 } });
  F.tOld = await legacyTemplate(F.oldDefault, loc('LJ University Campus, S.G. Highway', 22.9912, 72.4862)); // the old web form default
  F.tRostered = await legacyTemplate(F.rostered, loc('LJ Campus Main Gate', 22.9975, 72.4888));
  F.tUnconfirmed = await legacyTemplate(F.unconfirmed, loc('LJ Campus Main Gate', 22.9975, 72.4888));
  // An open ride from the gate with a booking, created before M5.
  F.ride = await M.Ride.create({
    driverId: F.unconfirmed.user._id,
    driverProfileId: F.unconfirmed.profile._id,
    vehicleId: F.unconfirmed.vehicle._id,
    source: loc('LJ Campus Main Gate', 22.9975, 72.4888),
    destination: loc('Iscon Cross Roads', 23.0273, 72.5075),
    departureTime: new Date(Date.now() + 26 * 3600000),
    availableSeats: 3,
    bookedSeats: 1,
  });
  F.booking = await M.Booking.create({ rideId: F.ride._id, passengerId: F.rostered.user._id, driverId: F.unconfirmed.user._id });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test('a dry run reports what it would do and writes nothing', async () => {
  const before = await snapshot();
  const { counts } = await M.migration.migrateAffiliation(false);
  assert.ok(counts.usersSetUnassigned >= 3, JSON.stringify(counts));
  assert.equal(counts.usersVerifiedFromRoster, 1);
  assert.equal(counts.templatesFlaggedGateUnresolved, 1);
  assert.equal(counts.templatesFlaggedNotPermitted, 1);
  assert.equal(counts.templatesOk, 1);
  assert.deepEqual(await snapshot(), before);
});

test('apply: unassigned by default, roster + institute verified, routines flagged not deleted, rides and bookings untouched', async () => {
  const ridesBefore = await M.Ride.find({}).sort({ _id: 1 }).lean();
  const bookingsBefore = await M.Booking.find({}).sort({ _id: 1 }).lean();
  const { counts } = await M.migration.migrateAffiliation(true);
  assert.equal(counts.usersVerifiedFromRoster, 1, JSON.stringify(counts));

  const aff = async (d: any) => (await M.User.findById(d.user._id).lean()).affiliation;
  assert.equal((await aff(F.oldDefault)).status, 'unassigned');
  const rostered = await aff(F.rostered);
  assert.equal(rostered.status, 'verified');
  assert.equal(rostered.source, 'roster');
  assert.deepEqual(rostered.campusIds, ['lj-main']);
  const unconfirmed = await aff(F.unconfirmed);
  assert.equal(unconfirmed.status, 'pending', 'their blocked routine puts them in the reviewer queue');
  assert.equal(unconfirmed.requested.gateId, 'lj-main-gate');

  const t = async (x: any) => M.RecurringTemplate.findById(x._id).lean();
  assert.equal((await t(F.tOld)).affiliationReviewReason, 'gate_unresolved');
  assert.equal((await t(F.tOld)).needsAffiliationReview, true);
  assert.equal((await t(F.tUnconfirmed)).affiliationReviewReason, 'not_permitted');
  assert.equal((await t(F.tRostered)).needsAffiliationReview, false);
  assert.equal(await M.RecurringTemplate.countDocuments({}), 3, 'nothing deleted');

  assert.deepEqual(await M.Ride.find({}).sort({ _id: 1 }).lean(), ridesBefore);
  assert.deepEqual(await M.Booking.find({}).sort({ _id: 1 }).lean(), bookingsBefore);
});

test('--apply refuses a non-local database unless CONFIRM_DB names it; a dry run is allowed', () => {
  const remote = { MONGO_URI: 'mongodb+srv://cluster0.example.net/greenride_prod' };
  assert.throws(() => M.migration.assertMigrationTarget(remote, true), /Refusing to write/);
  assert.throws(() => M.migration.assertMigrationTarget({ ...remote, CONFIRM_DB: 'other' }, true), /Refusing to write/);
  assert.equal(M.migration.assertMigrationTarget({ ...remote, CONFIRM_DB: 'greenride_prod' }, true), 'greenride_prod');
  assert.equal(M.migration.assertMigrationTarget(remote, false), 'greenride_prod');
  assert.equal(M.migration.assertMigrationTarget({ MONGO_URI: 'mongodb://127.0.0.1:27017/greenride_db' }, true), 'greenride_db');
});
