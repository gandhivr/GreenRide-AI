import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { OcrService } from '../src/services/ocr.service.js';

/**
 * Reading a photo tries up to six angles, and each one is slow on a small server. An upright licence or
 * RC must be read once, not six times; a sideways one must still be found.
 */
const Ocr = OcrService as any;
const LICENCE = 'DRIVING LICENCE\nDL No: GJ0120200001234\nName: Synthetic Driver\nIssued: 01-02-2020\nValid till: 31-01-2035';
const RC = 'REGISTRATION CERTIFICATE\nRegn No: GJ01AB1234\nOwner Name: Synthetic Driver';
const photo = () => sharp({ create: { width: 64, height: 40, channels: 3, background: '#ffffff' } }).png().toBuffer();

/** Stands in for Tesseract: returns the given text for each angle in turn. */
function fakeWorker(texts: string[]) {
  const worker = { calls: 0, recognize: async () => ({ data: { text: texts[worker.calls++] ?? '' } }) };
  return worker;
}

test('an upright licence and RC are read once', async () => {
  for (const [text, isRead] of [[LICENCE, Ocr.licenceIsRead], [RC, Ocr.rcIsRead]] as const) {
    const worker = fakeWorker([text]);
    const best = await Ocr.scanMultiOrientation(worker, await photo(), isRead);
    assert.equal(worker.calls, 1);
    assert.equal(best.text, text);
  }
});

test('a sideways licence is still found, and the readable angle wins', async () => {
  const worker = fakeWorker(['~~ 1234567890 |||', '', LICENCE]);
  const best = await Ocr.scanMultiOrientation(worker, await photo(), Ocr.licenceIsRead);
  assert.equal(worker.calls, 3);
  assert.equal(best.text, LICENCE);
});

test('a licence without a readable expiry date is not treated as fully read', async () => {
  const partial = LICENCE.replace(/Issued[\s\S]*/, '');
  const worker = fakeWorker([partial]);
  const best = await Ocr.scanMultiOrientation(worker, await photo(), Ocr.licenceIsRead);
  assert.equal(worker.calls, 6, 'the other angles are tried for the missing date');
  assert.equal(best.text, partial, 'the best angle is still used');
});
