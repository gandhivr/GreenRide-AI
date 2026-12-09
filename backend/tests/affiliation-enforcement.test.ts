/**
 * M5 acceptance (plan §3 M5, sign-off R4/A3): a driver may only commit to a campus gate that belongs
 * to one of their VERIFIED campuses. Verified comes only from a roster record that carries an
 * institute, or from an audited reviewer assignment with a reason - never from an LJ e-mail address or
 * a free-text college name.
 */
import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { io as ioClient } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';
import {
  makeActiveDriver,
  commutePayload,
  rideBody,
  place,
  MAIN_GATE,
  SANAND_GATE,
  NEAR_MAIN_GATE,
  CANTEEN,
  ISCON,
  PAKWAN,
  HOME,
} from './affiliation-fixtures.js';

let server: TestServer;
const M: Record<string, any> = {};
const GOOD_REASON = 'Confirmed against the LJ campus allocation list';

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.Ride = (await import('../src/models/ride.model.js')).Ride;
  M.Booking = (await import('../src/models/booking.model.js')).Booking;
  M.RecurringTemplate = (await import('../src/models/recurringTemplate.model.js')).RecurringTemplate;
  M.StudentMaster = (await import('../src/models/studentMaster.model.js')).StudentMaster;
  M.AuditLog = (await import('../src/models/auditLog.model.js')).AuditLog;
  M.Templates = (await import('../src/services/recurringTemplate.service.js')).RecurringTemplateService;
  for (const m of Object.values(mongoose.models)) {
    await m.createCollection().catch(() => undefined);
    await m.init();
  }
  // A second campus, so "verified for one campus, asking for another" can be shown. Absent on code
  // without the campus config: those assertions then fail on their own.
  const campus: any = await import('../src/config/campus.js').catch(() => null);
  if (campus?.__setCampusConfigForTests) {
    const base = campus.getCampusConfig();
    campus.__setCampusConfigForTests({
      ...base,
      campuses: [
        ...base.campuses,
        {
          id: 'test-east',
          name: 'Test East Campus',
          centre: { lat: 23.05, lng: 72.65 },
          radiusM: 600,
          gates: [{ id: 'test-east-gate', name: 'Test East Gate', address: 'Test East Gate Road', lat: 23.05, lng: 72.65 }],
        },
      ],
    });
  }
});

after(async () => {
  const campus: any = await import('../src/config/campus.js').catch(() => null);
  campus?.__setCampusConfigForTests?.(null);
  await server.close();
  await disconnectDb();
});

const affiliationOf = async (userId: unknown) => (await M.User.findById(userId).lean())?.affiliation;

// ---------------------------------------------------------------------------------------------
// A pending driver cannot commit to a gate
// ---------------------------------------------------------------------------------------------

let pendingDriver: Awaited<ReturnType<typeof makeActiveDriver>>;

test('an unassigned driver cannot save a commute to a campus gate: 409 AFFILIATION_PENDING, queued, nothing written', async () => {
  pendingDriver = await makeActiveDriver(server);
  const r = await server.api('/commute/profile', {
    method: 'POST',
    token: pendingDriver.token,
    body: commutePayload(String(pendingDriver.vehicle._id)),
  });
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.equal(r.json.details.affiliationStatus, 'pending');
  assert.equal(r.json.details.reason, 'NOT_VERIFIED');
  assert.equal(r.json.details.requested.gateId, 'lj-main-gate');
  assert.equal(r.json.details.requested.campusId, 'lj-main');
  assert.equal(r.json.details.requested.via, 'template');
  assert.equal(r.json.details.queued, true);

  const aff = await affiliationOf(pendingDriver.user._id);
  assert.equal(aff?.status, 'pending', 'recoverable pending state recorded');
  assert.equal(aff?.requested?.gateId, 'lj-main-gate');
  assert.equal(await M.RecurringTemplate.countDocuments({ driverId: pendingDriver.user._id }), 0);
  assert.equal(await M.Ride.countDocuments({ driverId: pendingDriver.user._id }), 0);
});

