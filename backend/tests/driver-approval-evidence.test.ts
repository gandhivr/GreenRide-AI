import './helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, type TestServer } from './helpers.js';

/**
 * R1 (failing-first): a driver is approved without a reviewer only when the numbers, names and expiry
 * date were read from the uploaded photos. Before this, a blank picture plus typed details gave
 * VERIFIED 100/100, even with no licence photo at all.
 * ACC-1: and only when the licence is clearly the account holder's own, not a relative's.
 */
let server: TestServer;
let adminToken: string;
let photo: Buffer;
const M: Record<string, any> = {};
const PASSWORD = 'Evidence-Pass-1';
const NAME = 'Synthetic Evidence Driver';
const EXPIRY = '2035-01-31';
let serial = 0;

/** The names on the account, in the LJ record, confirmed for the licence and on the RC. */
interface Names { account: string; lj: string; licence: string; owner: string }

/** What the stubbed OCR "reads" from the next photos; {} = nothing readable. */
let read: { id?: any; licence?: any; rc?: any } = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  ({ token: adminToken } = await server.login(TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password));
  M.User = (await import('../src/models/user.model.js')).User;
  M.Vehicle = (await import('../src/models/vehicle.model.js')).Vehicle;
  M.DriverProfile = (await import('../src/models/driverProfile.model.js')).DriverProfile;
  M.StudentMaster = (await import('../src/models/studentMaster.model.js')).StudentMaster;
  const { OcrService } = await import('../src/services/ocr.service.js');
  const none = { rawTextFront: '', rawTextBack: '' };
  (OcrService as any).extractIdCardData = async () => ({ studentName: '', enrollmentNumber: '', universityName: 'LJ University', mobileNumber: '', ...none, ...read.id });
  (OcrService as any).extractLicenseData = async () => ({ licenseName: '', licenseNumber: '', vehicleClass: 'LMV', ...none, ...read.licence });
  (OcrService as any).extractRCData = async () => ({ ownerName: '', registrationNumber: '', vehicleModel: '', vehicleType: 'four_wheeler', fuelType: 'petrol', ...none, ...read.rc });
  photo = await sharp({ create: { width: 320, height: 200, channels: 3, background: '#dddddd' } }).jpeg().toBuffer();
});

after(async () => {
  await server.close();
  await disconnectDb();
});

beforeEach(() => {
  read = {};
});

