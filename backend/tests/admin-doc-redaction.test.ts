import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TestServer } from './helpers.js';
import { makeDriver, adminToken } from './admin-fixtures.js';

let server: TestServer;
let d: Awaited<ReturnType<typeof makeDriver>>;
const MARK = 'SECRETDOC';

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  d = await makeDriver({
    name: 'Redaction Driver',
    docs: {
      licensePhotoFront: `/api/documents/serve?file=${MARK}-lic.jpg`,
      studentIdCardFront: `/api/documents/serve?file=${MARK}-sid.jpg`,
      rcDocumentFront: `/api/documents/serve?file=${MARK}-rc.jpg`,
      vehiclePhoto: `/api/documents/serve?file=${MARK}-car.jpg`,
    },
  });
  const { Vehicle } = await import('../src/models/vehicle.model.js');
  await Vehicle.updateOne({ _id: d.vehicle._id }, { $set: { insuranceDocument: `/uploads/${MARK}-ins.pdf`, ocrData: { ownerName: 'OCRBLOB' } } });
  const { User } = await import('../src/models/user.model.js');
  await User.updateOne({ _id: d.user._id }, { $set: { idCardFront: `/uploads/${MARK}-idc.jpg` } });
});

after(async () => {
  await server.close();
  await disconnectDb();
});

const endpoints = (id: string) => [`/admin/users/${id}`, `/admin/drivers/${id}`, '/admin/drivers?limit=100'];

test('safety_operator and support_operator responses contain no document URLs, OCR or documents[]', async () => {
  const id = d.user._id.toString();
  for (const role of ['safety_operator', 'support_operator']) {
    const { token } = await adminToken(server, role);
    for (const ep of endpoints(id)) {
      const r = await server.api(ep, { token });
      if (r.status === 403) continue; // role not allowed on this endpoint
      assert.equal(r.status, 200, `${role} ${ep}`);
      const raw = JSON.stringify(r.json);
      assert.ok(!raw.includes(MARK), `${role} ${ep} leaks document name`);
      assert.ok(!raw.includes('OCRBLOB'), `${role} ${ep} leaks OCR`);
      if (r.json.data.documents !== undefined) assert.deepEqual(r.json.data.documents, [], `${role} ${ep}`);
    }
    const detail = await server.api(`/admin/drivers/${id}`, { token });
    if (detail.status === 200) {
      assert.equal(detail.json.data.vehicles[0].company, 'Tata');
      assert.ok(detail.json.data.vehicles[0].registrationNumber);
      assert.ok(detail.json.data.driverProfile.drivingLicenseNumber);
      assert.equal(detail.json.data.user.fullName, 'Redaction Driver');
    }
  }
});

test('system_admin and verification_reviewer still receive documents', async () => {
  const id = d.user._id.toString();
  for (const role of ['system_admin', 'verification_reviewer']) {
    const { token } = await adminToken(server, role);
    for (const ep of [`/admin/users/${id}`, `/admin/drivers/${id}`]) {
      const r = await server.api(ep, { token });
      assert.equal(r.status, 200, `${role} ${ep}`);
      assert.ok(r.json.data.documents.length >= 5, `${role} ${ep}`);
      assert.ok(JSON.stringify(r.json).includes(MARK));
    }
  }
});