test('the same pending driver cannot publish a one-off ride from the gate either', async () => {
  const r = await server.api('/rides', {
    method: 'POST',
    token: pendingDriver.token,
    body: rideBody(String(pendingDriver.vehicle._id), place('LJ Campus Main Gate', MAIN_GATE, { gateId: 'lj-main-gate' }), place('Iscon Cross Roads', ISCON)),
  });
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.equal(r.json.details.requested.via, 'ride');
  assert.equal(await M.Ride.countDocuments({ driverId: pendingDriver.user._id }), 0);
});

test('leaving out the gateId does not bypass the check: a point 30 m from the gate is the gate', async () => {
  const r = await server.api('/rides', {
    method: 'POST',
    token: pendingDriver.token,
    body: rideBody(String(pendingDriver.vehicle._id), place('Iscon Cross Roads', ISCON), place('Near the main gate', NEAR_MAIN_GATE)),
  });
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.equal(await M.Ride.countDocuments({ driverId: pendingDriver.user._id }), 0);
});

test('a point inside the campus that is not a gate is refused with the list of gates (400 GATE_REQUIRED)', async () => {
  const r = await server.api('/rides', {
    method: 'POST',
    token: pendingDriver.token,
    body: rideBody(String(pendingDriver.vehicle._id), place('LJ Canteen', CANTEEN), place('Iscon Cross Roads', ISCON)),
  });
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal(r.json.code, 'GATE_REQUIRED');
  assert.ok(Array.isArray(r.json.details?.gates) && r.json.details.gates.some((g: any) => g.id === 'lj-main-gate'));
  assert.equal(await M.Ride.countDocuments({ driverId: pendingDriver.user._id }), 0);
});

// ---------------------------------------------------------------------------------------------
// Forged gate ids
// ---------------------------------------------------------------------------------------------

test('a forged gateId sent to the API is rejected: unknown id → UNKNOWN_GATE, real id with other coordinates → GATE_LOCATION_MISMATCH', async () => {
  const verified = await makeActiveDriver(server, {
    affiliation: { status: 'verified', campusIds: ['lj-main'], source: 'admin', reason: GOOD_REASON, at: new Date() },
  });
  const vehicleId = String(verified.vehicle._id);

  const fake = await server.api('/rides', {
    method: 'POST',
    token: verified.token,
    body: rideBody(vehicleId, place('LJ Fake Gate', MAIN_GATE, { gateId: 'lj-fake-gate' }), place('Iscon Cross Roads', ISCON)),
  });
  assert.equal(fake.status, 400, JSON.stringify(fake.json));
  assert.equal(fake.json.code, 'UNKNOWN_GATE');

  const moved = await server.api('/rides', {
    method: 'POST',
    token: verified.token,
    body: rideBody(vehicleId, place('LJ Campus Main Gate', ISCON, { gateId: 'lj-main-gate' }), place('Pakwan Cross Roads', PAKWAN)),
  });
  assert.equal(moved.status, 400, JSON.stringify(moved.json));
  assert.equal(moved.json.code, 'GATE_LOCATION_MISMATCH');

  const commute = await server.api('/commute/profile', {
    method: 'POST',
    token: verified.token,
    body: commutePayload(vehicleId, { collegeGateId: 'lj-fake-gate' }),
  });
  assert.equal(commute.status, 400, JSON.stringify(commute.json));
  assert.equal(commute.json.code, 'UNKNOWN_GATE');
  assert.equal(await M.Ride.countDocuments({ driverId: verified.user._id }), 0);
  assert.equal(await M.RecurringTemplate.countDocuments({ driverId: verified.user._id }), 0);
});

// ---------------------------------------------------------------------------------------------
// Reviewer assignment unlocks (audited, live update)
// ---------------------------------------------------------------------------------------------