async function applicant(given: Partial<Names> = {}) {
  serial += 1;
  const n = String(serial).padStart(4, '0');
  const email = `evidence.driver${n}@greenride.test`;
  const names: Names = { account: NAME, lj: NAME, licence: NAME, owner: NAME, ...given };
  const d = {
    email,
    enrollment: `2499999999${n}`,
    licence: `GJ012020000${n}`,
    plate: `GJ01EV${n}`,
  };
  await M.User.deleteOne({ email });
  const user = await M.User.create({ fullName: names.account, email, password: PASSWORD, role: 'Driver', isVerified: true, accountStatus: 'active' });
  await M.StudentMaster.create({ enrollmentNumber: d.enrollment, studentName: names.lj, universityName: 'LJ University' });
  const { token } = await server.login(email, PASSWORD);
  const post = (path: string, body?: unknown) => server.api(`/driver/verification/${path}`, { method: 'POST', token, body: body ?? {} });
  const upload = async (path: string) => {
    const form = new FormData();
    form.append('front', new Blob([photo], { type: 'image/jpeg' }), 'photo.jpg');
    const res = await fetch(`${server.baseUrl}/api/driver/verification/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  return {
    ...d,
    names,
    user,
    token,
    post,
    upload,
    typeId: (studentId = d.enrollment) => post('student-id/confirm', { studentId, studentName: names.account, college: 'LJ University', course: 'MSc(IT)' }),
    typeLicence: (drivingLicenseNumber = d.licence) => post('license/confirm', { licenseName: names.licence, drivingLicenseNumber, validUntil: EXPIRY, vehicleClass: 'LMV' }),
    typeRc: () => post('rc/confirm', { ownerName: names.owner, registrationNumber: d.plate, company: 'Synthetic', model: 'Test', vehicleType: 'four_wheeler', fuelType: 'petrol', seatCapacity: '4' }),
  };
}

/** The photos show exactly what the driver confirms. */
const readable = (a: { enrollment: string; licence: string; plate: string; names: Names }) => ({
  id: { enrollmentNumber: a.enrollment, studentName: a.names.lj },
  licence: { licenseNumber: a.licence, licenseName: a.names.licence, validUntil: new Date(EXPIRY) },
  rc: { registrationNumber: a.plate, ownerName: a.names.owner },
});

async function complete(a: Awaited<ReturnType<typeof applicant>>, typed: { studentId?: string; licence?: string } = {}) {
  const steps = [
    ['student-id', () => a.typeId(typed.studentId)],
    ['license', () => a.typeLicence(typed.licence)],
    ['rc', a.typeRc],
  ] as const;
  for (const [photoStep, confirm] of steps) {
    const up = await a.upload(photoStep);
    assert.equal(up.status, 200, `${photoStep} photo: ${JSON.stringify(up.json)}`);
    const saved = await confirm();
    assert.equal(saved.status, 200, `${photoStep} details: ${JSON.stringify(saved.json)}`);
  }
  const r = await a.post('submit');
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.json.data;
}

test('details that were only typed (nothing readable on the photos) go to a reviewer, never to VERIFIED', async () => {
  const result = await complete(await applicant());
  assert.equal(result.verificationStatus, 'MANUAL_REVIEW', JSON.stringify(result.mismatchReasons));
  const note = result.mismatchReasons.join(' ');
  for (const what of [/student ID number/i, /licence number/i, /expiry date/i, /vehicle number/i]) assert.match(note, what);
});

test('details read from the photos are approved automatically', async () => {
  const a = await applicant();
  read = readable(a);
  const result = await complete(a);
  assert.equal(result.verificationStatus, 'VERIFIED', JSON.stringify(result.mismatchReasons));
});

test('one detail changed after it was read is enough to need a reviewer', async () => {
  const a = await applicant();
  read = readable(a);
  read.licence.validUntil = new Date('2021-01-31'); // the photo shows an expired licence, the driver types 2035
  const result = await complete(a);
  assert.equal(result.verificationStatus, 'MANUAL_REVIEW');
  assert.match(result.mismatchReasons.join(' '), /expiry date/i);
  assert.doesNotMatch(result.mismatchReasons.join(' '), /vehicle number/i, 'only what differs is listed');
});

test('details cannot be saved before their photo, and the answer says which photo is needed', async () => {
  const a = await applicant();
  const id = await a.typeId();
  assert.equal(id.status, 400);
  assert.match(id.json.message, /student ID/i);
  await a.upload('student-id');
  const licence = await a.typeLicence();
  assert.equal(licence.status, 400);
  assert.match(licence.json.message, /licence/i);
  const rc = await a.typeRc();
  assert.equal(rc.status, 400);
  assert.match(rc.json.message, /RC/);
  const submit = await a.post('submit');
  assert.notEqual(submit.json?.data?.verificationStatus, 'VERIFIED');
});

test('after a failed check, a new RC photo can be confirmed again', async () => {
  const a = await applicant();
  await complete(a);
  await M.DriverProfile.updateOne({ userId: a.user._id }, { $set: { verificationStatus: 'DOCUMENT_VERIFICATION_FAILED' } });
  assert.equal((await a.upload('rc')).status, 200);
  const r = await a.typeRc();
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('a verified driver who submits again stays verified; the status says who may resubmit', async () => {
  const a = await applicant();
  await complete(a);
  // a reviewer approved: that covers the driver and the vehicle
  await M.DriverProfile.updateOne({ userId: a.user._id }, { $set: { verificationStatus: 'VERIFIED' } });
  await M.Vehicle.updateOne({ userId: a.user._id }, { $set: { verificationStatus: 'approved', rcVerificationStatus: 'approved' } });
  assert.equal((await a.post('submit')).json.data.verificationStatus, 'VERIFIED');

  const status = () => server.api('/driver/verification/status', { token: a.token });
  assert.equal((await status()).json.data.mayResubmit, true);
  await M.DriverProfile.updateOne({ userId: a.user._id }, { $set: { verificationStatus: 'REJECTED', adminRejectedAt: new Date() } });
  assert.equal((await status()).json.data.mayResubmit, false);
});

test('a verified driver cannot get a new vehicle approved with an RC that nobody could read', async () => {
  const a = await applicant();
  read = readable(a);
  assert.equal((await complete(a)).verificationStatus, 'VERIFIED');
  // The vehicle needs a new check (for example after a reviewer sent it back), then an unreadable RC comes in.
  await M.Vehicle.updateOne({ userId: a.user._id }, { $set: { verificationStatus: 'pending', rcVerificationStatus: 'pending' } });
  read = {};
  assert.equal((await a.upload('rc')).status, 200);
  const r = await a.post('submit');
  assert.equal(r.json.data.verificationStatus, 'MANUAL_REVIEW', JSON.stringify(r.json));
  assert.equal((await M.Vehicle.findOne({ userId: a.user._id })).verificationStatus, 'pending');
});

test('what was read from the photos is never sent out with the profile', async () => {
  const a = await applicant();
  read = readable(a);
  await complete(a);
  const details = await server.api('/driver/verification/details', { token: a.token });
  assert.equal(details.status, 200);
  assert.doesNotMatch(JSON.stringify(details.json.data.driverProfile), /Reading/);
});

const LJ_NAME = 'Patel Amit Rameshbhai'; // surname first, as the roster writes it
const FULL_NAME = 'Amit Rameshbhai Patel';
const BROTHER = 'Rahul Rameshbhai Patel';

test("ACC-1: a relative's licence goes to a reviewer, although most of the name is the same", async () => {
  const cases: Array<[why: string, names: Partial<Names>, onThePhoto?: string]> = [
    ['the licence of the brother', { account: FULL_NAME, licence: BROTHER }],
    ['the licence of anyone with the same surname', { account: 'Amit Patel', licence: 'Rahul Patel' }],
    ['the name of the brother, corrected by hand', { account: FULL_NAME, licence: FULL_NAME, owner: BROTHER }, BROTHER],
    ['an account named with the words both have', { account: 'Rameshbhai Patel', licence: BROTHER }],
    ['an account named with both first names', { account: 'Amit Rahul Rameshbhai Patel', licence: BROTHER }],
    ['an account with one word', { account: 'Patel', lj: 'Patel Amit', licence: 'Rahul Patel' }],
    ['the licence of the father, whose name is part of the full name', { account: FULL_NAME, licence: 'Rameshbhai Patel' }],
    ['the student ID card of the brother', { account: FULL_NAME, lj: 'Patel Rahul Rameshbhai', licence: FULL_NAME }],
  ];
  for (const [why, names, onThePhoto] of cases) {
    const a = await applicant({ lj: LJ_NAME, owner: names.licence, ...names });
    read = readable(a);
    if (onThePhoto) read.licence.licenseName = onThePhoto;
    const result = await complete(a);
    assert.equal(result.verificationStatus, 'MANUAL_REVIEW', why);
    assert.match(result.mismatchReasons.join(' '), /against the (account|LJ record)/, why);
  }
});

test('ACC-1: a short or long form of the own name is still approved without a reviewer', async () => {
  const cases: Array<Partial<Names>> = [
    { account: 'Amit Patel', lj: LJ_NAME, licence: FULL_NAME, owner: 'Rameshbhai Somabhai Patel' }, // the car of the father
    { account: FULL_NAME, lj: 'Patel Amit', licence: 'Amit R Patel', owner: 'Amit R Patel' },
    { account: 'Amit Kumar', lj: 'Kumar Amit', licence: 'Amit Kumar', owner: 'Amit Kumar' },
  ];
  for (const names of cases) {
    const a = await applicant(names);
    read = readable(a);
    const result = await complete(a);
    assert.equal(result.verificationStatus, 'VERIFIED', `${names.account}: ${JSON.stringify(result.mismatchReasons)}`);
  }
});

test('ACC-2: the name in the LJ record is never sent to the driver', async () => {
  const mine = await applicant({ account: 'Amit Patel', lj: LJ_NAME, licence: FULL_NAME, owner: FULL_NAME });
  await complete(mine); // typed only: with a reviewer, the LJ record matched
  const answers = [await server.api('/driver/verification/details', { token: mine.token })];
  await mine.upload('student-id');
  answers.push(await mine.typeId(), await mine.typeLicence());
  for (const r of answers) {
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.ok(r.json.data.driverProfile.studentId, 'the rest of the profile is still there');
    assert.doesNotMatch(JSON.stringify(r.json), /studentMasterMatchedName|Patel Amit Rameshbhai/);
  }
  const forReviewers = await server.api(`/admin/drivers/${mine.user._id}`, { token: adminToken });
  assert.equal(forReviewers.json.data.driverProfile.studentMasterMatchedName, LJ_NAME, 'reviewers keep it');

  // Someone else's enrolment number: the driver learns that it does not match, not whose it is.
  await M.StudentMaster.create({ enrollmentNumber: '24888888880001', studentName: 'Hidden Rostername Person', universityName: 'LJ University' });
  const a = await applicant();
  const submit = await complete(a, { studentId: '24888888880001' });
  assert.ok(submit.mismatchReasons.includes(`The account name "${NAME}" does not match the LJ record for enrolment number "24888888880001".`), JSON.stringify(submit.mismatchReasons));
  const status = await server.api('/driver/verification/status', { token: a.token });
  const details = await server.api('/driver/verification/details', { token: a.token });
  assert.doesNotMatch(JSON.stringify([submit, status.json, details.json]), /Rostername/);
});

test('ACC-5: a licence number with spaces and a Delhi number are licence numbers', async () => {
  for (const [onThePhoto, typed] of [['GJ012020', 'GJ01 2020 '], ['DL042011', 'DL042011']]) {
    const a = await applicant();
    const last7 = a.licence.slice(-7);
    read = readable(a);
    read.licence.licenseNumber = onThePhoto + last7;
    const result = await complete(a, { licence: typed + last7 });
    assert.equal(result.verificationStatus, 'VERIFIED', `${typed}${last7}: ${JSON.stringify(result.mismatchReasons)}`);
  }
});

test('ACC-5: a licence that was not read is never taken for a licence number', async () => {
  const a = await applicant();
  assert.equal((await a.upload('license')).status, 200); // nothing readable, and the first photo of this driver
  const { drivingLicenseNumber: marker } = await M.DriverProfile.findOne({ userId: a.user._id });
  assert.match(marker, /^DL_\d+$/);
  for (const stored of [marker, `DL${Date.now()}`]) { // the second form is in older records
    await M.DriverProfile.updateOne({ userId: a.user._id }, { $set: { drivingLicenseNumber: stored } });
    const { json } = await a.post('submit');
    assert.equal(json.data.verificationChecks.licensePresent, false, stored);
  }
});

test('ACC-7: when details are closed, the answer says what to do; a verified driver is not sent to upload', async () => {
  const a = await applicant();
  await complete(a);
  const steps = [[a.typeId, 'student ID card'], [a.typeLicence, 'driving licence'], [a.typeRc, 'vehicle RC']] as const;
  const refusals = async (set: Record<string, unknown>) => {
    await M.DriverProfile.updateOne({ userId: a.user._id }, { $set: set });
    const messages: string[] = [];
    for (const [confirm] of steps) {
      const r = await confirm();
      assert.equal(r.status, 409, JSON.stringify(r.json));
      messages.push(r.json.message);
    }
    return messages;
  };
  assert.deepEqual(
    await refusals({ verificationStatus: 'DOCUMENT_VERIFICATION_FAILED' }),
    steps.map(([, what]) => `To change these details, first upload the photo of your ${what} again on this page.`),
  );
  // Also for a driver who was approved before photos were required.
  const locked = steps.map(() => 'You are already a verified driver, so these details are locked.');
  assert.deepEqual(await refusals({ verificationStatus: 'VERIFIED', studentIdCardFront: '', licensePhotoFront: '' }), locked);
});

test('ACC-8: a decision made on an old page is refused, one on the current page is accepted', async () => {
  const a = await applicant();
  await complete(a);
  const open = async () => (await server.api(`/admin/drivers/${a.user._id}`, { token: adminToken })).json.data;
  const approve = (page: any) =>
    server.api('/driver/verification/admin/review', {
      method: 'POST',
      token: adminToken,
      body: { driverProfileId: page.driverProfile._id, action: 'approve', seenAt: page.driverProfile.updatedAt },
    });
  for (const change of [() => a.upload('license'), () => a.upload('rc'), () => a.post('submit')]) {
    const old = await open();
    assert.equal((await change()).status, 200);
    const refused = await approve(old);
    assert.equal(refused.status, 409);
    assert.equal(refused.json.message, 'This driver changed something after you opened the page. Check the documents again before you decide.');
    const now = await open();
    assert.notEqual(now.driverProfile.verificationStatus, 'VERIFIED');
    assert.equal(now.vehicles[0].verificationStatus, 'pending');
  }
  assert.equal((await approve(await open())).status, 200);
  const decided = await open();
  assert.equal(decided.driverProfile.verificationStatus, 'VERIFIED');
  assert.equal(decided.vehicles[0].verificationStatus, 'approved');
});
