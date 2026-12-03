import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-ignore -- plain ESM helper shared by the browser harnesses
import { scenarioPassed, runsPassed, publishEvidence } from '../e2e/harness-verdict.mjs';

/**
 * Review #44 (re-review): a browser harness run that stops partway (a Playwright wait times out
 * after some passing checks) must never be marked passed nor copied over committed evidence.
 * Pure checks plus temp folders only: nothing here touches docs/release/evidence.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const ok = (step: string) => ({ step, ok: true, detail: '' });

test('a run that threw after passing checks is not passed', () => {
  const results = [ok('a'), ok('b'), ok('c')];
  assert.equal(scenarioPassed({ completed: false, results }), false, 'every recorded check ok, but the scenario never reached its end');
  assert.equal(scenarioPassed({ completed: true, results }), true);
  assert.equal(scenarioPassed({ completed: true, results: [] }), false, 'no checks recorded');
  assert.equal(scenarioPassed({ completed: true, results: [ok('a'), { step: 'b', ok: false }] }), false);
});

test('m1: passed only when every requested run ran and passed', () => {
  const pass = { result: 'PASS' };
  assert.equal(runsPassed({ completed: true, expectedRuns: 2, results: [pass, pass] }), true);
  assert.equal(runsPassed({ completed: false, expectedRuns: 2, results: [pass, pass] }), false);
  assert.equal(runsPassed({ completed: true, expectedRuns: 3, results: [pass, pass] }), false, 'a run is missing');
  assert.equal(runsPassed({ completed: true, expectedRuns: 0, results: [] }), false, '0 of 0 is not a pass');
  assert.equal(runsPassed({ completed: true, expectedRuns: Number.NaN, results: [] }), false);
  assert.equal(runsPassed({ completed: true, expectedRuns: 2, results: [pass, { result: 'FAIL' }] }), false);
});

test('a failed or partial run never overwrites committed evidence', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-harness-verdict-'));
  try {
    const out = path.join(root, 'run');
    const tracked = path.join(root, 'tracked');
    fs.mkdirSync(out, { recursive: true });
    fs.mkdirSync(tracked, { recursive: true });
    fs.writeFileSync(path.join(tracked, 'summary.json'), '{"passed":true,"committed":true}');
    fs.writeFileSync(path.join(out, 'summary.json'), '{"passed":false}');
    publishEvidence({ passed: false, out, trackedOut: tracked, explicitOut: '' });
    assert.equal(fs.readFileSync(path.join(tracked, 'summary.json'), 'utf8'), '{"passed":true,"committed":true}');
    publishEvidence({ passed: true, out, trackedOut: tracked, explicitOut: out });
    assert.equal(fs.readFileSync(path.join(tracked, 'summary.json'), 'utf8'), '{"passed":true,"committed":true}', '--out runs are never published');
    publishEvidence({ passed: true, out, trackedOut: tracked, explicitOut: '' });
    assert.equal(fs.readFileSync(path.join(tracked, 'summary.json'), 'utf8'), '{"passed":false}', 'a passing run replaces the evidence');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('all four harnesses decide "passed" with the completion-aware helper', () => {
  for (const name of ['m1-scheduled-trip.mjs', 'm2-admin-mfa.mjs', 'm3-documents-rbac.mjs', 'm4-sos-status.mjs']) {
    const src = fs.readFileSync(path.join(here, '..', 'e2e', name), 'utf8');
    assert.match(src, /from '\.\/harness-verdict\.mjs'/, `${name} uses the shared verdict`);
    assert.match(src, /completed = true;/, `${name} marks the end of its scenario`);
    assert.doesNotMatch(src, /passed: results\.length > 0 && results\.every/, `${name} no longer passes a run on recorded checks alone`);
    assert.doesNotMatch(src, /function publishEvidence/, `${name} publishes only through the shared helper`);
  }
});
