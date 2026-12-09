/**
 * M5 through the REAL web UI, one isolated browser session per person:
 *   1. Driver E (campus not confirmed) saves a regular commute to LJ Campus Main Gate: refused, nothing
 *      saved, a clear "waiting for a reviewer" card, and a request in the reviewer queue.
 *   2. A forged gate id is refused by the API (400 UNKNOWN_GATE).
 *   3. Support Operator: no Exceptions tab, and the queue API answers 403.
 *   4. Verification Reviewer opens Students → Exceptions, sees Driver E's request and confirms the
 *      campus with a written reason (audited).
 *   5. Driver E's open page updates without a reload; the routine then saves and rides are generated.
 *
 * Prereqs: a FRESH demo stack with the limited admin roles (Driver E is seeded with no confirmed
 * campus; admin two-factor off). The default demo has one admin since 9 Dec 2026; this walkthrough
 * also signs in as the support and reviewer accounts.
 *   npm --prefix backend run demo:stack -- --all-admin-roles
 *   npm --prefix GreenRidemainV1 run demo:build && npm --prefix GreenRidemainV1 run demo:serve
 * Run (from backend/): node e2e/m5-affiliation.mjs [--headed] [--out <dir>]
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
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm5-affiliation');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-m5-affiliation-')));
const DRIVER = 'demo.driver.e@greenride.test';
const REASON = 'Checked the LJ timetable and fee receipt in person (demo walkthrough)';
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

const banner = (who) => `
  (() => {
    const paint = () => {
      if (!document.body || document.getElementById('e2e-harness-banner')) return;
      const b = document.createElement('div');
      b.id = 'e2e-harness-banner';
      b.textContent = 'TEST HARNESS · ${who} · synthetic accounts · synthetic institute DEMO-INST';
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
async function person(browser, who) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ content: banner(who) });
  return { ctx, page: await ctx.newPage() };
}
async function login(page, loginPath, email) {
  await page.goto(`${WEB}${loginPath}`);
  await page.waitForLoadState('networkidle');
  await waitForHydration(page);
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(/\/(driver|student)\/dashboard/, { timeout: 30_000 });
}
async function adminLogin(page, email) {
  await page.goto(`${WEB}/admin/login`);
  await page.waitForLoadState('networkidle');
  await waitForHydration(page);
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 30_000 });
}
const tokenOf = (page) => page.evaluate(() => localStorage.getItem('accessToken'));
async function api(token, urlPath, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}${urlPath}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

fs.mkdirSync(OUT, { recursive: true });
const started = new Date();
const browser = await chromium.launch({ executablePath, headless: !HEADED });
// Review #44: "passed" needs the scenario to reach its end; a wait that times out records nothing.
let completed = false;
let stoppedBy = null;
try {
  // 1. Driver E tries to save a routine to the main gate.
  const driver = await person(browser, 'Driver E (campus not confirmed)');
  await login(driver.page, '/driver/login', DRIVER);
  const driverToken = await tokenOf(driver.page);
  const meBefore = (await api(driverToken, '/auth/me')).json?.data?.user;
  const driverId = String(meBefore?._id);
  const profileBefore = (await api(driverToken, '/commute/profile')).json?.data;
  record(
    'precondition: fresh demo stack, Driver E has no confirmed campus and no routine',
    (meBefore?.affiliation?.status ?? 'unassigned') === 'unassigned' && !profileBefore?.template,
    `affiliation=${meBefore?.affiliation?.status ?? 'none'} · routine=${profileBefore?.template ? 'yes' : 'none'}`,
  );

  const form = driver.page.locator('form').filter({ has: driver.page.locator('#commute-campus-gate') });
  await form.waitFor({ timeout: 30_000 });
  await driver.page.waitForFunction(
    () => {
      const s = document.querySelector('#commute-campus-gate');
      return !!s && !s.disabled && s.options.length > 1;
    },
    null,
    { timeout: 30_000 },
  );
  // Home: a quick-pick chip (the form's "bapunagar" / "satellite" chip ids have no preset, so they do not show).
  await form.getByRole('button', { name: /^Prahlad Nagar/ }).first().click();
  await form.locator('#commute-campus-gate').selectOption('lj-main-gate');
  // Driver E's vehicle is a one-seat EV scooter (the form's default of 3 seats is refused on its own).
  await form.locator('input[type=number]').first().fill('1');
  const gateLabel = await form.locator('#commute-campus-gate option[value="lj-main-gate"]').textContent();
  const status = driver.page.getByTestId('campus-access-status');
  const statusText = (await status.textContent()).trim();
  record(
    'the form says the campus is not confirmed for this gate',
    /Campus not confirmed yet/.test(statusText) && /needs campus confirmation/.test(gateLabel),
    `${statusText} · option "${gateLabel.trim()}"`,
  );
  await form.getByRole('button', { name: /Save Routine & Auto-Generate Availability/ }).click();
  const pendingCard = driver.page.getByTestId('affiliation-pending-card');
  await pendingCard.waitFor({ timeout: 20_000 });
  await pendingCard.scrollIntoViewIfNeeded();
  await shot(driver.page, '01-driver-routine-refused-waiting-for-reviewer');
  const pendingText = (await pendingCard.textContent()).trim();
  const afterRefusal = (await api(driverToken, '/commute/profile')).json?.data;
  const mePending = (await api(driverToken, '/auth/me')).json?.data?.user;
  record(
    'saving to the gate is refused: waiting card, nothing saved, campus request pending',
    /Waiting for a reviewer/.test(pendingText) && !afterRefusal?.template && mePending?.affiliation?.status === 'pending',
    `${pendingText.slice(0, 140)} · affiliation=${mePending?.affiliation?.status}`,
  );

  // 2. A forged gate id is refused (the server checks every id against its own gate list).
  const vehicleId = await form
    .locator('select')
    .filter({ has: driver.page.locator('option', { hasText: 'EV Scooter E' }) })
    .inputValue();
  const forged = await api(driverToken, '/commute/profile', {
    method: 'POST',
    body: {
      homeAddress: 'Prahlad Nagar Garden, Ahmedabad',
      homeLat: 23.013,
      homeLng: 72.5061,
      collegeAddress: 'LJ Campus Main Gate',
      collegeLat: 22.9975,
      collegeLng: 72.4888,
      collegeGateId: 'lj-forged-gate',
      morningDepartureTime: '08:00',
      eveningReturnTime: '16:30',
      activeDays: [1, 2, 3, 4, 5],
      availableSeats: 1,
      vehicleId,
      maxPickupRadiusMeters: 2000,
      maxRouteDeviationKm: 3,
      preferredPickupAreas: [],
    },
  });
  record('a forged gate id is refused (400 UNKNOWN_GATE)', forged.status === 400 && forged.json?.code === 'UNKNOWN_GATE', `${forged.status} ${forged.json?.code}`);

  // 3. Support Operator: no queue.
  const support = await person(browser, 'Support Operator');
  await adminLogin(support.page, 'demo.support@greenride.test');
  await support.page.goto(`${WEB}/admin/students`);
  await support.page.waitForLoadState('networkidle');
  await support.page.locator('[role=tablist], [role=alert]').first().waitFor({ timeout: 20_000 });
  const supportTabs = await support.page.getByRole('tab', { name: /Exceptions/ }).count();
  await shot(support.page, '02-support-no-exceptions-tab');
  const supportQueue = await api(await tokenOf(support.page), '/admin/exceptions');
  const supportAssign = await api(await tokenOf(support.page), `/admin/users/${driverId}/affiliation`, {
    method: 'PUT',
    body: { campusIds: ['lj-main'], reason: 'Support operator should not be able to do this' },
  });
  record(
    'Support Operator: no Exceptions tab; the queue and the assign action are refused (403)',
    supportTabs === 0 && supportQueue.status === 403 && supportAssign.status === 403,
    `tabs=${supportTabs} · queue ${supportQueue.status} · assign ${supportAssign.status}`,
  );

  // 4. Verification Reviewer confirms the campus in the UI.
  const reviewer = await person(browser, 'Verification Reviewer');
  await adminLogin(reviewer.page, 'demo.reviewer@greenride.test');
  await reviewer.page.goto(`${WEB}/admin/students`);
  await reviewer.page.waitForLoadState('networkidle');
  await reviewer.page.getByRole('tab', { name: /Exceptions/ }).click({ timeout: 20_000 });
  const row = reviewer.page.locator(`[data-testid=exception-row][data-user-id="${driverId}"]`);
  await row.waitFor({ timeout: 20_000 });
  const rowText = (await row.textContent()).replace(/\s+/g, ' ').trim();
  await shot(reviewer.page, '03-reviewer-exceptions-queue');
  record("the reviewer sees Driver E's request in Students → Exceptions", /Asked for LJ Campus Main Gate/.test(rowText), rowText.slice(0, 160));
  await row.getByRole('button', { name: /Assign campus/ }).click();
  const dialog = reviewer.page.getByRole('dialog');
  await dialog.waitFor({ timeout: 10_000 });
  await dialog.locator('#assign-campus').selectOption('lj-main');
  await dialog.locator('#assign-institute').selectOption('DEMO-INST');
  await dialog.locator('#assign-reason').fill(REASON);
  await shot(reviewer.page, '04-reviewer-confirms-campus-with-reason');
  await dialog.getByRole('button', { name: /Confirm campus/ }).click();
  await reviewer.page.getByTestId('exceptions-notice').waitFor({ timeout: 20_000 });
  await row.waitFor({ state: 'detached', timeout: 20_000 });
  await shot(reviewer.page, '05-reviewer-queue-after-decision');
  const detail = await api(await tokenOf(reviewer.page), `/admin/users/${driverId}`);
  const audit = (detail.json?.data?.auditTrail || []).find((h) => h.action === 'AFFILIATION_ASSIGNED');
  record('the decision is saved and in the audit trail; the row leaves the queue', !!audit, audit ? `audit ${audit.action}` : 'no AFFILIATION_ASSIGNED entry');

  // 5. Driver E's open page (no reload) shows the change, then the routine saves.
  await driver.page.getByTestId('campus-access-status').filter({ hasText: 'Campus confirmed' }).waitFor({ timeout: 20_000 });
  await pendingCard.scrollIntoViewIfNeeded();
  const liveText = (await pendingCard.textContent()).replace(/\s+/g, ' ').trim();
  await shot(driver.page, '06-driver-sees-confirmation-live');
  record("Driver E's open page shows the confirmation without a reload", /A reviewer confirmed your campus/.test(liveText), liveText.slice(0, 140));
  await form.getByRole('button', { name: /Save Routine & Auto-Generate Availability/ }).click();
  const upcoming = driver.page.getByText(/Upcoming Generated Commutes \(\d+\)/);
  await upcoming.waitFor({ timeout: 30_000 });
  await upcoming.scrollIntoViewIfNeeded();
  await shot(driver.page, '07-driver-routine-saved-rides-generated');
  const count = Number(/\((\d+)\)/.exec(await upcoming.textContent())?.[1] || 0);
  const saved = (await api(driverToken, '/commute/profile')).json?.data;
  const meAfter = (await api(driverToken, '/auth/me')).json?.data?.user;
  record(
    'the routine saves to the gate and rides are generated',
    count > 0 && !!saved?.template && saved?.profile?.collegeLocation?.gateId === 'lj-main-gate' && meAfter?.affiliation?.status === 'verified' && meAfter?.affiliation?.source === 'admin',
    `${count} upcoming · gateId=${saved?.profile?.collegeLocation?.gateId} · affiliation=${meAfter?.affiliation?.status}/${meAfter?.affiliation?.source}`,
  );

  for (const p of [driver, support, reviewer]) await p.ctx.close();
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
    scenario: 'M5 campus access: refused until a reviewer confirms; reviewer assigns in the UI; driver sees it live',
    commit: COMMIT,
    appCodeDirty: DIRTY,
    startedAt: started.toISOString(),
    finishedAt: new Date().toISOString(),
    environment: { web: WEB, api: API, browser: path.basename(executablePath), headless: !HEADED, stack: 'demo stack (synthetic accounts, synthetic institute DEMO-INST, throwaway DB)' },
    results,
    completed,
    passed: scenarioPassed({ completed, results }),
  };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
  publishEvidence({ passed: summary.passed, out: OUT, trackedOut: TRACKED_OUT, explicitOut: EXPLICIT_OUT });
  console.log(`\n${summary.passed ? 'ALL PASSED' : 'FAILED'} · commit ${COMMIT}${DIRTY ? ' (+uncommitted app changes)' : ''} · ${OUT}`);
}