test('Support and Safety operators cannot assign a campus (403)', async () => {
  for (const role of ['support_operator', 'safety_operator']) {
    const { token } = await adminToken(server, role);
    const r = await server.api(`/admin/users/${pendingDriver.user._id}/affiliation`, {
      method: 'PUT',
      token,
      body: { campusIds: ['lj-main'], reason: GOOD_REASON },
    });
    assert.equal(r.status, 403, `${role}: ${JSON.stringify(r.json)}`);
  }
  assert.notEqual((await affiliationOf(pendingDriver.user._id))?.status, 'verified');
});

test('a reviewer assignment with a reason unlocks the driver: audited, pushed live, then both gates of the campus are accepted', async () => {
  const reviewer = await adminToken(server, 'verification_reviewer');
  const url = `/admin/users/${pendingDriver.user._id}/affiliation`;

  const short = await server.api(url, { method: 'PUT', token: reviewer.token, body: { campusIds: ['lj-main'], reason: 'ok' } });
  assert.equal(short.status, 400, `a reason is required: ${JSON.stringify(short.json)}`);
  const unknown = await server.api(url, { method: 'PUT', token: reviewer.token, body: { campusIds: ['nowhere'], reason: GOOD_REASON } });
  assert.equal(unknown.status, 400, JSON.stringify(unknown.json));
  assert.equal(unknown.json.code, 'UNKNOWN_CAMPUS');

  const socket = ioClient(server.baseUrl, { auth: { token: pendingDriver.token }, transports: ['websocket'] });
  try {
    await new Promise<void>((resolve, reject) => {
      socket.on('connect', () => resolve());
      socket.on('connect_error', reject);
    });
    const pushed = new Promise<any>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('no affiliation_updated event')), 5000);
      socket.once('affiliation_updated', (p) => {
        clearTimeout(t);
        resolve(p);
      });
    });

    const ok = await server.api(url, {
      method: 'PUT',
      token: reviewer.token,
      body: { campusIds: ['lj-main'], instituteCode: 'DEMO-INST', reason: GOOD_REASON },
    });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const event = await pushed;
    assert.equal(event.status, 'verified');
    assert.deepEqual(event.campusIds, ['lj-main']);
  } finally {
    socket.close();
  }

  const aff = await affiliationOf(pendingDriver.user._id);
  assert.equal(aff.status, 'verified');
  assert.equal(aff.source, 'admin');
  assert.equal(aff.reason, GOOD_REASON);
  assert.equal(String(aff.reviewedBy), String(reviewer.user._id));
  assert.equal(aff.requested?.at, undefined, 'the request is cleared once decided');

  const audit = await M.AuditLog.findOne({ action: 'AFFILIATION_ASSIGNED', targetId: String(pendingDriver.user._id) }).lean();
  assert.ok(audit, 'assignment is audited');
  assert.equal(audit.reason, GOOD_REASON);
  assert.equal(String(audit.adminId), String(reviewer.user._id));

  const save = await server.api('/commute/profile', {
    method: 'POST',
    token: pendingDriver.token,
    body: commutePayload(String(pendingDriver.vehicle._id)),
  });
  assert.equal(save.status, 200, JSON.stringify(save.json));
  assert.ok(save.json.data.upcomingRides.length > 0, 'the routine now generates rides');
  assert.equal(save.json.data.template.destination.gateId, 'lj-main-gate');

  const sanand = await server.api('/rides', {
    method: 'POST',
    token: pendingDriver.token,
    body: rideBody(String(pendingDriver.vehicle._id), place('LJ Campus Sanand Circle Gate', SANAND_GATE, { gateId: 'lj-sanand-gate' }), place('Iscon Cross Roads', ISCON)),
  });
  assert.equal(sanand.status, 201, `another gate of the same campus is valid: ${JSON.stringify(sanand.json)}`);
});

