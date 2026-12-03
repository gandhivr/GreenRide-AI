/**
 * Scheduled-trip walkthrough through the REAL web UI (isolated browser sessions per person):
 * publish → find → request → accept → verify boarding code → start → track → complete →
 * Green Points awarded exactly once. With --with-no-show a second rider is accepted on the same
 * ride but never shows a code: they must end "not boarded" with zero points and be told why.
 *
 * Prereqs: the synthetic demo stack is running
 *   npm --prefix backend run demo:stack                      (API on :5055)
 *   npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort
 * Run (from backend/):  node e2e/m1-scheduled-trip.mjs --runs 5 [--with-no-show] [--headed] [--out <dir>]
 *
 * SIMULATED GPS: browser geolocation is EMULATED by this test harness (fixed point at Iscon Cross
 * Roads) so the driver can share a position without a moving phone. The harness also paints a
 * visible "SIMULATED GPS" banner on every page so screenshots can never be mistaken for real GPS.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const WITH_NO_SHOW = process.argv.includes('--with-no-show');
const WEB = process.env.DEMO_WEB || 'http://localhost:8085';
const API = process.env.DEMO_API || 'http://localhost:5055/api';
const PASSWORD = process.env.DEMO_PASSWORD || 'GreenRideDemo#2026';
// Driver A has one seat; the no-show scenario needs two, so it uses Driver B (three seats).
const DRIVER = process.env.DEMO_DRIVER || (WITH_NO_SHOW ? 'demo.driver.b@greenride.test' : 'demo.driver.a@greenride.test');
const RIDER = process.env.DEMO_RIDER || 'demo.rider1@greenride.test';
const RIDER2 = process.env.DEMO_RIDER2 || 'demo.rider2@greenride.test';
const RUNS = Number(arg('--runs', '1'));
const HEADED = process.argv.includes('--headed');
const EXPLICIT_OUT = arg('--out', '');
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', WITH_NO_SHOW ? 'm1-no-show' : 'm1');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), `greenride-${WITH_NO_SHOW ? 'm1-no-show' : 'm1'}-`)));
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
const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { cwd: path.join(here, '..', '..'), encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};
const COMMIT = git('rev-parse --short HEAD');
// Application code only (harness, docs, generated route tree and other tools' files are ignored).
const DIRTY = git('status --porcelain -- backend/src GreenRidemainV1/src')
  .split('\n')
  .filter((l) => l && !/routeTree\.gen\.ts/.test(l)).length > 0;

/** Visible label painted by the TEST HARNESS (not the app) on every page it drives. */
const harnessBanner = (who) => `
  (() => {
    const paint = () => {
      if (!document.body || document.getElementById('e2e-harness-banner')) return;
      const b = document.createElement('div');
      b.id = 'e2e-harness-banner';
      b.textContent = 'TEST HARNESS · ${who} · SIMULATED GPS (fixed point: Iscon Cross Roads) · synthetic accounts';
      b.setAttribute('aria-hidden', 'true');
      b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#7c2d12;color:#fff;font:600 11px/1.4 system-ui;padding:4px 8px;border-radius:6px;pointer-events:none;opacity:.92';
      document.body.appendChild(b);
    };
    document.addEventListener('DOMContentLoaded', paint);
    setInterval(paint, 500);
  })();`;

async function newPerson(browser, who) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, geolocation: ISCON, permissions: ['geolocation'] });
  await ctx.addInitScript({ content: harnessBanner(who) });
  return { ctx, page: await ctx.newPage() };
}

