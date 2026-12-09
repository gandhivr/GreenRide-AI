/**
 * M3 through the REAL web UI, one isolated browser session per person:
 *   1. Rider Two uploads a SYNTHETIC student ID card (generated here, labelled "TEST DOCUMENT - NOT A
 *      REAL ID", carrying fake camera EXIF) on /student/id-upload. Real OCR runs on the server.
 *   2. The file is in private database storage, not on the host disk, re-encoded without EXIF.
 *   3. Verification Reviewer opens Rider Two in Users and views the ID (audited).
 *   4. Support Operator: no documents in the same user view; the heatmap shows a clear "no access"
 *      card; the document URL itself is refused.
 *   5. Safety Operator can open the heatmap.
 *
 * Prereqs: demo stack with the limited admin roles (admin two-factor off). The default demo has one
 * admin since 9 Dec 2026; this walkthrough also signs in as the reviewer, support and safety accounts.
 *   npm --prefix backend run demo:stack -- --all-admin-roles
 *   npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort
 * Run (from backend/): node e2e/m3-documents-rbac.mjs [--headed] [--out <dir>]
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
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
const TRACKED_OUT = path.join(here, '..', '..', 'docs', 'release', 'evidence', 'm3-documents-rbac');
const OUT = path.resolve(EXPLICIT_OUT || fs.mkdtempSync(path.join(os.tmpdir(), `greenride-m3-documents-rbac-`)));
const RIDER = 'demo.rider2@greenride.test';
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
      b.textContent = 'TEST HARNESS · ${who} · synthetic accounts · synthetic ID image (not a real document)';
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
async function api(token, urlPath) {
  const res = await fetch(`${API}${urlPath}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function syntheticIdCard() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600"><rect width="960" height="600" fill="#f1f5f9"/>
    <rect x="20" y="20" width="920" height="560" fill="none" stroke="#0f766e" stroke-width="6"/>
    <text x="60" y="110" font-family="Arial" font-size="44" font-weight="bold" fill="#0f172a">LJ UNIVERSITY (SYNTHETIC)</text>
    <text x="60" y="200" font-family="Arial" font-size="36" fill="#0f172a">Name: Demo Rider Two</text>
    <text x="60" y="260" font-family="Arial" font-size="36" fill="#0f172a">Enrollment: DEMO-R02</text>
    <text x="60" y="520" font-family="Arial" font-size="30" font-weight="bold" fill="#b91c1c">TEST DOCUMENT - NOT A REAL ID</text></svg>`;
  const file = path.join(os.tmpdir(), `gr-synthetic-id-${Date.now()}.jpg`);
  await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).withExif({ IFD0: { Make: 'SyntheticPhone', Model: 'GPS-23.0273N-72.5075E' } }).toFile(file);
  return file;
}

fs.mkdirSync(OUT, { recursive: true });
const started = new Date();
const browser = await chromium.launch({ executablePath, headless: !HEADED });
// Review #44: "passed" needs the scenario to reach its end; a wait that times out records nothing.
let completed = false;
let stoppedBy = null;
try {
  // 1. Rider uploads the synthetic card through the real page.
  const card = await syntheticIdCard();
  const exifBefore = (await sharp(card).metadata()).exif;
  record('synthetic upload carries camera EXIF before upload', !!exifBefore, `${exifBefore?.length || 0} bytes of EXIF`);
  const rider = await person(browser, 'Rider Two (passenger)');
  await rider.page.goto(`${WEB}/student/login`);
  await rider.page.waitForLoadState('networkidle');
  await waitForHydration(rider.page);
  await rider.page.locator('input[type=email]').fill(RIDER);
  await rider.page.locator('input[type=password]').fill(PASSWORD);
  await rider.page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await rider.page.waitForURL(/\/student\/dashboard/, { timeout: 30_000 });
  await rider.page.goto(`${WEB}/student/id-upload`);
  await rider.page.waitForLoadState('networkidle');
  await rider.page.locator('#fullName').fill('Demo Rider Two');
  await rider.page.locator('#enrollment').fill('DEMO-R02');
  await rider.page.locator('input[type=file]').first().setInputFiles(card);
  const submit = rider.page.getByRole('button', { name: /^(Submit ID|Verify & Submit)/ }); // M7 renamed it "Submit ID"
  await rider.page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Submit ID|Verify & Submit/.test(x.textContent || ''));
    return b && !b.disabled;
  }, null, { timeout: 20_000 });
  await submit.click();
  // The page's own result line (server decision): roster match, or sent to a reviewer.
  const outcome = rider.page.getByText(/^(Matched to the student roster\.|Submitted\. A reviewer will check your ID)/).first();
  await outcome.waitFor({ timeout: 180_000 });
  await shot(rider.page, '01-rider-uploaded-synthetic-id');
  const riderToken = await tokenOf(rider.page);
  const me = (await api(riderToken, '/auth/me')).json?.data?.user;
  const ref = String(me?.idCardFront || '');
  const file = new URL(ref, 'http://x').searchParams.get('file');
  record('upload accepted; real OCR ran; outcome recorded', !!file, `studentVerification=${me?.studentVerification?.status} · ${(await outcome.textContent()).trim().slice(0, 90)}`);

  // 2. Not on the host disk.
  const backendDir = path.join(here, '..');
  const tmpLeft = fs.existsSync(path.join(backendDir, 'private_uploads', 'tmp')) ? fs.readdirSync(path.join(backendDir, 'private_uploads', 'tmp')) : [];
  const onDisk = ['private_uploads', 'uploads'].some((d) => fs.existsSync(path.join(backendDir, d, file)));
  record('the ID image is not kept on the host disk (temp folder empty, no copy)', tmpLeft.length === 0 && !onDisk, `tmp files: ${tmpLeft.length}`);

  // 3. Verification Reviewer views it from the user's detail sheet (audited).
  const reviewer = await person(browser, 'Verification Reviewer');
  await adminLogin(reviewer.page, 'demo.reviewer@greenride.test');
  await reviewer.page.goto(`${WEB}/admin/users`);
  await reviewer.page.waitForLoadState('networkidle');
  await reviewer.page.getByPlaceholder(/Search by name, email/).fill(RIDER);
  await reviewer.page.getByText(RIDER, { exact: true }).first().click({ timeout: 20_000 });
  await reviewer.page.getByRole('dialog').waitFor({ timeout: 20_000 });
  await reviewer.page.getByRole('button', { name: /Open Identity card \(front\)/ }).click({ timeout: 20_000 });
  await reviewer.page.getByRole('img', { name: 'Identity card (front)' }).last().waitFor({ timeout: 20_000 });
  await reviewer.page.waitForTimeout(500);
  await shot(reviewer.page, '02-reviewer-views-id-audited');
  const reviewerToken = await tokenOf(reviewer.page);
  const riderId = String(me?._id);
  const served = await fetch(`${API}/documents/serve?file=${file}&subject=${riderId}`, { headers: { Authorization: `Bearer ${reviewerToken}` } });
  const bytes = Buffer.from(await served.arrayBuffer());
  const meta = await sharp(bytes).metadata();
  record('reviewer receives the re-encoded image without EXIF', served.status === 200 && meta.exif === undefined && bytes.length <= 260 * 1024, `${served.status} · ${bytes.length} bytes · exif ${meta.exif ? 'present' : 'none'}`);
  const detail = await api(reviewerToken, `/admin/users/${riderId}`);
  const viewed = (detail.json?.data?.auditTrail || []).some((h) => h.action === 'DOCUMENT_VIEWED');
  record('the view is in the audit trail', viewed);

  // 4. Support Operator: denied, visibly.
  const support = await person(browser, 'Support Operator');
  await adminLogin(support.page, 'demo.support@greenride.test');
  await support.page.goto(`${WEB}/admin/users`);
  await support.page.waitForLoadState('networkidle');
  await support.page.getByPlaceholder(/Search by name, email/).fill(RIDER);
  await support.page.getByText(RIDER, { exact: true }).first().click({ timeout: 20_000 });
  await support.page.getByRole('dialog').waitFor({ timeout: 20_000 });
  await support.page.waitForLoadState('networkidle');
  const docButtons = await support.page.getByRole('button', { name: /Open Identity card/ }).count();
  await shot(support.page, '03-support-user-view-no-documents');
  record('Support Operator sees no identity documents in the user view', docButtons === 0);
  const supportFile = await fetch(`${API}/documents/serve?file=${file}&subject=${riderId}`, { headers: { Authorization: `Bearer ${await tokenOf(support.page)}` } });
  record('…and the document URL is refused', supportFile.status === 404, String(supportFile.status));
  await support.page.goto(`${WEB}/admin/heatmap`);
  await support.page.getByText('Pickup heatmap is for Safety Operators and System Admins').waitFor({ timeout: 20_000 });
  await shot(support.page, '04-support-heatmap-no-access');
  record('Support Operator opening the heatmap sees a clear "no access" card', true);

  // 5. Safety Operator may open the heatmap (cells of ~1 km, sparse cells hidden).
  const safety = await person(browser, 'Safety Operator');
  await adminLogin(safety.page, 'demo.safety@greenride.test');
  await safety.page.goto(`${WEB}/admin/heatmap`);
  await safety.page.getByText('Campus pickup density').waitFor({ timeout: 20_000 });
  await safety.page.waitForLoadState('networkidle');
  await shot(safety.page, '05-safety-heatmap-allowed');
  const heat = await api(await tokenOf(safety.page), '/admin/heatmap');
  record('Safety Operator can open the heatmap', heat.status === 200, `${heat.json?.data?.points?.length ?? 0} cell(s) shown (cells with < 3 rides hidden)`);

  for (const p of [rider, reviewer, support, safety]) await p.ctx.close();
  fs.rmSync(card, { force: true });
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
    scenario: 'M3 private documents + admin permissions (role-specific)',
    commit: COMMIT,
    appCodeDirty: DIRTY,
    startedAt: started.toISOString(),
    finishedAt: new Date().toISOString(),
    environment: { web: WEB, api: API, browser: path.basename(executablePath), headless: !HEADED, stack: 'demo stack (synthetic accounts, throwaway DB)' },
    document: 'SYNTHETIC ID image generated by the harness ("TEST DOCUMENT - NOT A REAL ID")',
    results,
    completed,
    passed: scenarioPassed({ completed, results }),
  };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
  publishEvidence({ passed: summary.passed, out: OUT, trackedOut: TRACKED_OUT, explicitOut: EXPLICIT_OUT });
  console.log(`\n${summary.passed ? 'ALL PASSED' : 'FAILED'} · commit ${COMMIT}${DIRTY ? ' (+uncommitted app changes)' : ''} · ${OUT}`);
}