test('verified for one campus, asking for another campus gate: 409 CAMPUS_NOT_PERMITTED, still verified, request queued', async () => {
  const r = await server.api('/rides', {
    method: 'POST',
    token: pendingDriver.token,
    body: rideBody(String(pendingDriver.vehicle._id), place('Test East Gate', { lat: 23.05, lng: 72.65 }, { gateId: 'test-east-gate' }), place('Iscon Cross Roads', ISCON)),
  });
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.equal(r.json.details.reason, 'CAMPUS_NOT_PERMITTED');
  assert.deepEqual(r.json.details.permittedCampusIds, ['lj-main']);
  const aff = await affiliationOf(pendingDriver.user._id);
  assert.equal(aff.status, 'verified', 'an extra request never downgrades a verified driver');
  assert.equal(aff.requested?.campusId, 'test-east');
});

test('revoking the assignment flags the saved routine: no new rides, old rides untouched, resume refused', async () => {
  const reviewer = await adminToken(server, 'verification_reviewer');
  const template = await M.RecurringTemplate.findOne({ driverId: pendingDriver.user._id });
  assert.ok(template, 'routine saved in the previous test');
  const ridesBefore = await M.Ride.find({ driverId: pendingDriver.user._id }).sort({ _id: 1 }).lean();
  assert.ok(ridesBefore.length > 0);

  const del = await server.api(`/admin/users/${pendingDriver.user._id}/affiliation`, {
    method: 'DELETE',
    token: reviewer.token,
    body: { reason: 'Driver moved to another institute; access withdrawn' },
  });
  assert.equal(del.status, 200, JSON.stringify(del.json));
  assert.equal((await affiliationOf(pendingDriver.user._id)).status, 'unassigned');
  assert.ok(await M.AuditLog.exists({ action: 'AFFILIATION_REVOKED', targetId: String(pendingDriver.user._id) }));

  const flagged = await M.RecurringTemplate.findById(template._id).lean();
  assert.equal(flagged.needsAffiliationReview, true);
  assert.equal(flagged.affiliationReviewReason, 'not_permitted');

  // Generator: nothing new, the existing rides are exactly as they were (not deleted, not cancelled).
  const generated = await M.Templates.generateOccurrencesForTemplate(await M.RecurringTemplate.findById(template._id));
  assert.equal(generated.length, 0);
  await M.Templates.runRollingGeneratorJob();
  const ridesAfter = await M.Ride.find({ driverId: pendingDriver.user._id }).sort({ _id: 1 }).lean();
  assert.deepEqual(ridesAfter, ridesBefore);

  const resume = await server.api(`/commute/recurring-templates/${template._id}/resume`, { method: 'PATCH', token: pendingDriver.token });
  assert.equal(resume.status, 409, JSON.stringify(resume.json));
  assert.equal(resume.json.code, 'AFFILIATION_PENDING');
});

// ---------------------------------------------------------------------------------------------
// Where "verified" may come from
// ---------------------------------------------------------------------------------------------

test('an LJ e-mail address, university name and driver "college" never verify affiliation', async () => {
  const lj = await makeActiveDriver(server, {
    email: `lj.only.${Date.now().toString(36)}@ljuniversity.edu.in`,
    extra: { universityName: 'LJ University' },
    profile: { college: 'LJ University' },
  });
  const r = await server.api('/commute/profile', {
    method: 'POST',
    token: lj.token,
    body: commutePayload(String(lj.vehicle._id)),
  });
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.notEqual((await affiliationOf(lj.user._id))?.status, 'verified');
});

test('a user cannot set their own affiliation through account settings (403)', async () => {
  const self = await makeActiveDriver(server);
  const r = await server.api('/auth/settings', {
    method: 'PATCH',
    token: self.token,
    body: { affiliation: { status: 'verified', campusIds: ['lj-main'] } },
  });
  assert.equal(r.status, 403, JSON.stringify(r.json));
  assert.notEqual((await affiliationOf(self.user._id))?.status, 'verified');
});