async function login(page, loginPath, email) {
  await page.goto(`${WEB}${loginPath}`);
  await page.waitForLoadState('networkidle'); // SSR page: wait for hydration before interacting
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

async function findAndRequest(page) {
  await page.goto(`${WEB}/student/find`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Iscon Cross Roads' }).first().click();
  await chooseLjMainGateDestination(page, /Search destination/);
  await page.getByRole('button', { name: 'Search Available Rides' }).click();
  await page.getByRole('button', { name: /1-Click Request/ }).first().waitFor({ timeout: 20_000 });
  await page.getByRole('button', { name: /1-Click Request/ }).first().click();
  await page.waitForURL(/\/student\/track\//, { timeout: 20_000 });
  return page.url().split('/track/')[1].split(/[?#]/)[0];
}

async function apiAs(page, method, urlPath) {
  const token = await page.evaluate(() => localStorage.getItem('accessToken'));
  const res = await fetch(`${API}${urlPath}`, { method, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, json: await res.json().catch(() => null) };
}

const pointsRowsFor = async (page, rideId) =>
  ((await apiAs(page, 'GET', '/green-points/my')).json?.data?.history || []).filter((h) => String(h.rideId) === rideId).length;

async function runOnce(browser, n) {
  const runDir = path.join(OUT, `run-${n}`);
  fs.mkdirSync(runDir, { recursive: true });
  const steps = [];
  const consoleErrors = [];
  const checks = {};
  const t0 = Date.now();
  let last = t0;
  const people = [await newPerson(browser, 'driver'), await newPerson(browser, 'rider 1')];
  if (WITH_NO_SHOW) people.push(await newPerson(browser, 'rider 2 (no-show)'));
  const [dp, rp, r2p] = people.map((p) => p.page);
  people.forEach(({ page }, i) =>
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`${['driver', 'rider1', 'rider2'][i]}: ${m.text().slice(0, 200)}`)),
  );
  let shot = 0;
  const step = async (name, fn) => {
    await fn();
    const now = Date.now();
    steps.push({ step: name, ms: now - last });
    last = now;
    shot++;
    const tag = String(shot).padStart(2, '0');
    await dp.screenshot({ path: path.join(runDir, `${tag}-${name}-driver.png`) });
    await rp.screenshot({ path: path.join(runDir, `${tag}-${name}-rider1.png`) });
    if (r2p) await r2p.screenshot({ path: path.join(runDir, `${tag}-${name}-rider2.png`) });
  };
  let rideId = null;
  let code = null;
  try {
    await step('sign-in', async () => {
      await login(dp, '/driver/login', DRIVER);
      await login(rp, '/student/login', RIDER);
      if (r2p) await login(r2p, '/student/login', RIDER2);
    });
    await step('publish', async () => {
      await dp.goto(`${WEB}/driver/offer`);
      await dp.waitForLoadState('networkidle');
      await dp.getByRole('button', { name: 'Iscon Cross Roads' }).first().click();
      await chooseLjMainGateDestination(dp, /Search destination in Ahmedabad/);
      // The form offers 1 seat by default; two riders need two seats (Driver B's vehicle allows 3).
      if (r2p) await dp.getByRole('spinbutton').first().fill('2');
      await dp.getByRole('button', { name: /Publish Ride/ }).click();
      await dp.getByText('Your ride has been published.').waitFor({ timeout: 20_000 });
    });
    await step('request', async () => {
      rideId = await findAndRequest(rp);
      if (r2p) {
        const second = await findAndRequest(r2p);
        if (second !== rideId) throw new Error(`rider 2 requested ride ${second}, expected ${rideId}`);
      }
    });
    await step('accept', async () => {
      await dp.goto(`${WEB}/driver/requests`);
      await dp.waitForLoadState('networkidle');
      for (let i = 0; i < (r2p ? 2 : 1); i++) {
        await dp.getByRole('button', { name: 'Accept', exact: true }).first().click();
        await dp.getByText(/Booking confirmed/).first().waitFor({ timeout: 20_000 });
        await dp.waitForTimeout(500);
      }
    });
    await step('boarding-code-shown', async () => {
      await rp.waitForFunction(() => /BOARDING PIN\s*\d{6}/i.test(document.body.innerText), null, { timeout: 45_000 });
      code = (await rp.evaluate(() => document.body.innerText)).match(/BOARDING PIN\s*(\d{6})/i)[1];
    });
    await step('verify-code', async () => {
      await dp.goto(`${WEB}/driver/today`);
      await dp.waitForLoadState('networkidle');
      await dp.getByRole('button', { name: /Manifest & Details/ }).click();
      await dp.getByRole('button', { name: 'Verify boarding for Demo Rider One' }).click();
      await dp.getByLabel('Passenger boarding code').fill(code);
      // The row also carries the passenger's ID badge ("LJ email only" / "ID verified") since M2.
      await dp.getByText(/Demo Rider One\s*(LJ email only|ID verified)?\s*· 1 seats · Boarded/).first().waitFor({ timeout: 20_000 });
    });
    await step('start', async () => {
      await dp.getByRole('button', { name: 'Start Ride Now' }).first().click();
      await dp.getByRole('button', { name: 'Complete Ride' }).first().waitFor({ timeout: 20_000 });
    });
    await step('track', async () => {
      // The driver page shares the SIMULATED GPS after start; the rider's live map must receive it.
      // The harness moves the simulated position every 2 s along fixed points towards LJ, like a
      // moving phone would (labelled SIMULATED GPS on every screenshot).
      const path = [
        { latitude: 23.0262, longitude: 72.5069 },
        { latitude: 23.0249, longitude: 72.5061 },
        { latitude: 23.0235, longitude: 72.5052 },
        { latitude: 23.0221, longitude: 72.5043 },
      ];
      let i = 0;
      const mover = setInterval(() => void people[0].ctx.setGeolocation(path[i++ % path.length]).catch(() => undefined), 2000);
      try {
        await rp.waitForFunction(
          () => !/Waiting for driver location/.test(document.body.innerText) && /Live location/.test(document.body.innerText),
          null,
          { timeout: 45_000 },
        );
      } finally {
        clearInterval(mover);
      }
    });
    await step('complete', async () => {
      await dp.getByRole('button', { name: 'Complete Ride' }).first().click();
      if (r2p) {
        // The dialog must say before completion that the unverified rider earns nothing.
        await dp.getByText(/1 of 2 passenger\(s\) verified on board/).waitFor({ timeout: 15_000 });
      }
      await dp.getByRole('button', { name: 'Yes, Complete Ride' }).click();
      const expected = r2p ? /1 boarded passenger\(s\) credited with Green Points\. 1 not verified on board \(no points\)\./ : /1 boarded passenger\(s\) credited/;
      await dp.getByText(expected).first().waitFor({ timeout: 20_000 });
    });
    await step('points-once', async () => {
      checks.rider1PointsRows = await pointsRowsFor(rp, rideId);
      checks.secondCompleteStatus = (await apiAs(dp, 'PATCH', `/rides/${rideId}/complete`)).status;
      checks.rider1PointsRowsAfterRetry = await pointsRowsFor(rp, rideId);
      if (checks.rider1PointsRows !== 1 || checks.rider1PointsRowsAfterRetry !== 1)
        throw new Error(`rider 1: expected exactly one points row for ride ${rideId}, got ${checks.rider1PointsRows} then ${checks.rider1PointsRowsAfterRetry}`);
      if (checks.secondCompleteStatus !== 400) throw new Error(`second complete returned ${checks.secondCompleteStatus}, expected 400`);
      if (r2p) {
        checks.rider2PointsRows = await pointsRowsFor(r2p, rideId);
        const notes = JSON.stringify((await apiAs(r2p, 'GET', '/notifications')).json || {});
        checks.rider2ToldNotBoarded = notes.includes('Trip closed: you were not marked on board');
        if (checks.rider2PointsRows !== 0) throw new Error(`no-show rider received ${checks.rider2PointsRows} points rows, expected 0`);
        if (!checks.rider2ToldNotBoarded) throw new Error('no-show rider was not notified why no points were recorded');
      }
    });
    return { run: n, result: 'PASS', rideId, checks, totalMs: Date.now() - t0, steps, consoleErrors };
  } catch (err) {
    for (const [i, { page }] of people.entries()) {
      await page.screenshot({ path: path.join(runDir, `FAILED-${['driver', 'rider1', 'rider2'][i]}.png`) }).catch(() => undefined);
    }
    return { run: n, result: 'FAIL', rideId, checks, failedAfter: steps.at(-1)?.step || 'start', error: String(err?.message || err).slice(0, 500), totalMs: Date.now() - t0, steps, consoleErrors };
  } finally {
    for (const { ctx } of people) await ctx.close();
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
  scenario: WITH_NO_SHOW
    ? 'Scheduled trip via real web UI: one boarded rider + one no-show rider'
    : 'Scheduled trip via real web UI: one boarded rider',
  commit: COMMIT,
  uncommittedCodeChanges: DIRTY,
  started,
  finished: new Date().toISOString(),
  web: WEB,
  api: API,
  browser: path.basename(executablePath),
  driver: DRIVER,
  riders: WITH_NO_SHOW ? [RIDER, `${RIDER2} (no-show)`] : [RIDER],
  geolocation: 'SIMULATED by the test harness (fixed point at Iscon Cross Roads); labelled on every screenshot',
  passed: results.filter((r) => r.result === 'PASS').length,
  runs: results.length,
  results,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
publishEvidence(summary.passed === summary.runs);
console.log(`commit ${COMMIT}${DIRTY ? ' (+uncommitted code changes)' : ''}: passed ${summary.passed}/${summary.runs}; summary at ${path.join(OUT, 'summary.json')}`);
process.exitCode = summary.passed === summary.runs ? 0 : 1;

/** Review #44: a run is written to a temp folder; committed evidence is replaced only by a passing run. */
function publishEvidence(passed) {
  if (EXPLICIT_OUT) return;
  if (passed) {
    fs.mkdirSync(TRACKED_OUT, { recursive: true });
    fs.cpSync(OUT, TRACKED_OUT, { recursive: true });
    console.log(`evidence updated: ${TRACKED_OUT}`);
  } else {
    console.log(`FAILED run kept in ${OUT}; committed evidence in ${TRACKED_OUT} left untouched`);
  }
}
