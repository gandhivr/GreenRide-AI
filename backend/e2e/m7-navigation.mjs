/**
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
const RIDER = 'demo.rider2@greenride.test';
const EXPLICIT_OUT = arg('--out', '');
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm7-navigation');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-m7-navigation-')));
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
  // Setup (API): three rides for Driver A; Rider Two requests the one tomorrow.
  const driverToken = await token(DRIVER);
  const riderToken = await token(RIDER);
  const vehicles = await api('/rides/vehicles', { token: driverToken });
  const vehicleId = (vehicles?.vehicles ?? vehicles)[0]._id;
  const publish = async (hoursAhead, seats) =>
    (await api('/rides', {
      method: 'POST',
      token: driverToken,
      body: { vehicleId, source: ISCON, destination: GATE, departureTime: new Date(Date.now() + hoursAhead * 3600e3).toISOString(), availableSeats: seats, pricePerSeat: 0 },
    })).ride;
  const emptySoon = await publish(1.5, 1);
  const booked = await publish(20, 1);
  await publish(30, 1);
  await api(`/rides/${booked._id}/requests`, { method: 'POST', token: riderToken, body: { seatsRequested: 1 } });
  record('setup: 3 rides published (empty one departs first); Rider Two requested the one tomorrow', true, `booked ride ${booked._id.slice(-6)}, empty sooner ride ${emptySoon._id.slice(-6)}`);

  // 1. Driver: Ride Requests → Accept → Open this ride.
  const driver = await signIn(browser, '/driver/login', DRIVER, /\/driver\/dashboard/);
  const d = driver.page;
  for (const name of ['Home', 'Offer Ride', 'Ride Requests', 'My Rides', 'Ride History', 'Account & Settings']) {
    record(`driver sidebar shows "${name}"`, await sidebar(d, name).waitFor({ timeout: 20_000 }).then(() => true, () => false));
  }
  await sidebar(d, 'Ride Requests').click();
  await d.waitForURL(/\/driver\/requests/);
  const card = d.locator('li, article, div').filter({ hasText: 'Demo Rider Two' }).filter({ has: d.getByRole('button', { name: 'Accept' }) }).last();
  await card.getByRole('button', { name: 'Accept' }).click();
  const openRide = d.getByRole('link', { name: /Open this ride \(boarding, start\)/ }).first();
  await openRide.waitFor({ timeout: 20_000 });
  await shot(d, '01-driver-request-accepted-open-ride');
  await openRide.click();
  await d.waitForURL(/\/driver\/today\?ride=/);
  await d.getByLabel('Select ride').waitFor({ timeout: 20_000 });
  record('"Open this ride" from the accepted request opens exactly that ride', (await selectedRide(d)) === booked._id, await d.getByLabel('Select ride').locator('option:checked').textContent());
  await shot(d, '02-driver-my-rides-booked-ride-open');

  // 2. Driver: Home card → Open this ride.
  await sidebar(d, 'Home').click();
  await d.waitForURL(/\/driver\/dashboard/);
  const homeCard = d.getByText(/passenger\(s\) booked/).first();
  await homeCard.waitFor({ timeout: 20_000 });
  record('Home shows the booked ride with its passenger count (not the empty sooner ride)', /1 passenger\(s\) booked/.test(await homeCard.textContent()), await d.getByText(/^Departure:/).first().textContent().catch(() => ''));
  await shot(d, '03-driver-home-current-ride');
  await d.getByRole('link', { name: /OPEN THIS RIDE/ }).click();
  await d.waitForURL(/\/driver\/today\?ride=/);
  await d.getByLabel('Select ride').waitFor({ timeout: 20_000 });
  record('Home "Open this ride" opens that ride', (await selectedRide(d)) === booked._id);

  // 3. Driver: My Rides without a link parameter still chooses the booked ride.
  await sidebar(d, 'Ride History').click();
  await d.waitForURL(/\/driver\/history/);
  record('sidebar "Ride History" opens the history page', true, d.url());
  await sidebar(d, 'My Rides').click();
  await d.waitForURL(/\/driver\/today$/);
  await d.getByLabel('Select ride').waitFor({ timeout: 20_000 });
  record('sidebar "My Rides" chooses the booked ride, not the empty one departing first', (await selectedRide(d)) === booked._id);

  // 4. Rider: Find a Ride and My Rides → Live Tracking.
  const rider = await signIn(browser, '/student/login', RIDER, /\/student\/dashboard/);
  const r = rider.page;
  for (const name of ['Home', 'Find a Ride', 'My Rides', 'Community', 'Account & Safety']) {
    record(`rider sidebar shows "${name}"`, await sidebar(r, name).waitFor({ timeout: 20_000 }).then(() => true, () => false));
  }
  await sidebar(r, 'Find a Ride').click();
  await r.waitForURL(/\/student\/find/);
  record('rider sidebar "Find a Ride" opens the search', true);
  await sidebar(r, 'My Rides').click();
  await r.waitForURL(/\/student\/bookings/);
  const track = r.getByRole('link', { name: /Live Tracking/ }).first();
  await track.waitFor({ timeout: 20_000 });
  await shot(r, '04-rider-my-rides');
  await track.click();
  await r.waitForURL(new RegExp(`/student/track/${booked._id}`));
  record('rider "My Rides" → "Live Tracking" opens that ride', true, r.url());

  await driver.ctx.close();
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
    scenario: 'M7 navigation: driver reaches the booked ride and rider reaches the booking by clicking only',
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
