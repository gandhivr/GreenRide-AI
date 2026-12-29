import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { makeDriver } from './admin-fixtures.js';

/** A photo that is refused before it is read says why (400 and a plain sentence), never "Internal Server Error". */
let srv: TestServer;
let token: string;
let ocrRuns = 0;

const WRONG_TYPE = 'Please choose a JPG, PNG or WEBP photo.';
const TOO_LARGE = 'This photo is larger than 10 MB. Please choose a smaller one.';
const OTHER = 'The photo could not be uploaded. Please choose it again.';
const BAD_NAME = 'This file name cannot be used. Please rename the photo and choose it again.';

const ROUTES = [
  { path: '/driver/verification/license', field: 'licenseFront' },
  { path: '/verification/upload-id', field: 'front' },
];

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  const { OcrService } = await import('../src/services/ocr.service.js');
  for (const reader of ['extractLicenseData', 'extractIdCardData', 'extractRCData']) {
    (OcrService as any)[reader] = async () => {
      ocrRuns++;
      return { rawText: '', rawTextFront: '' };
    };
  }
  const d = await makeDriver({ status: 'PENDING_DOCUMENTS', email: `refused.${Date.now().toString(36)}@greenride.test` });
  ({ token } = await srv.login(d.user.email, 'FixturePassword123!'));
});
after(async () => {
  await srv.close();
  await disconnectDb();
});

async function post(route: string, field: string, body: Buffer, type: string, name: string) {
  const form = new FormData();
  form.append(field, new Blob([body], { type }), name);
  const res = await fetch(`${srv.baseUrl}/api${route}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const tempFiles = () => {
  const dir = path.join(process.env.UPLOAD_ROOT!, 'private_uploads', 'tmp');
  return fs.existsSync(dir) ? fs.readdirSync(dir).length : 0;
};
const jpeg = (bytes: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes, 7)]);

for (const r of ROUTES) {
  const refused = async (answer: { status: number; json: any }, message: string) => {
    assert.equal(answer.status, 400, JSON.stringify(answer.json));
    assert.equal(answer.json?.message, message);
    assert.equal(answer.json?.success, false);
    assert.equal(ocrRuns, 0, 'the refused file is not read');
    assert.equal(tempFiles(), 0, 'nothing of it is kept');
  };

  test(`${r.path}: a file that is not a photo is refused with the types to choose`, async () => {
    await refused(await post(r.path, r.field, Buffer.from('synthetic'), 'text/plain', 'notes.txt'), WRONG_TYPE);
    await refused(await post(r.path, r.field, jpeg(100), 'image/heic', 'photo.heic'), WRONG_TYPE);
  });

  test(`${r.path}: a photo over 10 MB is refused with the limit`, async () => {
    await refused(await post(r.path, r.field, jpeg(10 * 1024 * 1024 + 1), 'image/jpeg', 'large.jpg'), TOO_LARGE);
  });

  test(`${r.path}: any other refused upload asks to choose again`, async () => {
    await refused(await post(r.path, 'somethingElse', jpeg(100), 'image/jpeg', 'photo.jpg'), OTHER);
  });

  test(`${r.path}: a file name that is not allowed asks for another name`, async () => {
    await refused(await post(r.path, r.field, jpeg(100), 'image/jpeg', 'photo..jpg'), BAD_NAME);
    await refused(await post(r.path, r.field, jpeg(100), 'image/jpeg', 'photo.php.jpg'), BAD_NAME);
  });
}