test('a roster record with an institute verifies a roster-linked account; one without an institute does not', async () => {
  const uniq = Date.now().toString(36).toUpperCase();
  const linkedEnrollment = `DEMO${uniq}1`;
  const noInstituteEnrollment = `DEMO${uniq}2`;
  const linkedRecord = await M.StudentMaster.create({ enrollmentNumber: linkedEnrollment, studentName: 'Roster Linked Driver', universityName: 'LJ University' });
  const noInstRecord = await M.StudentMaster.create({ enrollmentNumber: noInstituteEnrollment, studentName: 'Roster Other Driver', universityName: 'LJ University' });
  const linked = await makeActiveDriver(server, {
    extra: { studentVerification: { status: 'roster_verified', rosterRecordId: linkedRecord._id, at: new Date() } },
  });
  const noInst = await makeActiveDriver(server, {
    extra: { studentVerification: { status: 'roster_verified', rosterRecordId: noInstRecord._id, at: new Date() } },
  });

  // Before the roster carries an institute: not verified.
  const before = await server.api('/commute/profile', { method: 'POST', token: linked.token, body: commutePayload(String(linked.vehicle._id)) });
  assert.equal(before.status, 409, JSON.stringify(before.json));

  // System Admin imports the roster CSV ("Enrollment No." header, one unknown institute).
  const { token: sysToken } = await adminToken(server, 'system_admin');
  const csv = [
    'Sr,Enrollment No.,Student Name,Institute',
    `1,${linkedEnrollment},Roster Linked Driver,DEMO-INST`,
    `2,${noInstituteEnrollment},Roster Other Driver,DEMO-UNKNOWN`,
  ].join('\n');
  const form = new FormData();
  form.append('file', new Blob([csv], { type: 'text/csv' }), 'm5-roster.csv');
  const res = await fetch(`${server.baseUrl}/api/student-master/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sysToken}` },
    body: form,
  });
  const json: any = await res.json();
  assert.equal(res.status, 200, JSON.stringify(json));
  assert.equal(json.data.summary.withInstitute, 1);
  assert.deepEqual(json.data.summary.unknownInstitutes, { 'DEMO-UNKNOWN': 1 });
  assert.equal(json.data.summary.affiliationsUpdated, 1);
  assert.equal((await M.StudentMaster.findById(linkedRecord._id).lean()).instituteCode, 'DEMO-INST');

  const aff = await affiliationOf(linked.user._id);
  assert.equal(aff.status, 'verified');
  assert.equal(aff.source, 'roster');
  assert.equal(aff.instituteCode, 'DEMO-INST');
  assert.deepEqual(aff.campusIds, ['lj-main']);
  assert.notEqual((await affiliationOf(noInst.user._id))?.status, 'verified', 'an unknown institute verifies nothing');

  const after = await server.api('/commute/profile', { method: 'POST', token: linked.token, body: commutePayload(String(linked.vehicle._id)) });
  assert.equal(after.status, 200, JSON.stringify(after.json));
});

test('a missing home location is refused instead of silently defaulting (400 HOME_LOCATION_REQUIRED)', async () => {
  const d = await makeActiveDriver(server, {
    affiliation: { status: 'verified', campusIds: ['lj-main'], source: 'admin', reason: GOOD_REASON, at: new Date() },
  });
  const r = await server.api('/commute/profile', {
    method: 'POST',
    token: d.token,
    body: commutePayload(String(d.vehicle._id), { homeLat: undefined, homeLng: undefined }),
  });
  assert.equal(r.status, 400, JSON.stringify(r.json));
  assert.equal(r.json.code, 'HOME_LOCATION_REQUIRED');
  assert.equal(await M.RecurringTemplate.countDocuments({ driverId: d.user._id }), 0);
});

// ---------------------------------------------------------------------------------------------
// Controls (pass before and after M5)
// ---------------------------------------------------------------------------------------------

