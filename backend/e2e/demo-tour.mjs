/**
 * Guided demo tour for presenting GreenRide AI: plays the main flow in two VISIBLE Chrome windows
 * (rider on the left, driver / Safety Operator on the right) with a visible cursor that moves to every
 * button before it is clicked, readable typing, and a caption for every step. Both windows are
 * recorded and combined side by side into one MP4 you can show if live demoing is not possible.
 *
 * Flow: driver publishes a ride → rider finds and requests it → driver accepts → rider gets a boarding
 * code → driver verifies it → starts the ride → live tracking (SIMULATED GPS, labelled) → completes →
 * rider sees points → rider settings → SOS with honest staged status, acknowledged and resolved by a
 * Safety Operator.
 *
 * Prereqs: demo stack (fresh: restart `npm --prefix backend run demo:stack`) + web on :8085.
 * Run (from backend/): node e2e/demo-tour.mjs [--speed 1] [--out <folder>]
 * Writes <folder>/GreenRide-demo-tour.mp4 (default: ../demo-video/, git-ignored).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { waitForHydration } from './harness-verdict.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const WEB = process.env.DEMO_WEB || 'http://localhost:8085';
const PASSWORD = process.env.DEMO_PASSWORD || 'GreenRideDemo#2026';
const DRIVER = 'demo.driver.b@greenride.test';
const RIDER = 'demo.rider1@greenride.test';
const SAFETY = 'demo.safety@greenride.test';
const SPEED = Number(arg('--speed', '1')) || 1; // 2 = twice as slow
const HEADLESS = process.argv.includes('--headless');
const OUT = path.resolve(arg('--out', path.join(here, '..', '..', 'demo-video')));
const RAW = fs.mkdtempSync(path.join(os.tmpdir(), 'greenride-demo-tour-'));
const SIZE = { width: 940, height: 900 };
const ISCON = { latitude: 23.0273, longitude: 72.5075 };
const executablePath = [
  process.env.E2E_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean).find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found; set E2E_BROWSER.');
const wait = (ms) => new Promise((r) => setTimeout(r, ms * SPEED));

// Visible cursor, click ripple, step caption and a permanent "demo" label, injected into every page.
const OVERLAY = `
(() => {
  const state = JSON.parse(sessionStorage.getItem('__tour') || '{"x":40,"y":40,"caption":"","who":""}');
  const save = () => sessionStorage.setItem('__tour', JSON.stringify(state));
  const ensure = () => {
    if (!document.body) return;
    if (!document.getElementById('tour-cursor')) {
      const c = document.createElement('div');
      c.id = 'tour-cursor';
      c.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      c.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:0;top:0;transition:transform .55s cubic-bezier(.22,1,.36,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))';
      document.body.appendChild(c);
      const cap = document.createElement('div');
      cap.id = 'tour-caption';
      cap.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;left:50%;bottom:14px;transform:translateX(-50%);max-width:92%;background:rgba(6,78,59,.94);color:#fff;font:600 15px/1.35 system-ui,Segoe UI,sans-serif;padding:10px 16px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.25);text-align:center';
      document.body.appendChild(cap);
      const who = document.createElement('div');
      who.id = 'tour-who';
      who.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;right:10px;top:10px;background:#7c2d12;color:#fff;font:700 12px/1.3 system-ui,Segoe UI,sans-serif;padding:5px 10px;border-radius:8px;opacity:.95';
      document.body.appendChild(who);
    }
    const c = document.getElementById('tour-cursor');
    c.style.transform = 'translate(' + (state.x - 4) + 'px,' + (state.y - 3) + 'px)';
    const cap = document.getElementById('tour-caption');
    cap.textContent = state.caption;
    cap.style.display = state.caption ? 'block' : 'none';
    document.getElementById('tour-who').textContent = state.who + ' · synthetic demo account · simulated GPS & email';
  };
  window.__tourMove = (x, y) => { state.x = x; state.y = y; save(); ensure(); };
  window.__tourCaption = (t) => { state.caption = t; save(); ensure(); };
  window.__tourWho = (t) => { state.who = t; save(); ensure(); };
  window.__tourClick = () => {
    const r = document.createElement('div');
    r.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;left:' + (state.x - 18) + 'px;top:' + (state.y - 18) + 'px;width:36px;height:36px;border-radius:50%;border:3px solid #10b981;background:rgba(16,185,129,.25);transition:transform .45s ease-out,opacity .45s ease-out';
    document.body.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = 'scale(1.9)'; r.style.opacity = '0'; });
    setTimeout(() => r.remove(), 600);
  };
  document.addEventListener('DOMContentLoaded', ensure);
  setInterval(ensure, 400);
})();`;

async function person(label, x) {
  const browser = await chromium.launch({
    executablePath,
    headless: HEADLESS,
    args: [`--window-position=${x},0`, `--window-size=${SIZE.width + 20},${SIZE.height + 140}`],
  });
  const ctx = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: path.join(RAW, label), size: SIZE },
    geolocation: ISCON,
    permissions: ['geolocation'],
  });
  await ctx.addInitScript({ content: OVERLAY });
  const page = await ctx.newPage();
  return { browser, ctx, page, label };
}

const say = async (pages, text) => {
  console.log(`> ${text}`);
  for (const p of pages) await p.evaluate((t) => window.__tourCaption?.(t), text).catch(() => undefined);
};
const who = (page, text) => page.evaluate((t) => window.__tourWho?.(t), text).catch(() => undefined);

async function point(page, locator) {
  await locator.waitFor({ state: 'visible', timeout: 45_000 });
  await locator.scrollIntoViewIfNeeded().catch(() => undefined);
  const box = await locator.boundingBox();
  if (box) await page.evaluate(([x, y]) => window.__tourMove?.(x, y), [box.x + box.width / 2, box.y + box.height / 2]);
  await wait(750);
}
async function click(page, locator) {
  await point(page, locator);
  await page.evaluate(() => window.__tourClick?.());
  // A covered or minimised Chrome window stops repainting, so the normal "stable" check can wait
  // forever; fall back to a direct click on the same element.
  await locator.click({ timeout: 15_000 }).catch(() => locator.click({ force: true }));
  await wait(700);
}
async function type(page, locator, text) {
  await click(page, locator);
  await locator.pressSequentially(text, { delay: 55 * SPEED });
  await wait(300);
}
const sidebar = (page, name) => page.locator('aside').getByRole('link', { name, exact: true }).first();

async function signIn(page, loginPath, email, button, landing) {
  await page.goto(`${WEB}${loginPath}`);
  await waitForHydration(page);
  await wait(600);
  await type(page, page.locator('input[type=email]'), email);
  await type(page, page.locator('input[type=password]'), PASSWORD);
  await click(page, page.getByRole('button', { name: button, exact: true }));
  const landed = await page.waitForURL(landing, { timeout: 20_000 }).then(() => true, () => false);
  if (!landed) {
    // Show why (error text on the page) and retry once with the values filled directly.
    const shotPath = path.join(OUT, `signin-problem-${Date.now()}.png`);
    await page.screenshot({ path: shotPath }).catch(() => undefined);
    const alertText = await page.locator('[role=alert]').allTextContents().catch(() => []);
    console.log(`sign-in did not land (${page.url()}); page says: ${alertText.join(' | ') || '(nothing)'}; screenshot ${shotPath}`);
    await waitForHydration(page);
    await page.locator('input[type=email]').fill(email);
    await page.locator('input[type=password]').fill(PASSWORD);
    await click(page, page.getByRole('button', { name: button, exact: true }));
    await page.waitForURL(landing, { timeout: 30_000 });
  }
  await wait(1200);
}

async function chooseMainGate(page, placeholder) {
  await type(page, page.getByPlaceholder(placeholder), 'LJ Campus Main');
  await click(page, page.getByText(/LJ Campus Main Gate, L\.J\. College Road/).first());
}

fs.mkdirSync(OUT, { recursive: true });
const rider = await person('1-rider', 0);
const driver = await person('2-driver', SIZE.width + 20);
const R = rider.page;
const D = driver.page;
const both = [R, D];
let ok = false;
try {
  await R.goto(`${WEB}/login`);
  await D.goto(`${WEB}/driver/login`);
  await who(R, 'RIDER (student)');
  await who(D, 'DRIVER');
  await say(both, 'GreenRide AI — free LJ-only campus carpooling. Left: a student rider. Right: a verified student driver.');
  await wait(3500);

  await say(both, 'Step 1 — The driver signs in.');
  await signIn(D, '/driver/login', DRIVER, 'Sign in', /\/driver\/dashboard/);
  await who(D, 'DRIVER · Demo Driver B');
  await say(both, 'Step 1 — Driver Home: verification status, vehicle, and the ride that needs attention now.');
  await wait(2500);

  await say(both, 'Step 2 — The driver offers a ride: Iscon Cross Roads → LJ Campus Main Gate (free, ₹0).');
  await click(D, sidebar(D, 'Offer Ride'));
  await click(D, D.getByRole('button', { name: 'Iscon Cross Roads' }).first());
  await chooseMainGate(D, /Search destination in Ahmedabad/);
  await click(D, D.getByRole('button', { name: /Publish Ride/ }));
  await D.getByText('Your ride has been published.').waitFor({ timeout: 30_000 });
  await say(both, 'Step 2 — Published. Students searching this route can now see it.');
  await wait(2000);

  await say(both, 'Step 3 — The rider signs in with an LJ email account.');
  await signIn(R, '/student/login', RIDER, 'Sign in', /\/student\/dashboard/);
  await who(R, 'RIDER · Demo Rider One');
  await say(both, 'Step 3 — "Find a Ride": choose pickup and destination, then search.');
  await click(R, sidebar(R, 'Find a Ride'));
  await click(R, R.getByRole('button', { name: 'Iscon Cross Roads' }).first());
  await chooseMainGate(R, /Search destination/);
  await click(R, R.getByRole('button', { name: 'Search Available Rides' }));
  await say(both, "Step 3 — The driver's ride appears. The rider requests a seat with one tap.");
  await click(R, R.getByRole('button', { name: /1-Click Request/ }).first());
  await R.waitForURL(/\/student\/track\//, { timeout: 30_000 });
  await say(both, 'Step 3 — Request sent. The rider waits for the driver to accept.');
  await wait(2000);

  await say(both, 'Step 4 — The driver opens "Ride Requests" and accepts the student.');
  await click(D, sidebar(D, 'Ride Requests'));
  await click(D, D.getByRole('button', { name: 'Accept', exact: true }).first());
  await D.getByText(/Booking confirmed/).first().waitFor({ timeout: 30_000 });
  await wait(1200);

  await say(both, 'Step 5 — Accepted: the rider now has a private 6-digit boarding code.');
  await R.waitForFunction(() => /BOARDING PIN\s*\d{6}/i.test(document.body.innerText), null, { timeout: 60_000 });
  const code = (await R.evaluate(() => document.body.innerText)).match(/BOARDING PIN\s*(\d{6})/i)[1];
  await point(R, R.getByText(/BOARDING PIN/i).first());
  await wait(2500);

  await say(both, "Step 6 — \"Open this ride\": the driver checks the passenger list and enters the rider's code.");
  await click(D, D.getByRole('link', { name: /Open this ride \(boarding, start\)/ }).first());
  await click(D, D.getByRole('button', { name: /Manifest & Details/ }));
  await click(D, D.getByRole('button', { name: 'Verify boarding for Demo Rider One' }));
  await type(D, D.getByLabel('Passenger boarding code'), code);
  await D.getByText(/Demo Rider One\s*(LJ email only|ID verified)?\s*· 1 seats · Boarded/).first().waitFor({ timeout: 30_000 });
  await say(both, 'Step 6 — Verified on board. Only verified passengers earn Green Points.');
  await wait(2000);

  await say(both, 'Step 7 — The driver starts the ride. Location is SIMULATED here (we are indoors) and labelled.');
  await click(D, D.getByRole('button', { name: 'Start Ride Now' }).first());
  await D.getByRole('button', { name: 'Complete Ride' }).first().waitFor({ timeout: 30_000 });
  const route = [
    { latitude: 23.0262, longitude: 72.5069 },
    { latitude: 23.0249, longitude: 72.5061 },
    { latitude: 23.0235, longitude: 72.5052 },
    { latitude: 23.0221, longitude: 72.5043 },
    { latitude: 23.0205, longitude: 72.5033 },
  ];
  let i = 0;
  const mover = setInterval(() => void driver.ctx.setGeolocation(route[i++ % route.length]).catch(() => undefined), 2000);
  try {
    await say(both, "Step 7 — Live tracking: the rider's map follows the driver in real time.");
    await R.waitForFunction(() => /Live location/.test(document.body.innerText), null, { timeout: 60_000 });
    await wait(7000);
  } finally {
    clearInterval(mover);
  }

  await say(both, 'Step 8 — The driver completes the ride; points are credited once, only to the boarded rider.');
  await click(D, D.getByRole('button', { name: 'Complete Ride' }).first());
  await click(D, D.getByRole('button', { name: 'Yes, Complete Ride' }));
  await D.getByText(/boarded passenger\(s\) credited with Green Points/).first().waitFor({ timeout: 30_000 });
  await wait(2500);

  await say(both, 'Step 9 — The rider\'s "My Rides" shows the completed trip; Home shows the Green Points.');
  await click(R, sidebar(R, 'My Rides'));
  await wait(2500);
  await click(R, sidebar(R, 'Home'));
  await wait(3000);

  await say(both, 'Step 10 — Settings are real and saved to the account (emergency contact, notifications).');
  await click(R, sidebar(R, 'Account & Safety'));
  await click(R, R.getByRole('link', { name: /Settings/ }).first());
  await R.locator('#settings-contactName').waitFor({ timeout: 30_000 });
  await type(R, R.locator('#settings-contactName'), 'Synthetic Parent');
  await type(R, R.locator('#settings-contactPhone'), '+91 98765 43210');
  await click(R, R.getByRole('button', { name: 'Save changes' }));
  await R.getByText('All changes saved').waitFor({ timeout: 20_000 });
  await wait(2000);

  await say(both, 'Step 11 — Safety: a Safety Operator (admin role) opens the SOS page.');
  await who(D, 'SAFETY OPERATOR (admin)');
  await D.evaluate(() => localStorage.clear());
  await signIn(D, '/admin/login', SAFETY, 'Continue', /\/admin\/dashboard/);
  await who(D, 'SAFETY OPERATOR (admin)');
  await click(D, sidebar(D, 'SOS'));
  await wait(1500);

  await say(both, 'Step 12 — The rider presses SOS. 112 comes first; the page shows only what really happened.');
  await click(R, R.getByRole('link', { name: /Emergency SOS/ }).first());
  await R.getByText(/GPS active/).first().waitFor({ timeout: 30_000 });
  await click(R, R.getByRole('button', { name: 'Trigger Emergency SOS' }));
  await R.getByText('SOS alert recorded').waitFor({ timeout: 30_000 });
  await R.locator('[data-stage="email"]', { hasText: /simulated/ }).waitFor({ timeout: 30_000 }).catch(() => undefined);
  await point(R, R.locator('[data-stage="received"]'));
  await wait(3500);

  await say(both, 'Step 13 — The Safety Operator sees the alert with its delivery evidence and acknowledges it.');
  await click(D, D.getByRole('button', { name: /Refresh/ }));
  await click(D, D.getByRole('button', { name: /Acknowledge/ }).first());
  await R.locator('[data-stage="ack"][data-state="done"]').waitFor({ timeout: 30_000 });
  await say(both, 'Step 13 — The rider\'s page updates live: "acknowledged".');
  await point(R, R.locator('[data-stage="ack"]'));
  await wait(3000);

  await say(both, 'Step 14 — The operator resolves the alert with a note; the rider sees it straight away.');
  await click(D, D.getByRole('button', { name: /^Resolve$/ }).first());
  await type(D, D.getByPlaceholder(/What did you do\?/), 'Phoned the student (demo); they are safe.');
  await click(D, D.getByRole('button', { name: 'Confirm Resolution' }));
  await R.locator('[data-stage="closed"]').waitFor({ timeout: 30_000 });
  await point(R, R.locator('[data-stage="closed"]'));
  await wait(3000);

  await say(both, 'Done — free LJ carpool: publish → request → accept → boarding code → live tracking → complete → points once, with honest SOS.');
  await wait(5000);
  ok = true;
} catch (err) {
  console.error('Tour stopped:', err?.message || err);
  await say(both, `Tour stopped: ${String(err?.message || err).slice(0, 120)}`).catch(() => undefined);
  await wait(3000);
} finally {
  const riderVideo = R.video();
  const driverVideo = D.video();
  // Closing a context finishes writing its video; wait for it fully (combining earlier cut the
  // end off the 3 Dec recording), then make sure the files have stopped growing.
  await rider.ctx.close();
  await driver.ctx.close();
  await rider.browser.close();
  await driver.browser.close();
  for (const v of [riderVideo, driverVideo]) {
    const file = v ? await v.path() : null;
    if (!file) continue;
    let last = -1;
    for (let t = 0; t < 60; t++) {
      const size = fs.existsSync(file) ? fs.statSync(file).size : 0;
      if (size > 0 && size === last) break;
      last = size;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  const rawRider = riderVideo ? await riderVideo.path() : null;
  const rawDriver = driverVideo ? await driverVideo.path() : null;
  const ffmpeg = (() => {
    try {
      return execSync('where ffmpeg', { encoding: 'utf8' }).split(/\r?\n/)[0].trim();
    } catch {
      return null;
    }
  })();
  const name = ok ? 'GreenRide-demo-tour.mp4' : 'GreenRide-demo-tour-INCOMPLETE.mp4';
  const outFile = path.join(OUT, name);
  if (ffmpeg && rawRider && rawDriver) {
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', rawRider, '-i', rawDriver, '-filter_complex', '[0:v][1:v]hstack=inputs=2[v]', '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-preset', 'veryfast', outFile]);
    console.log(`\nVideo: ${outFile}`);
  } else {
    for (const [src, label] of [[rawRider, 'rider'], [rawDriver, 'driver']]) {
      if (src) fs.copyFileSync(src, path.join(OUT, `GreenRide-demo-tour-${label}.webm`));
    }
    console.log(`\nffmpeg not found; separate recordings copied to ${OUT}`);
  }
  console.log(ok ? 'TOUR COMPLETE' : 'TOUR INCOMPLETE');
  process.exitCode = ok ? 0 : 1;
}
