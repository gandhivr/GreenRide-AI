/**
 * M7 cancel booking (rider, clicking only). Reported on 3 Dec: "Confirm Cancel" showed nothing — the
 * server's refusal went to a banner hidden behind the dialog — and a cancelled booking still showed
 * boarding-code, tracking and cancel buttons.
 *   1. A booking 3 h ahead: Cancel Booking → Confirm Cancel → dialog closes, card says cancelled at once
 *      with no ride actions, and still does after a reload.
 *   2. A booking 10 min ahead: the dialog explains it is too late to cancel and Confirm is disabled.
 *
 * (Shared helpers copied from m7-navigation.mjs.) Original navigation header follows for reference:
 * M7 navigation: a driver with several rides can reach the ride a passenger booked by CLICKING ONLY
 * (sidebar + buttons), and a rider can reach their booking. Reported on 3 Dec: "Activity" opened the
 * first ride in the list (often a routine ride days away) and Home's "Open active ride" did the same.
 *
 * Setup through the API (so the situation is exact): Driver A publishes three rides — an EMPTY one
 * departing soon, one tomorrow that Rider Two requests, and a later one. Everything after that is clicks:
 *   1. Driver: sidebar "Ride Requests" → Accept → "Open this ride (boarding, start)" → that ride is open.
 *   2. Driver: sidebar "Home" → the card shows that ride with "1 passenger(s) booked" → "Open this ride".
 *   3. Driver: sidebar "My Rides" (no link parameter) → the booked ride is chosen, not the empty sooner one.
 *   4. Driver: sidebar "Ride History" opens.
 *   5. Rider: sidebar "Find a Ride" opens search; sidebar "My Rides" → "Live Tracking" → that ride.
 *
 * Prereqs: demo stack + web on :8085 (DEMO_SCRIPT §1). Run (from backend/): node e2e/m7-navigation.mjs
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
const DRIVER = 'demo.driver.a@greenride.test';
const RIDER = 'demo.rider1@greenride.test';
const EXPLICIT_OUT = arg('--out', '');
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm7-cancel-booking');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-m7-cancel-booking-')));
const executablePath = [
  process.env.E2E_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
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

const results = [];
const record = (step, ok, detail = '') => {
  results.push({ step, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? ` — ${detail}` : ''}`);
  if (!ok) throw new Error(`${step}: ${detail}`);
};
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });

async function api(p, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${p} → ${res.status} ${JSON.stringify(json)}`);
  return json?.data;
}
const token = async (email) => (await api('/auth/login', { method: 'POST', body: { email, password: PASSWORD } })).accessToken;
const geo = (address, lat, lng) => ({ address, location: { type: 'Point', coordinates: [lng, lat] } });
const GATE = geo('LJ Campus Main Gate, L.J. College Road / Near Saket 2, Ahmedabad', 22.9975, 72.4888);
const ISCON = geo('Iscon Cross Roads, SG Highway, Ahmedabad', 23.0273, 72.5075);

async function signIn(browser, loginPath, email, landing) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${WEB}${loginPath}`);
  await waitForHydration(page);
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: /^(Sign in|Continue)$/ }).click();
  await page.waitForURL(landing, { timeout: 30_000 });
  return { ctx, page };
}
const sidebar = (page, name) => page.locator('aside').getByRole('link', { name, exact: true }).first();
const selectedRide = (page) => page.getByLabel('Select ride').inputValue().catch(() => '');

fs.mkdirSync(OUT, { recursive: true });
const started = new Date();
const browser = await chromium.launch({ executablePath, headless: !process.argv.includes('--headed') });
let completed = false;
let stoppedBy = null;
try {
  const driverToken = await token(DRIVER);
  const riderToken = await token(RIDER);
  const vehicles = await api('/rides/vehicles', { token: driverToken });
  const vehicleId = (vehicles?.vehicles ?? vehicles)[0]._id;
  const LATER = geo(`Iscon Cross Roads (cancel test ${Date.now().toString(36)}), Ahmedabad`, 23.0273, 72.5075);
  const SOON = geo(`Pakwan Cross Roads (cancel test ${Date.now().toString(36)}), Ahmedabad`, 23.0394, 72.5108);
  const bookRide = async (minutesAhead, source) => {
    const ride = (await api('/rides', {
      method: 'POST',
      token: driverToken,
      body: { vehicleId, source, destination: GATE, departureTime: new Date(Date.now() + minutesAhead * 60e3).toISOString(), availableSeats: 1, pricePerSeat: 0 },
    })).ride;
    const req = await api(`/rides/${ride._id}/requests`, { method: 'POST', token: riderToken, body: { seatsRequested: 1 } });
    await api(`/ride-requests/${req.request._id}/accept`, { method: 'PATCH', token: driverToken, body: {} });
    return ride;
  };
  await bookRide(180, LATER); // 3 h ahead: can be cancelled
  await bookRide(10, SOON); // 10 min ahead: too late to cancel
  record('setup: Rider One has a confirmed booking 3 h ahead (Iscon) and one 10 min ahead (Pakwan)', true);

  const rider = await signIn(browser, '/student/login', RIDER, /\/student\/dashboard/);
  const r = rider.page;
  await sidebar(r, 'My Rides').click();
  await r.waitForURL(/\/student\/bookings/);
  // Booking cards (not the request cards above them) say "seat(s) confirmed".
  const cardFor = (place) => r.locator('article').filter({ hasText: place }).filter({ hasText: 'seat(s) confirmed' }).first();
  const later = cardFor(LATER.address.split(',')[0]);
  await later.getByRole('button', { name: 'Cancel Booking' }).waitFor({ timeout: 20_000 });
  await later.getByRole('button', { name: 'Cancel Booking' }).click();
  await r.getByRole('alertdialog').waitFor();
  await shot(r, '01-cancel-dialog');
  await r.getByRole('button', { name: 'Confirm Cancel' }).click();
  await r.getByRole('alertdialog').waitFor({ state: 'hidden', timeout: 20_000 });
  record('Confirm Cancel closes the dialog', true);
  await later.getByText('This booking is cancelled. Nothing more to do.').waitFor({ timeout: 10_000 });
  const laterText = (await later.textContent()) || '';
  record('the card says cancelled at once, with no boarding-code / tracking / cancel buttons', /cancelled/.test(laterText) && !(await later.getByRole('button', { name: /Cancel Booking|Show Boarding Code/ }).count()) && !(await later.getByRole('link', { name: /Live Tracking/ }).count()), laterText.slice(0, 160));
  await shot(r, '02-booking-cancelled');
  await r.reload();
  await cardFor(LATER.address.split(',')[0]).getByText('This booking is cancelled. Nothing more to do.').waitFor({ timeout: 20_000 });
  record('after a reload the booking is still cancelled (server state)', true);

  const soon = cardFor(SOON.address.split(',')[0]);
  await soon.getByRole('button', { name: 'Cancel Booking' }).click();
  const dialog = r.getByRole('alertdialog');
  await dialog.waitFor();
  const warn = (await dialog.getByRole('alert').textContent().catch(() => '')) || '';
  record('10 min before departure the dialog explains it is too late, and Confirm is disabled', /Too close to departure/.test(warn) && (await dialog.getByRole('button', { name: 'Confirm Cancel' }).isDisabled()), warn.slice(0, 120));
  await shot(r, '03-too-late-to-cancel');
  await dialog.getByRole('button', { name: 'Keep booking' }).click();

  await rider.ctx.close();
  completed = true;
} catch (err) {
  stoppedBy = err;
  throw err;
} finally {
  await browser.close();
  if (!completed && results.every((x) => x.ok)) {
    results.push({ step: 'harness stopped before the end of the scenario', ok: false, detail: String(stoppedBy?.message || stoppedBy || 'unknown').slice(0, 300) });
  }
  const summary = {
    scenario: 'M7 cancel booking: dialog closes, card updates at once, too-late cancel explained',
    commit: COMMIT,
    startedAt: started.toISOString(),
    finishedAt: new Date().toISOString(),
    environment: { web: WEB, api: API, browser: path.basename(executablePath) },
    results,
    completed,
    passed: scenarioPassed({ completed, results }),
  };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
  publishEvidence({ passed: summary.passed, out: OUT, trackedOut: TRACKED_OUT, explicitOut: EXPLICIT_OUT });
  console.log(`\n${summary.passed ? 'ALL PASSED' : 'FAILED'} · commit ${COMMIT} · ${OUT}`);
}
