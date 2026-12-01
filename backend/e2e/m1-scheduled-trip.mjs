/**
 * M1 walkthrough through the REAL web UI (two isolated browser sessions: driver + rider):
 * publish → find → request → accept → verify boarding code → start → track → complete →
 * Green Points awarded exactly once.
 *
 * Prereqs: the synthetic demo stack is running
 *   npm --prefix backend run demo:stack                      (API on :5055)
 *   npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085
 * Run (from backend/):  node e2e/m1-scheduled-trip.mjs --runs 5 [--headed]
 *
 * Location: browser geolocation is EMULATED by the test harness (driver at Iscon Cross Roads) so
 * the driver can share a position; this is a test fixture, not a claim about real GPS.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const WEB = process.env.DEMO_WEB || 'http://localhost:8085';
const API = process.env.DEMO_API || 'http://localhost:5055/api';
const PASSWORD = process.env.DEMO_PASSWORD || 'GreenRideDemo#2026';
const DRIVER = process.env.DEMO_DRIVER || 'demo.driver.a@greenride.test';
const RIDER = process.env.DEMO_RIDER || 'demo.rider1@greenride.test';
const RUNS = Number(arg('--runs', '5'));
const HEADED = process.argv.includes('--headed');
const OUT = path.resolve(arg('--out', path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm1')));
const BROWSERS = [
  process.env.E2E_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = BROWSERS.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found; set E2E_BROWSER to a Chromium-based browser executable.');

const ISCON = { latitude: 23.0273, longitude: 72.5075 };

async function login(page, loginPath, email) {
  await page.goto(`${WEB}${loginPath}`);
    await page.waitForLoadState("networkidle"); // SSR page: wait for hydration before interacting
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/(driver|student)\/dashboard/, { timeout: 30_000 });
}

async function chooseLjMainGateDestination(page, placeholder) {
  const dest = page.getByPlaceholder(placeholder);
  await dest.click();
  await dest.fill('LJ Campus Main');
  await page.getByText(/LJ Campus Main Gate, L\.J\. College Road/).first().click();
}

async function apiAs(page, method, urlPath) {
  const token = await page.evaluate(() => localStorage.getItem('accessToken'));
  const res = await fetch(`${API}${urlPath}`, { method, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function runOnce(browser, n) {
  const runDir = path.join(OUT, `run-${n}`);
  fs.mkdirSync(runDir, { recursive: true });
  const steps = [];
  const consoleErrors = [];
  const t0 = Date.now();
  let last = t0;
  const driverCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, geolocation: ISCON, permissions: ['geolocation'] });
  const riderCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, geolocation: ISCON, permissions: ['geolocation'] });
  const dp = await driverCtx.newPage();
  const rp = await riderCtx.newPage();
  for (const [who, p] of [['driver', dp], ['rider', rp]]) {
    p.on('console', (m) => m.type() === 'error' && consoleErrors.push(`${who}: ${m.text().slice(0, 200)}`));
  }
  let shot = 0;
  const step = async (name, fn) => {
    await fn();
    const now = Date.now();
    steps.push({ step: name, ms: now - last });
    last = now;
    shot++;
    await dp.screenshot({ path: path.join(runDir, `${String(shot).padStart(2, '0')}-${name}-driver.png`) });
    await rp.screenshot({ path: path.join(runDir, `${String(shot).padStart(2, '0')}-${name}-rider.png`) });
  };
  let rideId = null;
  let code = null;
  try {
    await step('sign-in', async () => {
      await login(dp, '/driver/login', DRIVER);
      await login(rp, '/student/login', RIDER);
    });
    await step('publish', async () => {
      await dp.goto(`${WEB}/driver/offer`);
    await dp.waitForLoadState("networkidle"); // SSR page: wait for hydration before interacting
      await dp.getByRole('button', { name: 'Iscon Cross Roads' }).first().click();
      await chooseLjMainGateDestination(dp, /Search destination in Ahmedabad/);
      await dp.getByRole('button', { name: /Publish Ride/ }).click();
      await dp.getByText('Your ride has been published.').waitFor({ timeout: 20_000 });
    });
    await step('find', async () => {
      await rp.goto(`${WEB}/student/find`);
    await rp.waitForLoadState("networkidle"); // SSR page: wait for hydration before interacting
      await rp.getByRole('button', { name: 'Iscon Cross Roads' }).first().click();
      await chooseLjMainGateDestination(rp, /Search destination/);
      await rp.getByRole('button', { name: 'Search Available Rides' }).click();
      await rp.getByRole('button', { name: /1-Click Request/ }).first().waitFor({ timeout: 20_000 });
    });
    await step('request', async () => {
      await rp.getByRole('button', { name: /1-Click Request/ }).first().click();
      await rp.waitForURL(/\/student\/track\//, { timeout: 20_000 });
      rideId = rp.url().split('/track/')[1].split(/[?#]/)[0];
    });
    await step('accept', async () => {
      await dp.goto(`${WEB}/driver/requests`);
    await dp.waitForLoadState("networkidle"); // SSR page: wait for hydration before interacting
      await dp.getByRole('button', { name: 'Accept', exact: true }).first().click();
      await dp.getByText(/Booking confirmed/).first().waitFor({ timeout: 20_000 });
    });
    await step('boarding-code-shown', async () => {
      await rp.waitForFunction(() => /BOARDING PIN\s*\d{6}/i.test(document.body.innerText), null, { timeout: 45_000 });
      const text = await rp.evaluate(() => document.body.innerText);
      code = text.match(/BOARDING PIN\s*(\d{6})/i)[1];
    });
    await step('verify-code', async () => {
      await dp.goto(`${WEB}/driver/today`);
    await dp.waitForLoadState("networkidle"); // SSR page: wait for hydration before interacting
      await dp.getByRole('button', { name: /Manifest & Details/ }).click();
      await dp.getByRole('button', { name: /Verify boarding for/ }).first().click();
      await dp.getByLabel('Passenger boarding code').fill(code);
      await dp.getByText(/· Boarded/).first().waitFor({ timeout: 20_000 });
    });
    await step('start', async () => {
      await dp.getByRole('button', { name: 'Start Ride Now' }).first().click();
      await dp.getByRole('button', { name: 'Complete Ride' }).first().waitFor({ timeout: 20_000 });
    });
    await step('track', async () => {
      // The driver page shares (emulated) GPS after start; the rider's live map must receive it.
      await rp.waitForFunction(
        () => !/Waiting for driver location/.test(document.body.innerText) && /Live location/.test(document.body.innerText),
        null,
        { timeout: 45_000 },
      );
    });
    await step('complete', async () => {
      await dp.getByRole('button', { name: 'Complete Ride' }).first().click();
      await dp.getByRole('button', { name: 'Yes, Complete Ride' }).click();
      await dp.getByText(/boarded passenger\(s\) credited/).first().waitFor({ timeout: 20_000 });
    });
    let rowsForRide = -1;
    let secondComplete = null;
    await step('points-once', async () => {
      const gp = await apiAs(rp, 'GET', '/green-points/my');
      rowsForRide = (gp.json?.data?.history || []).filter((h) => String(h.rideId) === rideId).length;
      secondComplete = (await apiAs(dp, 'PATCH', `/rides/${rideId}/complete`)).status;
      const gp2 = await apiAs(rp, 'GET', '/green-points/my');
      const after = (gp2.json?.data?.history || []).filter((h) => String(h.rideId) === rideId).length;
      if (rowsForRide !== 1 || after !== 1) throw new Error(`expected exactly one points row for ride ${rideId}, got ${rowsForRide} then ${after}`);
      if (secondComplete !== 400) throw new Error(`second complete returned ${secondComplete}, expected 400`);
    });
    return { run: n, result: 'PASS', rideId, totalMs: Date.now() - t0, steps, consoleErrors };
  } catch (err) {
    await dp.screenshot({ path: path.join(runDir, 'FAILED-driver.png') }).catch(() => undefined);
    await rp.screenshot({ path: path.join(runDir, 'FAILED-rider.png') }).catch(() => undefined);
    return { run: n, result: 'FAIL', rideId, failedAfter: steps.at(-1)?.step || 'start', error: String(err?.message || err).slice(0, 500), totalMs: Date.now() - t0, steps, consoleErrors };
  } finally {
    await driverCtx.close();
    await riderCtx.close();
  }
}

const browser = await chromium.launch({ executablePath, headless: !HEADED });
const started = new Date().toISOString();
const results = [];
try {
  for (let n = 1; n <= RUNS; n++) {
    const r = await runOnce(browser, n);
    results.push(r);
    console.log(`run ${n}: ${r.result} in ${(r.totalMs / 1000).toFixed(1)} s${r.error ? ` — ${r.error}` : ''}`);
  }
} finally {
  await browser.close();
}
const summary = {
  scenario: 'M1 scheduled trip via real web UI',
  started,
  finished: new Date().toISOString(),
  web: WEB,
  api: API,
  browser: path.basename(executablePath),
  driver: DRIVER,
  rider: RIDER,
  geolocation: 'emulated by test harness (Iscon Cross Roads)',
  passed: results.filter((r) => r.result === 'PASS').length,
  runs: results.length,
  results,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(`passed ${summary.passed}/${summary.runs}; summary at ${path.join(OUT, 'summary.json')}`);
process.exitCode = summary.passed === summary.runs ? 0 : 1;