test('control: an unassigned driver can still offer a ride between two non-campus meeting points', async () => {
  const d = await makeActiveDriver(server);
  const r = await server.api('/rides', {
    method: 'POST',
    token: d.token,
    body: rideBody(String(d.vehicle._id), place('Iscon Cross Roads', ISCON), place('Pakwan Cross Roads', PAKWAN)),
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
});

test('control: a verified driver can publish from the gate to home', async () => {
  const d = await makeActiveDriver(server, {
    affiliation: { status: 'verified', campusIds: ['lj-main'], source: 'admin', reason: GOOD_REASON, at: new Date() },
  });
  const r = await server.api('/rides', {
    method: 'POST',
    token: d.token,
    body: rideBody(String(d.vehicle._id), place('LJ Campus Main Gate', MAIN_GATE, { gateId: 'lj-main-gate' }), place('Bapunagar', HOME)),
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
});

// ---------------------------------------------------------------------------------------------
// M6: live commute re-checks the gate at go-online and inside the offer-accept transaction
// ---------------------------------------------------------------------------------------------

test('M6: go-online re-checks the gate with assertEndpointsPermitted(..., "go_online")', async () => {
  process.env.LIVE_COMMUTE_ENABLED = 'true';
  const { makeLiveDriver, goOnline } = await import('./live-fixtures.js');
  const d = await makeLiveDriver(server); // verified when the commute was saved
  // A reviewer later clears the campus: the saved routine stays, but going online is refused.
  await M.User.updateOne({ _id: d.user._id }, { $set: { 'affiliation.status': 'pending', 'affiliation.campusIds': [] } });
  const r = await goOnline(server, d.token);
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.equal(r.json.details.requested.via, 'go_online');
  assert.equal(r.json.details.requested.gateId, 'lj-main-gate');
  assert.equal(r.json.details.queued, true);
  assert.equal((await affiliationOf(d.user._id))?.requested?.via, 'go_online', 'queued for the reviewer');
  assert.equal(await M.Ride.countDocuments({ driverId: d.user._id, rideType: 'instant' }), 0, 'no live ride created');
  const state = await server.api('/commute/live', { token: d.token });
  assert.equal(state.json.data.session, null, 'not online');
});

test('M6: live offer accept re-checks checkGates inside the accept transaction', async () => {
  process.env.LIVE_COMMUTE_ENABLED = 'true';
  const { makeLiveDriver, makePassenger, onlineAt, rideNow, offersFor, accept, H } = await import('./live-fixtures.js');
  const d = await makeLiveDriver(server);
  await onlineAt(server, d.token, H);
  const rider = await makePassenger(server);
  const made = await rideNow(server, rider.token);
  assert.equal(made.status, 201, JSON.stringify(made.json));
  const req = made.json.data.request;
  const [offer] = await offersFor(server, d.token);
  assert.ok(offer, 'the verified driver was offered the ride');

  // Between the offer and the tap, the driver's campus is cleared.
  await M.User.updateOne({ _id: d.user._id }, { $set: { 'affiliation.status': 'pending', 'affiliation.campusIds': [] } });
  const r = await accept(server, d.token, req.id, offer.offerId);
  assert.equal(r.status, 409, JSON.stringify(r.json));
  assert.equal(r.json.code, 'AFFILIATION_PENDING');
  assert.equal(r.json.details.requested.via, 'offer_accept');
  assert.equal(await M.Booking.countDocuments({ rideRequestId: req.id }), 0, 'no booking: the transaction rolled back');
  const live = await M.Ride.findOne({ driverId: d.user._id, rideType: 'instant' }).lean();
  assert.equal(live.bookedSeats, 0, 'no seat reserved');
  // The reviewer-queue entry is written after the abort, so it survives the rollback.
  assert.equal((await affiliationOf(d.user._id))?.requested?.via, 'offer_accept');
  const current = await server.api('/ride-requests/live/current', { token: rider.token });
  assert.notEqual(current.json.data.request.status, 'accepted');
});
