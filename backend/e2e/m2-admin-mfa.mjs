/**
 * M2 admin two-factor, through the REAL web UI with one isolated browser session per admin role.
 *   1. Verification Reviewer signs in → is sent to two-factor setup (an admin page opened directly
 *      redirects back to setup) → enrols with an authenticator code → reaches the dashboard.
 *   2. Signs in again with a NEW code; then the SAME code again is refused (replay).
 *   3. Support Operator enrols; opens the reviewer in Users → no "Reset two-factor" action (denied).
 *   4. System Admin enrols; resets the reviewer's two-factor with a reason → the reviewer's open
 *      session ends; the reset is in the audit log.
 *
 * Prereqs: demo stack WITH admin two-factor required and the limited admin roles (the default demo
 * has one admin since 9 Dec 2026; this walkthrough also signs in as the reviewer and support accounts)
 *   npm --prefix backend run demo:stack -- --admin-mfa --all-admin-roles        (API on :5055)
 *   npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort
 * Run (from backend/): node e2e/m2-admin-mfa.mjs [--headed] [--out <dir>]
 *
 * The AUTHENTICATOR APP is simulated by this harness: it reads the setup key shown on the page and
 * computes the RFC 6238 code itself (no phone involved). Every page carries a visible harness banner.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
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
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm2-admin-mfa');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), `greenride-m2-admin-mfa-`)));
const REVIEWER = 'demo.reviewer@greenride.test';
const SUPPORT = 'demo.support@greenride.test';
const SYSADMIN = 'demo.sysadmin@greenride.test';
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

// --- simulated authenticator (RFC 6238, SHA-1, 30 s, 6 digits) ---
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32decode(s) {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of s.replace(/\s+/g, '').toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) continue;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
function totp(secret, step) {
  const buf = Buffer.alloc(8);
  buf.writeBigInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
const stepNow = () => Math.floor(Date.now() / 30000);
/** Waits until a time step later than `after` begins, then returns that step's code. */
async function freshCode(secret, after) {
  while (stepNow() <= after) await new Promise((r) => setTimeout(r, 500));
  const step = stepNow();
  return { step, code: totp(secret, step) };
}

