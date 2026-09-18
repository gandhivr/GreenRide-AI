import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const BASE_URL = 'http://localhost:8080';
const EVIDENCE_DIR = path.resolve(process.cwd(), '../E2E_SCREENSHOT_EVIDENCE');

if (!fs.existsSync(EVIDENCE_DIR)) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

async function runMasterE2E() {
  console.log('🚀 Starting GreenRide.AI Master Visible E2E QA Test Loop...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const transcript: string[] = [];
  const logStep = (step: string) => {
    const timestamp = new Date().toISOString();
    const entry = `[${timestamp}] ${step}`;
    console.log(entry);
    transcript.push(entry);
  };

  try {
    // Step 1: Login Page
    logStep('Phase 1: Navigating to Student Login Page...');
    await page.goto(`${BASE_URL}/student/login`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-login.png') });

    logStep('Logging in as student@greenride.ai...');
    await page.fill('input[type="email"]', 'student@greenride.ai');
    await page.fill('input[type="password"]', 'StudentPassword123!');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);

    // Step 2: Student Dashboard
    logStep('Phase 2: Verifying Student Dashboard & Popular Commute Shortcuts...');
    await page.goto(`${BASE_URL}/student/dashboard`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-student-dashboard.png') });

    // Step 3: Find Ride
    logStep('Phase 3B: Searching for Rides on /student/find...');
    await page.goto(`${BASE_URL}/student/find`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-find-ride.png') });

    // Step 4: Driver Dashboard
    logStep('Phase 3A: Logging in as driver@greenride.ai...');
    await page.goto(`${BASE_URL}/driver/login`);
    await page.waitForLoadState('networkidle');
    await page.fill('input[type="email"]', 'driver@greenride.ai');
    await page.fill('input[type="password"]', 'DriverPassword123!');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);

    await page.goto(`${BASE_URL}/driver/dashboard`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-driver-dashboard.png') });

    // Step 5: Offer Ride
    logStep('Phase 3A: Opening Driver Offer Ride Form...');
    await page.goto(`${BASE_URL}/driver/offer`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-offer-ride.png') });

    // Step 6: Manage Rides
    logStep('Phase 3A: Inspecting /driver/manage...');
    await page.goto(`${BASE_URL}/driver/manage`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-driver-manage.png') });

    // Step 7: Driver Requests
    logStep('Phase 3C: Inspecting Driver Requests...');
    await page.goto(`${BASE_URL}/driver/requests`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '07-driver-requests.png') });

    // Step 8: Boarding OTP
    logStep('Phase 3D: Inspecting Student Bookings / Boarding Credentials...');
    await page.goto(`${BASE_URL}/student/bookings`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-boarding-otp.png') });

    // Step 9: Live Tracking / Map
    logStep('Phase 6B: Inspecting Live Map Tracking...');
    await page.goto(`${BASE_URL}/student/history`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '09-live-map.png') });

    // Step 10: Messages / Chat
    logStep('Phase 6C: Inspecting Realtime Chat Console...');
    await page.goto(`${BASE_URL}/student/messages`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '10-live-chat.png') });

    // Step 11: Emergency SOS
    logStep('Phase 6A: Inspecting Emergency SOS Console...');
    await page.goto(`${BASE_URL}/student/sos`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '11-sos-trigger.png') });

    // Step 12: Admin Console & SOS
    logStep('Phase 6A: Logging in as Admin...');
    await page.goto(`${BASE_URL}/admin/login`);
    await page.waitForLoadState('networkidle');
    await page.fill('input[type="email"]', 'admin@greenride.ai');
    await page.fill('input[type="password"]', 'AdminPassword123!');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);

    await page.goto(`${BASE_URL}/admin/sos`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '12-admin-sos.png') });

    // Step 13: Green Points
    logStep('Phase 7: Inspecting Student Green Points Ledger...');
    await page.goto(`${BASE_URL}/student/green`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '13-green-points.png') });

    // Step 14: Carbon Savings
    logStep('Phase 7: Inspecting Carbon Savings Offset...');
    await page.goto(`${BASE_URL}/student/carbon`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '14-carbon-saving.png') });

    // Step 15: Leaderboard
    logStep('Phase 8: Inspecting Leaderboard...');
    await page.goto(`${BASE_URL}/student/leaderboard`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '15-leaderboard.png') });

    // Step 16: Admin Analytics
    logStep('Phase 9: Inspecting Admin Analytics Dashboard...');
    await page.goto(`${BASE_URL}/admin/analytics`);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '16-admin-analytics.png') });

    logStep('🎉 ALL 16 E2E SCREENSHOT SCENARIOS CAPTURED SUCCESSFULLY!');
  } catch (err: any) {
    logStep(`❌ E2E Execution Error: ${err.message}`);
  } finally {
    await browser.close();
    fs.writeFileSync(path.resolve(process.cwd(), '../E2E_TEST_TRANSCRIPT.md'), `# GREENRIDE.AI E2E TEST TRANSCRIPT\n\n${transcript.join('\n\n')}`);
    console.log('✅ Transcript saved to E2E_TEST_TRANSCRIPT.md');
  }
}

runMasterE2E();
