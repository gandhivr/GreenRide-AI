/**
 * M6 live commute walkthrough through the REAL web UI, one isolated browser session per person:
 * drivers C and D go online to campus with one tap → the rider asks once ("Ride now") → both drivers
 * get an offer → C declines (the request keeps searching) → D accepts (one booking) → boarding code →
 * start → complete. Counts are checked to carry no driver ids or positions.
 *
 * Prereqs: the synthetic demo stack is running (LIVE_COMMUTE_ENABLED is on there by default)
 *   npm --prefix backend run demo:stack                      (API on :5055)
 *   npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort
 * Run (from backend/):  node e2e/m6-live-commute.mjs [--runs 1] [--headed] [--fixed-gps] [--out <dir>]
 *
 * SIMULATED GPS: browser geolocation is EMULATED by this test harness at fixed synthetic points
 * (driver C near Prahlad Nagar Garden, driver D near Iscon Cross Roads, the rider on the road to the
 * LJ main gate), re-sent every 10 s like a live GPS feed. Every screenshot carries a visible
 * "SIMULATED GPS" banner painted by the harness.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { runsPassed, publishEvidence, waitForHydration } from './harness-verdict.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const WEB = process.env.DEMO_WEB || 'http://localhost:8085';
const API = process.env.DEMO_API || 'http://localhost:5055/api';
const PASSWORD = process.env.DEMO_PASSWORD || 'GreenRideDemo#2026';
const DRIVER_C = 'demo.driver.c@greenride.test';
const DRIVER_D = 'demo.driver.d@greenride.test';
const RIDER = 'demo.rider1@greenride.test';
const RUNS = Number(arg('--runs', '1'));
const HEADED = process.argv.includes('--headed');
// --fixed-gps: set each location once and never again, like DevTools Sensors in a manual demo.
const FIXED_GPS = process.argv.includes('--fixed-gps');
const EXPLICIT_OUT = arg('--out', '');
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm6-live-commute');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-m6-live-')));
const BROWSERS = [
  process.env.E2E_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = BROWSERS.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found; set E2E_BROWSER to a Chromium-based browser executable.');

// Synthetic fixed points (the seeded saved commutes use the same homes for C and D).
const C_GPS = { latitude: 23.013, longitude: 72.5061, accuracy: 15 };
const D_GPS = { latitude: 23.0273, longitude: 72.5075, accuracy: 15 };
const RIDER_GPS = { latitude: 23.0079, longitude: 72.4953, accuracy: 15 };
const GATE_NAME = 'LJ Campus Main Gate';
const HEX24 = /\b[0-9a-f]{24}\b/g;

const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { cwd: path.join(here, '..', '..'), encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};
const COMMIT = git('rev-parse --short HEAD');
const DIRTY = git('status --porcelain -- backend/src GreenRidemainV1/src')
  .split('\n')
  .filter((l) => l && !/routeTree\.gen\.ts/.test(l)).length > 0;

const harnessBanner = (who, where) => `
  (() => {
    const paint = () => {
      if (!document.body || document.getElementById('e2e-harness-banner')) return;
      const b = document.createElement('div');
      b.id = 'e2e-harness-banner';
      b.textContent = 'TEST HARNESS · ${who} · SIMULATED GPS (fixed point: ${where}) · synthetic accounts';
      b.setAttribute('aria-hidden', 'true');
      b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#7c2d12;color:#fff;font:600 11px/1.4 system-ui;padding:4px 8px;border-radius:6px;pointer-events:none;opacity:.92';
      document.body.appendChild(b);
    };
    document.addEventListener('DOMContentLoaded', paint);
    setInterval(paint, 500);
  })();`;

async function newPerson(browser, who, geolocation, where) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, geolocation, permissions: ['geolocation'] });
  await ctx.addInitScript({ content: harnessBanner(who, where) });
  // Chrome stamps an emulated position with the time it was set, so it ages; a phone keeps giving fresh
  // fixes. Re-setting the same simulated point every 10 s stands in for that live GPS feed.
  const feed = FIXED_GPS ? undefined : setInterval(() => void ctx.setGeolocation(geolocation).catch(() => undefined), 10_000);
  return { ctx, page: await ctx.newPage(), who, feed };
}

async function login(page, loginPath, email) {
  await page.goto(`${WEB}${loginPath}`);
  await page.waitForLoadState('networkidle');
  await waitForHydration(page);
  // With three sessions loading at once a late re-render can clear the typed email: type again until it stays.
  for (let i = 0; i < 5; i++) {
    await page.locator('input[type=email]').fill(email);
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.waitForTimeout(400);
    if ((await page.locator('input[type=email]').inputValue()) === email) break;
  }
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/(driver|student)\/dashboard/, { timeout: 30_000 });
}

async function apiAs(page, method, urlPath, body) {
  const token = await page.evaluate(() => localStorage.getItem('accessToken'));
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const data = (r) => r.json?.data ?? r.json;
const userId = async (page) => {
  const me = data(await apiAs(page, 'GET', '/auth/me'));
  return String(me?.user?._id ?? me?.user?.id ?? '');
};

async function goOnline(page) {
  await page.goto(`${WEB}/driver/dashboard`);
  await page.waitForLoadState('networkidle');
  const card = page.getByTestId('go-online-card');
  await card.getByRole('button', { name: /Go online · / }).waitFor({ timeout: 30_000 });
  await card.getByRole('radio', { name: new RegExp(`→ ${GATE_NAME}$`) }).click();
  await card.getByRole('button', { name: `Go online · to ${GATE_NAME}` }).click();
  await card.getByText('Receiving ride offers').waitFor({ timeout: 45_000 });
}

async function runOnce(browser, n) {
  const runDir = path.join(OUT, `run-${n}`);
  fs.mkdirSync(runDir, { recursive: true });
  const steps = [];
  const consoleErrors = [];
  const checks = {};
  const t0 = Date.now();
  let last = t0;
  const people = [
    await newPerson(browser, 'driver C', C_GPS, 'Prahlad Nagar Garden area'),
    await newPerson(browser, 'driver D', D_GPS, 'Iscon Cross Roads area'),
    await newPerson(browser, 'rider 1', RIDER_GPS, 'road to LJ main gate'),
  ];
  const [cp, dp, rp] = people.map((p) => p.page);
  const tags = ['driverC', 'driverD', 'rider1'];
  people.forEach(({ page }, i) =>
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`${tags[i]}: ${m.text().slice(0, 200)}`)),
  );
  let shot = 0;
  const step = async (name, fn) => {
    await fn();
    const now = Date.now();
    steps.push({ step: name, ms: now - last });
    last = now;
    shot++;
    const tag = String(shot).padStart(2, '0');
    for (const [i, page] of [cp, dp, rp].entries()) await page.screenshot({ path: path.join(runDir, `${tag}-${name}-${tags[i]}.png`) });
  };
  let requestId = null;
  let rideId = null;
  let code = null;
  try {
    const ids = {};
    await step('sign-in', async () => {
      await login(cp, '/driver/login', DRIVER_C);
      await login(dp, '/driver/login', DRIVER_D);
      await login(rp, '/student/login', RIDER);
      // A clean start if an earlier run stopped half-way (synthetic demo data only).
      await apiAs(cp, 'POST', '/commute/live/offline', {});
      await apiAs(dp, 'POST', '/commute/live/offline', {});
      const cur = data(await apiAs(rp, 'GET', '/ride-requests/live/current'));
      if (cur?.request?.status === 'searching') await apiAs(rp, 'PATCH', `/ride-requests/${cur.request.id}/cancel`);
      ids.c = await userId(cp);
      ids.d = await userId(dp);
      ids.rider = await userId(rp);
      if (![ids.c, ids.d, ids.rider].every((x) => /^[0-9a-f]{24}$/.test(x))) throw new Error('could not read the three user ids');
    });
    await step('go-online', async () => {
      await goOnline(cp);
      await goOnline(dp);
    });
    await step('ride-now-filled', async () => {
      await rp.goto(`${WEB}/student/dashboard`);
      await rp.waitForLoadState('networkidle');
      const card = rp.getByTestId('ride-now-card');
      await card.getByRole('radio', { name: 'To campus' }).waitFor({ timeout: 30_000 });
      await card.getByRole('radio', { name: 'To campus' }).click();
      await card.getByRole('button', { name: 'Use my location' }).click();
      await card.getByText('Selected: My current location').waitFor({ timeout: 20_000 });
      await card.getByRole('radio', { name: GATE_NAME, exact: true }).click();
      await card.getByTestId('live-preview').waitFor({ timeout: 20_000 });
      await rp.waitForTimeout(1500); // let the debounced count for the final choice land
      checks.previewText = (await card.getByTestId('live-preview').innerText()).trim();
      if (!/2 drivers online within 5 km · 2 can take this route now/.test(checks.previewText))
        throw new Error(`preview said "${checks.previewText}", expected 2 online and 2 for this route`);
    });
    await step('requested', async () => {
      const card = rp.getByTestId('ride-now-card');
      await card.getByRole('button', { name: /Request (ride now|again)/ }).click();
      await card.getByText('Looking for a driver…').waitFor({ timeout: 20_000 });
      await card.getByText(/can take this route · asking \d now · round 1 of 2/).waitFor({ timeout: 20_000 });
      checks.searchingText = (await card.getByText(/can take this route · asking/).innerText()).trim();
    });
    await step('offers-shown', async () => {
      await cp.getByTestId('live-offer-sheet').waitFor({ timeout: 30_000 });
      await dp.getByTestId('live-offer-sheet').waitFor({ timeout: 30_000 });
      const cur = data(await apiAs(rp, 'GET', '/ride-requests/live/current'));
      requestId = cur.request.id;
      checks.eligibleCount = cur.request.eligibleCount;
      checks.round1Contacted = cur.request.rounds?.[0]?.contacted;
      const raw = JSON.stringify(cur);
      checks.riderViewHasDriverIds = raw.includes(ids.c) || raw.includes(ids.d);
      checks.roundKeys = Object.keys(cur.request.rounds?.[0] ?? {});
      const offersC = data(await apiAs(cp, 'GET', '/ride-requests/live/offers'));
      checks.offerHasRiderId = JSON.stringify(offersC).includes(ids.rider);
      checks.offerSummaryC = offersC.offers?.[0] && {
        pickup: offersC.offers[0].pickupArea?.label,
        drop: offersC.offers[0].dropArea?.label,
        extraKm: offersC.offers[0].extraKm,
        extraMin: offersC.offers[0].extraMin,
      };
      if (checks.eligibleCount !== 2 || checks.round1Contacted !== 2)
        throw new Error(`counts eligible=${checks.eligibleCount} contacted=${checks.round1Contacted}, expected 2 and 2`);
      if (checks.riderViewHasDriverIds) throw new Error('the rider view carries a driver id');
      if (checks.offerHasRiderId) throw new Error('the offer carries the rider id');
    });
    await step('declined-by-c', async () => {
      const sheet = cp.getByTestId('live-offer-sheet');
      await sheet.getByRole('button', { name: 'Decline' }).click();
      await sheet.waitFor({ state: 'detached', timeout: 15_000 });
      const cur = data(await apiAs(rp, 'GET', '/ride-requests/live/current'));
      checks.statusAfterDecline = cur.request.status;
      if (cur.request.status !== 'searching') throw new Error(`after C declined the request was "${cur.request.status}", expected searching`);
    });
    await step('accepted-by-d', async () => {
      const sheet = dp.getByTestId('live-offer-sheet');
      await sheet.getByRole('button', { name: 'Accept' }).click();
      await dp.waitForURL(/\/driver\/today/, { timeout: 20_000 });
      const card = rp.getByTestId('ride-now-card');
      await card.getByText('Your driver is coming').waitFor({ timeout: 20_000 });
      const cur = data(await apiAs(rp, 'GET', '/ride-requests/live/current'));
      rideId = cur.request.booking?.rideId;
      checks.acceptedStatus = cur.request.status;
      checks.bookingDriverFirstName = cur.request.booking?.driverFirstName;
      if (cur.request.status !== 'accepted' || !rideId) throw new Error('the rider did not see an accepted booking');
    });
    await step('boarding-code-shown', async () => {
      await rp.getByTestId('ride-now-card').getByRole('link', { name: 'Track your ride' }).click();
      await rp.waitForURL(/\/student\/track\//, { timeout: 20_000 });
      await rp.waitForFunction(() => /BOARDING PIN\s*\d{6}/i.test(document.body.innerText), null, { timeout: 45_000 });
      code = (await rp.evaluate(() => document.body.innerText)).match(/BOARDING PIN\s*(\d{6})/i)[1];
    });
    await step('verify-code', async () => {
      await dp.waitForLoadState('networkidle');
      await dp.getByRole('button', { name: /Manifest & Details/ }).click();
      await dp.getByRole('button', { name: 'Verify boarding for Demo Rider One' }).click();
      await dp.getByLabel('Passenger boarding code').fill(code);
      await dp.getByText(/Demo Rider One\s*(LJ email only|ID verified)?\s*· 1 seats · Boarded/).first().waitFor({ timeout: 20_000 });
    });
    await step('start', async () => {
      await dp.getByRole('button', { name: 'Start Ride Now' }).first().click();
      await dp.getByRole('button', { name: 'Complete Ride' }).first().waitFor({ timeout: 20_000 });
    });
    await step('complete', async () => {
      await dp.getByRole('button', { name: 'Complete Ride' }).first().click();
      await dp.getByRole('button', { name: 'Yes, Complete Ride' }).click();
      await dp.getByText(/1 boarded passenger\(s\) credited/).first().waitFor({ timeout: 20_000 });
      const stateD = data(await apiAs(dp, 'GET', '/commute/live'));
      checks.driverDOnlineAfterComplete = Boolean(stateD.session);
      checks.driverDLastEndReason = stateD.lastSession?.endReason ?? null;
      if (stateD.session) throw new Error('driver D is still online after completing the live ride');
    });
    await step('c-offline', async () => {
      await cp.goto(`${WEB}/driver/dashboard`);
      await cp.waitForLoadState('networkidle');
      const card = cp.getByTestId('go-online-card');
      await card.getByRole('button', { name: /Go offline/ }).click();
      await card.getByText(/You are offline/).waitFor({ timeout: 20_000 });
    });
    return { run: n, result: 'PASS', requestId, rideId, checks, totalMs: Date.now() - t0, steps, consoleErrors };
  } catch (err) {
    for (const [i, page] of [cp, dp, rp].entries()) {
      await page.screenshot({ path: path.join(runDir, `FAILED-${tags[i]}.png`) }).catch(() => undefined);
    }
    return { run: n, result: 'FAIL', requestId, rideId, checks, failedAfter: steps.at(-1)?.step || 'start', error: String(err?.message || err).slice(0, 500), totalMs: Date.now() - t0, steps, consoleErrors };
  } finally {
    for (const { ctx, feed } of people) {
      clearInterval(feed);
      await ctx.close();
    }
  }
}

const browser = await chromium.launch({ executablePath, headless: !HEADED });
const started = new Date().toISOString();
const results = [];
let completed = false;
try {
  for (let n = 1; n <= RUNS; n++) {
    const r = await runOnce(browser, n);
    results.push(r);
    console.log(`run ${n}: ${r.result} in ${(r.totalMs / 1000).toFixed(1)} s${r.error ? ` — ${r.error}` : ''}`);
  }
  completed = true;
} finally {
  await browser.close();
}
const summary = {
  scenario:
    'Live commute via real web UI: drivers C and D go online to campus → rider Ride now → offers to both → C declines → D accepts → boarding code → start → complete',
  commit: COMMIT,
  uncommittedCodeChanges: DIRTY,
  started,
  finished: new Date().toISOString(),
  web: WEB,
  api: API,
  browser: path.basename(executablePath),
  drivers: [DRIVER_C, DRIVER_D],
  riders: [RIDER],
  geolocation: `SIMULATED by the test harness at fixed synthetic points (${FIXED_GPS ? 'set once, like DevTools Sensors' : 're-sent every 10 s like a live feed'}); labelled on every screenshot`,
  flag: 'LIVE_COMMUTE_ENABLED=true (demo stack default)',
  passed: results.filter((r) => r.result === 'PASS').length,
  runs: results.length,
  requestedRuns: RUNS,
  allPassed: runsPassed({ completed, expectedRuns: RUNS, results }),
  results,
};
fs.mkdirSync(OUT, { recursive: true });
// Database ids are shortened in the published summary (they are synthetic, but they are not needed).
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2).replace(HEX24, (m) => `${m.slice(0, 6)}…`));
publishEvidence({ passed: summary.allPassed, out: OUT, trackedOut: TRACKED_OUT, explicitOut: EXPLICIT_OUT });
console.log(`commit ${COMMIT}${DIRTY ? ' (+uncommitted code changes)' : ''}: passed ${summary.passed}/${summary.runs} of ${RUNS} requested; summary at ${path.join(OUT, 'summary.json')}`);
process.exitCode = summary.allPassed ? 0 : 1;