const banner = (who) => `
  (() => {
    const paint = () => {
      if (!document.body || document.getElementById('e2e-harness-banner')) return;
      const b = document.createElement('div');
      b.id = 'e2e-harness-banner';
      b.textContent = 'TEST HARNESS · ${who} · SIMULATED AUTHENTICATOR (codes computed by the harness) · synthetic accounts';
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

async function credentials(page, email) {
  await page.goto(`${WEB}/admin/login`);
  await page.waitForLoadState('networkidle');
  await waitForHydration(page);
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: /Continue/ }).click();
}

/** Signs in an un-enrolled admin and completes two-factor setup through the page. */
async function enrol(page, email) {
  await credentials(page, email);
  const key = page.getByTestId('mfa-setup-key');
  await key.waitFor({ timeout: 20_000 });
  const secret = (await key.textContent()).replace(/\s+/g, '');
  await page.getByLabel('I have saved my recovery codes').check();
  const { step, code } = await freshCode(secret, stepNow() - 1);
  await page.locator('#enrol-code').fill(code);
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 20_000 });
  return { secret, lastStep: step };
}

async function api(page, method, urlPath) {
  const token = await page.evaluate(() => localStorage.getItem('accessToken'));
  const res = await fetch(`${API}${urlPath}`, { method, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function openUser(page, email) {
  await page.goto(`${WEB}/admin/users`);
  await page.waitForLoadState('networkidle');
  await page.getByPlaceholder(/Search by name, email/).fill(email);
  await page.getByText(email, { exact: true }).first().click({ timeout: 20_000 });
  await page.getByRole('dialog').waitFor({ timeout: 20_000 });
  await page.waitForLoadState('networkidle');
}

fs.mkdirSync(OUT, { recursive: true });
const started = new Date();
const browser = await chromium.launch({ executablePath, headless: !HEADED });
// Review #44: "passed" needs the scenario to reach its end; a wait that times out records nothing.
let completed = false;
let stoppedBy = null;
try {
  // 1. Reviewer: enrolment is forced; an admin page opened directly sends them back to setup.
  const reviewer = await person(browser, 'Verification Reviewer');
  await credentials(reviewer.page, REVIEWER);
  await reviewer.page.getByTestId('mfa-setup-key').waitFor({ timeout: 20_000 });
  await shot(reviewer.page, '01-reviewer-must-set-up-two-factor');
  await reviewer.page.goto(`${WEB}/admin/dashboard`);
  await reviewer.page.waitForURL(/\/admin\/login\?enrol=1/, { timeout: 20_000 });
  await reviewer.page.getByTestId('mfa-setup-key').waitFor({ timeout: 20_000 });
  record('admin page before enrolment redirects to two-factor setup', true, reviewer.page.url().replace(WEB, ''));
  const blocked = await api(reviewer.page, 'GET', '/admin/users');
  record('API refuses the enrolment-only session', blocked.status === 403 && blocked.json?.code === 'MFA_ENROLLMENT_REQUIRED', `${blocked.status} ${blocked.json?.code}`);

  const secret = (await reviewer.page.getByTestId('mfa-setup-key').textContent()).replace(/\s+/g, '');
  await reviewer.page.getByLabel('I have saved my recovery codes').check();
  let { step: lastStep, code } = await freshCode(secret, stepNow() - 1);
  await reviewer.page.locator('#enrol-code').fill(code);
  await reviewer.page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await reviewer.page.waitForURL(/\/admin\/dashboard/, { timeout: 20_000 });
  await reviewer.page.waitForLoadState('networkidle');
  await shot(reviewer.page, '02-reviewer-enrolled-dashboard');
  record('reviewer enrolled with an authenticator code and reached the dashboard', true);

  // 2. Sign in again with a NEW code, then the same code is refused.
  await reviewer.page.evaluate(() => localStorage.clear());
  await credentials(reviewer.page, REVIEWER);
  await reviewer.page.getByPlaceholder('123456').waitFor({ timeout: 20_000 });
  ({ step: lastStep, code } = await freshCode(secret, lastStep));
  await reviewer.page.getByPlaceholder('123456').fill(code);
  await reviewer.page.getByRole('button', { name: /Verify & Sign In/ }).click();
  await reviewer.page.waitForURL(/\/admin\/dashboard/, { timeout: 20_000 });
  record('sign-in with password + new authenticator code', true, `time step ${lastStep}`);
  const reviewerToken = await reviewer.page.evaluate(() => localStorage.getItem('accessToken'));

  const replay = await person(browser, 'Verification Reviewer (second device)');
  await credentials(replay.page, REVIEWER);
  await replay.page.getByPlaceholder('123456').waitFor({ timeout: 20_000 });
  await replay.page.getByPlaceholder('123456').fill(code);
  await replay.page.getByRole('button', { name: /Verify & Sign In/ }).click();
  const err = replay.page.getByText(/Invalid verification code|This code was already used/);
  await err.waitFor({ timeout: 20_000 });
  await shot(replay.page, '03-same-code-refused');
  record('the same code cannot be used twice', replay.page.url().includes('/admin/login'), (await err.textContent()).trim());
  await replay.ctx.close();

  // 3. Support Operator: no reset action for another admin.
  const support = await person(browser, 'Support Operator');
  await enrol(support.page, SUPPORT);
  await openUser(support.page, REVIEWER);
  const supportSees = await support.page.getByRole('button', { name: 'Reset two-factor' }).count();
  await shot(support.page, '04-support-operator-no-reset');
  record('Support Operator is not offered "Reset two-factor"', supportSees === 0);
  const reviewerId = (await api(support.page, 'GET', `/admin/users?q=${encodeURIComponent(REVIEWER)}`)).json?.data?.users?.[0]?._id;
  const supportApi = await api(support.page, 'POST', `/admin/users/${reviewerId}/mfa/reset`);
  record('…and the API refuses it', supportApi.status === 403, String(supportApi.status));
  await support.ctx.close();

  // 4. System Admin resets the reviewer's two-factor with a reason.
  const sys = await person(browser, 'System Admin');
  await enrol(sys.page, SYSADMIN);
  await openUser(sys.page, REVIEWER);
  await sys.page.getByRole('button', { name: 'Reset two-factor' }).click();
  await sys.page.getByRole('textbox').last().fill('Lost phone; identity confirmed in person (demo)');
  await sys.page.getByRole('button', { name: 'Continue' }).click();
  await sys.page.getByRole('alertdialog').getByRole('button', { name: 'Reset two-factor' }).click();
  await sys.page.getByText('Two-factor reset', { exact: true }).first().waitFor({ timeout: 20_000 });
  await shot(sys.page, '05-system-admin-reset-two-factor');
  record("System Admin reset the reviewer's two-factor with a reason", true);
  const audit = await api(sys.page, 'GET', '/admin/audit-logs?limit=50');
  const logs = audit.json?.data?.logs || [];
  const entry = logs.find((l) => l.action === 'ADMIN_MFA_RESET');
  record('reset is in the audit log with the reason', !!entry && /Lost phone/.test(entry.reason || ''), entry ? `${entry.action} · ${entry.reason}` : `status ${audit.status}`);
  const me = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${reviewerToken}` } });
  record("the reviewer's open session ended", me.status === 401, String(me.status));
  await sys.ctx.close();
  await reviewer.ctx.close();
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
    scenario: 'M2 admin two-factor (enrolment, sign-in, replay refused, role-limited reset)',
    commit: COMMIT,
    appCodeDirty: DIRTY,
    startedAt: started.toISOString(),
    finishedAt: new Date().toISOString(),
    environment: { web: WEB, api: API, browser: path.basename(executablePath), headless: !HEADED, stack: 'demo stack with --admin-mfa (synthetic accounts, throwaway DB)' },
    authenticator: 'SIMULATED by the harness (RFC 6238 from the on-page setup key)',
    results,
    completed,
    passed: scenarioPassed({ completed, results }),
  };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
  publishEvidence({ passed: summary.passed, out: OUT, trackedOut: TRACKED_OUT, explicitOut: EXPLICIT_OUT });
  console.log(`\n${summary.passed ? 'ALL PASSED' : 'FAILED'} · commit ${COMMIT}${DIRTY ? ' (+uncommitted app changes)' : ''} · ${OUT}`);
}

