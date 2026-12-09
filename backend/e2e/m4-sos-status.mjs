/**
 * M4 SOS through the REAL web UI with two isolated sessions: a student and a Safety Operator.
 *   1. The Safety Operator has the SOS page open (their app holds a live connection).
 *   2. Rider One raises an SOS on /student/sos (SIMULATED GPS fixed point, labelled on screen).
 *   3. The student's status shows only evidenced stages: received, staff alerted (count), how many had
 *      the app open, email "simulated" (demo sink: nothing sent), waiting for acknowledgement.
 *   4. The Safety Operator sees the alert with its delivery evidence and acknowledges it → the
 *      student's page updates live; then resolves it → updates live; a reload still shows it.
 *
 * Prereqs: SOS is switched off by college decision (9 Dec 2026, docs/release/HANDOVER.md §6b), so this
 * only runs with SOS switched back on: the API with SOS_ENABLED=true, the web app with
 * VITE_SOS_ENABLED=true, and the Safety Operator account seeded:
 *   SOS_ENABLED=true npm --prefix backend run demo:stack -- --all-admin-roles   + web on :8085.
 * Run (from backend/): node e2e/m4-sos-status.mjs [--headed] [--out <dir>]
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { scenarioPassed, publishEvidence, waitForHydration } from './harness-verdict.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const WEB = process.env.DEMO_WEB || 'http://localhost:8085';
const API = process.env.DEMO_API || 'http://localhost:5055/api';
const PASSWORD = process.env.DEMO_PASSWORD || 'GreenRideDemo#2026';
const HEADED = process.argv.includes('--headed');
const EXPLICIT_OUT = arg('--out', '');
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm4-sos-status');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), `greenride-m4-sos-status-`)));
const ISCON = { latitude: 23.0273, longitude: 72.5075 };
const executablePath = [
  process.env.E2E_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean).find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found; set E2E_BROWSER.');
const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { cwd: path.join(here, '..', '..'), encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};
const COMMIT = git('rev-parse --short HEAD');
const DIRTY = git('status --porcelain -- backend/src GreenRidemainV1/src').split('\n').filter((l) => l && !/routeTree\.gen\.ts/.test(l)).length > 0;

const banner = (who, gps) => `
  (() => {
    const paint = () => {
      if (!document.body || document.getElementById('e2e-harness-banner')) return;
      const b = document.createElement('div');
      b.id = 'e2e-harness-banner';
      b.textContent = 'TEST HARNESS · ${who}${gps ? ' · SIMULATED GPS (fixed point: Iscon Cross Roads)' : ''} · synthetic accounts · demo email sink (nothing sent)';
      b.setAttribute('aria-hidden', 'true');
      b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#7c2d12;color:#fff;font:600 11px/1.4 system-ui;padding:4px 8px;border-radius:6px;pointer-events:none;opacity:.92';
      document.body.appendChild(b);
    };
    document.addEventListener('DOMContentLoaded', paint);
    setInterval(paint, 500);
  })();`;

const results = [];
const record = (step, ok, detail = '') => {
  results.push({ step, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? ` — ${detail}` : ''}`);
  if (!ok) throw new Error(`${step}: ${detail}`);
};
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
const stageText = (page, key) => page.locator(`[data-stage="${key}"]`).first().textContent().then((t) => (t || '').trim());
const stageState = (page, key) => page.locator(`[data-stage="${key}"]`).first().getAttribute('data-state');

fs.mkdirSync(OUT, { recursive: true });
const started = new Date();
const browser = await chromium.launch({ executablePath, headless: !HEADED });
// Review #44: "passed" needs the scenario to reach its end; a wait that times out records nothing.
let completed = false;
let stoppedBy = null;
try {
  // 1. Safety Operator on the SOS page (live connection open).
  const safetyCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await safetyCtx.addInitScript({ content: banner('Safety Operator', false) });
  const safety = await safetyCtx.newPage();
  await safety.goto(`${WEB}/admin/login`);
  await safety.waitForLoadState('networkidle');
  await waitForHydration(safety);
  await safety.locator('input[type=email]').fill('demo.safety@greenride.test');
  await safety.locator('input[type=password]').fill(PASSWORD);
  await safety.getByRole('button', { name: /Continue/ }).click();
  await safety.waitForURL(/\/admin\/dashboard/, { timeout: 30_000 });
  await safety.goto(`${WEB}/admin/sos`);
  await safety.waitForLoadState('networkidle');
  await safety.waitForTimeout(1500); // let the notification socket connect

  // 2. Rider One raises an SOS.
  const riderCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, geolocation: ISCON, permissions: ['geolocation'] });
  await riderCtx.addInitScript({ content: banner('Rider One (student)', true) });
  const rider = await riderCtx.newPage();
  await rider.goto(`${WEB}/student/login`);
  await rider.waitForLoadState('networkidle');
  await waitForHydration(rider);
  await rider.locator('input[type=email]').fill('demo.rider1@greenride.test');
  await rider.locator('input[type=password]').fill(PASSWORD);
  await rider.getByRole('button', { name: 'Sign in', exact: true }).click();
  await rider.waitForURL(/\/student\/dashboard/, { timeout: 30_000 });
  await rider.goto(`${WEB}/student/sos`);
  await rider.waitForLoadState('networkidle');
  await rider.getByText(/GPS active/).first().waitFor({ timeout: 20_000 });
  await rider.getByRole('button', { name: 'Trigger Emergency SOS' }).click();
  await rider.getByText('SOS alert recorded').waitFor({ timeout: 30_000 });
  await rider.locator('[data-stage="received"]').waitFor({ timeout: 10_000 });
  await shot(rider, '01-student-sos-recorded-stages');

  const staffText = await stageText(rider, 'staff');
  const liveText = await stageText(rider, 'live');
  // The alert email runs in the background (review #25): the page may first say "Sending..." and must then
  // update live (no reload) to the recorded outcome — in the demo stack, "simulated", never "sent".
  const emailFirst = await stageText(rider, 'email');
  record('email stage is honest while the email is in flight', /^(Sending the alert email\.\.\.|Alert email simulated)/.test(emailFirst), emailFirst);
  await rider.locator('[data-stage="email"]', { hasText: /simulated \(demo setup: no real email was sent\)/ }).waitFor({ timeout: 20_000 }).catch(() => {});
  const emailText = await stageText(rider, 'email');
  await shot(rider, '01b-student-email-outcome-live');
  record('student sees "received" with a reference', /Alert received by GreenRide at .* \(ref #[0-9A-F]{6}\)/.test(await stageText(rider, 'received')));
  record('staff stage shows the count of Safety/System staff alerted in the app', /^Sent to 2 safety staff accounts/.test(staffText), staffText);
  record('live stage counts only staff who had the app open (and were alerted on screen)', /^1 of them had GreenRide open and were alerted on screen/.test(liveText), liveText);
  record('email outcome arrives live: simulated, never sent', /simulated \(demo setup: no real email was sent\)/.test(emailText) && (await stageState(rider, 'email')) === 'waiting', emailText);
  record('acknowledgement is still pending', (await stageState(rider, 'ack')) === 'waiting', await stageText(rider, 'ack'));
  const page = await rider.content();
  record('no dispatch / campus-security claims and no unconfirmed numbers on the page', !/Dispatch Transmitted|Campus Security Command|2689 038/i.test(page));

  // 3. Safety Operator sees it with its delivery evidence and acknowledges.
  await safety.getByRole('button', { name: /Refresh/ }).click();
  const card = safety.getByTestId('sos-delivery').first();
  await card.waitFor({ timeout: 20_000 });
  // The card can already be on screen from the live alert (email still 'sending'); wait for the refreshed
  // evidence instead of reading the card the moment it exists.
  await safety.getByTestId('sos-delivery').filter({ hasText: /email simulated/ }).first().waitFor({ timeout: 20_000 }).catch(() => {});
  const evidence = ((await card.textContent()) || '').replace(/\s+/g, ' ').trim();
  record('Safety Operator sees the alert and its delivery evidence', /Alerted 2 staff in app · 1 had it open · email simulated \(not sent\)/.test(evidence), evidence);
  await safety.waitForTimeout(800); // card entrance animation
  const cardText = (await safety.locator('main').textContent()) || '';
  record('the admin card never says "no GPS" when a location was sent', /GPS: 23\.0273/.test(cardText) && !/No GPS snapshot provided/.test(cardText));
  await shot(safety, '02-safety-operator-sees-alert');
  await safety.getByRole('button', { name: /Acknowledge/ }).first().click();
  await rider.locator('[data-stage="ack"][data-state="done"]').waitFor({ timeout: 20_000 });
  record('student page updates live when acknowledged (no reload)', true, await stageText(rider, 'ack'));
  await shot(rider, '03-student-sees-acknowledged-live');

  // 4. Resolve → live update; a reload still shows the outcome.
  await safety.getByRole('button', { name: /^Resolve$/ }).first().click();
  await safety.getByPlaceholder(/What did you do\?/).fill('Phoned the student (synthetic demo); they are safe.');
  await safety.getByRole('button', { name: 'Confirm Resolution' }).click();
  await rider.locator('[data-stage="closed"]').waitFor({ timeout: 20_000 });
  record('student page updates live when resolved', /Marked resolved at/.test(await stageText(rider, 'closed')));
  await rider.reload();
  await rider.waitForLoadState('networkidle');
  await rider.locator('[data-stage="closed"]').waitFor({ timeout: 20_000 });
  await shot(rider, '04-student-after-reload-resolved');
  record('after a reload the student still sees the outcome (GET /sos/mine)', true);
  record('a closed alert never hides the SOS button', await rider.getByRole('button', { name: 'Trigger Emergency SOS' }).isVisible());

  await riderCtx.close();
  await safetyCtx.close();
  completed = true;
} catch (err) {
  stoppedBy = err;
  throw err;
} finally {
  await browser.close();
  if (!completed && results.every((r) => r.ok)) {
    results.push({ step: 'harness stopped before the end of the scenario', ok: false, detail: String(stoppedBy?.message || stoppedBy || 'unknown').slice(0, 300) });
  }
  const summary = {
    scenario: 'M4 SOS staged status (student + Safety Operator, live updates)',
    commit: COMMIT,
    appCodeDirty: DIRTY,
    startedAt: started.toISOString(),
    finishedAt: new Date().toISOString(),
    environment: { web: WEB, api: API, browser: path.basename(executablePath), headless: !HEADED, stack: 'demo stack: synthetic accounts, ADMIN_ALERT_EMAIL=safety-inbox@greenride.test, SOS_EMAIL_SINK=memory (nothing sent)' },
    gps: 'SIMULATED by the harness (fixed point: Iscon Cross Roads), labelled on every screenshot',
    results,
    completed,
    passed: scenarioPassed({ completed, results }),
  };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
  publishEvidence({ passed: summary.passed, out: OUT, trackedOut: TRACKED_OUT, explicitOut: EXPLICIT_OUT });
  console.log(`\n${summary.passed ? 'ALL PASSED' : 'FAILED'} · commit ${COMMIT}${DIRTY ? ' (+uncommitted app changes)' : ''} · ${OUT}`);
}

