import { chromium } from 'playwright-core';
import path from 'path';
import fs from 'fs';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const executablePath = fs.existsSync(CHROME_PATH) ? CHROME_PATH : EDGE_PATH;
const OUTPUT_DIR = path.resolve('..', 'MOBILE_QA_SCREENSHOTS');
const BASE_URL = 'http://localhost:8080';

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

async function runQA() {
  console.log('Launching browser with:', executablePath);
  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });

  const studentContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await studentContext.newPage();

  // Helper for screenshot
  const shoot = async (name: string) => {
    const file = path.join(OUTPUT_DIR, `${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    console.log(`📸 Saved screenshot: ${name}.png`);
  };

  try {
    // 1. Student Login
    console.log('1. Student Login...');
    await page.goto(`${BASE_URL}/student/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="email"], input[name="email"], #email', 'student.test@ljuniversity.edu.in');
    await page.fill('input[type="password"], input[name="password"], #password', 'TestStudent123!');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);

    // If OTP screen appears or directly dashboard
    if (page.url().includes('otp')) {
      console.log('OTP screen reached, filling 123456');
      const otpInputs = await page.$$('input[autocomplete="one-time-code"], input[type="text"]');
      if (otpInputs.length > 0) {
        await otpInputs[0].fill('123456');
        const verifyBtn = await page.$('button[type="submit"]');
        if (verifyBtn) await verifyBtn.click();
        await page.waitForTimeout(1500);
      }
    }

    // Capture Student Home at 375x812
    await page.goto(`${BASE_URL}/student/dashboard`, { waitUntil: 'networkidle' });
    await shoot('student_home_375x812');

    // 2. Student Find Ride
    console.log('2. Student Find Ride...');
    await page.goto(`${BASE_URL}/student/find`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await shoot('student_find_375x812');

    // Search results simulation or pre-filled
    const searchBtn = await page.$('button:has-text("Search"), button:has-text("Find")');
    if (searchBtn) {
      await searchBtn.click();
      await page.waitForTimeout(1500);
      await shoot('student_results_375x812');
    }

    // Check ride card click
    const rideCard = await page.$('button:has-text("View Details"), div:has-text("₹")');
    if (rideCard) {
      await rideCard.click();
      await page.waitForTimeout(800);
      await shoot('student_ride_detail_375x812');
    }

    // 3. Student Active Track / Live Map
    console.log('3. Student Track / Live Map...');
    // Use demo ride ID or search a ride
    await page.goto(`${BASE_URL}/student/track/demo-active-ride`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await shoot('student_live_map_375x812');

    // 4. Student SOS
    console.log('4. Student SOS...');
    await page.goto(`${BASE_URL}/student/sos`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shoot('student_sos_375x812');

    // 5. Driver Flow
    console.log('5. Driver Flow...');
    const driverContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const driverPage = await driverContext.newPage();
    await driverPage.goto(`${BASE_URL}/driver/login`, { waitUntil: 'networkidle' });
    await driverPage.fill('input[type="email"], input[name="email"], #email', 'driver.test@ljuniversity.edu.in');
    await driverPage.fill('input[type="password"], input[name="password"], #password', 'TestDriver123!');
    await driverPage.click('button[type="submit"]');
    await driverPage.waitForTimeout(1500);

    if (driverPage.url().includes('otp')) {
      const otpInputs = await driverPage.$$('input[autocomplete="one-time-code"], input[type="text"]');
      if (otpInputs.length > 0) {
        await otpInputs[0].fill('123456');
        const verifyBtn = await driverPage.$('button[type="submit"]');
        if (verifyBtn) await verifyBtn.click();
        await driverPage.waitForTimeout(1500);
      }
    }

    await driverPage.goto(`${BASE_URL}/driver/dashboard`, { waitUntil: 'networkidle' });
    const fileDriverHome = path.join(OUTPUT_DIR, 'driver_home_375x812.png');
    await driverPage.screenshot({ path: fileDriverHome });
    console.log('📸 Saved driver_home_375x812.png');

    await driverPage.goto(`${BASE_URL}/driver/today`, { waitUntil: 'networkidle' });
    await driverPage.waitForTimeout(1200);
    const fileDriverToday = path.join(OUTPUT_DIR, 'driver_active_ride_375x812.png');
    await driverPage.screenshot({ path: fileDriverToday });
    console.log('📸 Saved driver_active_ride_375x812.png');

    await driverContext.close();

    // 6. Admin Flow
    console.log('6. Admin Flow...');
    const adminContext = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const adminPage = await adminContext.newPage();
    await adminPage.goto(`${BASE_URL}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('input[type="email"], input[name="email"], #email', 'admin@campus.edu');
    await adminPage.fill('input[type="password"], input[name="password"], #password', 'AdminPassword123!');
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForTimeout(1500);

    await adminPage.goto(`${BASE_URL}/admin/sos`, { waitUntil: 'networkidle' });
    await adminPage.screenshot({ path: path.join(OUTPUT_DIR, 'admin_sos_375x812.png') });
    console.log('📸 Saved admin_sos_375x812.png');

    await adminPage.goto(`${BASE_URL}/admin/drivers`, { waitUntil: 'networkidle' });
    await adminPage.screenshot({ path: path.join(OUTPUT_DIR, 'admin_drivers_375x812.png') });
    console.log('📸 Saved admin_drivers_375x812.png');

    await adminPage.goto(`${BASE_URL}/admin/analytics`, { waitUntil: 'networkidle' });
    await adminPage.screenshot({ path: path.join(OUTPUT_DIR, 'admin_analytics_375x812.png') });
    console.log('📸 Saved admin_analytics_375x812.png');

    await adminContext.close();

    // 7. Responsive Breakpoint Matrix on Student Find Ride
    console.log('7. Testing Responsive Breakpoint Matrix...');
    const breakpoints = [
      { name: '320x568', width: 320, height: 568 },
      { name: '360x800', width: 360, height: 800 },
      { name: '390x844', width: 390, height: 844 },
      { name: '412x915', width: 412, height: 915 },
      { name: '430x932', width: 430, height: 932 },
      { name: '768x1024', width: 768, height: 1024 },
      { name: '1440x900', width: 1440, height: 900 },
      { name: '812x375_landscape', width: 812, height: 375 },
    ];

    for (const bp of breakpoints) {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      await page.goto(`${BASE_URL}/student/find`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      await shoot(`find_${bp.name}`);

      // Check horizontal overflow
      const overflow = await page.evaluate(() => {
        const doc = (globalThis as any).document;
        const win = (globalThis as any).window;
        return doc.documentElement.scrollWidth > win.innerWidth;
      });
      console.log(`Breakpoint ${bp.name} - Horizontal overflow detected: ${overflow}`);
    }

    await studentContext.close();
    console.log('✅ All Phase 8 QA Screenshots captured successfully!');
  } catch (err) {
    console.error('QA script error:', err);
  } finally {
    await browser.close();
  }
}

runQA();
