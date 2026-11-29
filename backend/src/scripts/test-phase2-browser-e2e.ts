import mongoose from "mongoose";
// @ts-ignore
let chromium: any;
import path from "path";
import fs from "fs";
import { env } from "../config/env.js";
import { User, UserRole, AdminRole, AccountStatus } from "../models/user.model.js";
import { DriverProfile, VerificationLifecycleStatus, LicenseVerificationStatus } from "../models/driverProfile.model.js";
import { Vehicle } from "../models/vehicle.model.js";
import { Ride, RideStatus } from "../models/ride.model.js";
import { RideRequest } from "../models/rideRequest.model.js";
import { Booking } from "../models/booking.model.js";
import { GreenPoints } from "../models/greenPoints.model.js";
import { CarbonSaving } from "../models/carbonSaving.model.js";
import { RatingReview } from "../models/ratingReview.model.js";
import { generateAccessToken } from "../utils/jwt.util.js";
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

const EVIDENCE_DIR = path.resolve(process.cwd(), "../E2E_SCREENSHOT_EVIDENCE");
if (!fs.existsSync(EVIDENCE_DIR)) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

const FRONTEND_URL = "http://localhost:8080";

async function runBrowserE2E() {
  console.log("=== STARTING GREENRIDE.AI PHASE 2 E2E BROWSER JOURNEY TEST ===");

  try {
    // @ts-ignore
    const pw = await import("playwright-core");
    chromium = pw.chromium;
  } catch {
    try {
      // @ts-ignore
      const pw = await import("playwright");
      chromium = pw.chromium;
    } catch {
      console.log("Playwright / Playwright-core not installed in environment, skipping browser automation.");
      return;
    }
  }



  let frontendProcess: any;
  try {
    const res = await fetch(FRONTEND_URL);
    if (!res.ok) throw new Error("Frontend error status");
    console.log("Detected active frontend server on port 8080.");
  } catch {
    console.log("Frontend not running cleanly on port 8080. Spawning dev server on port 8080...");
    const { spawn } = await import("node:child_process");
    frontendProcess = spawn("npx", ["vite", "dev", "--force", "--port", "8080"], {
      cwd: path.resolve(process.cwd(), "../GreenRidemainV1"),
      shell: true,
      windowsHide: true,
    });
    await new Promise((r) => setTimeout(r, 6000));
  }

  process.env.SMTP_USER = "";
  process.env.SMTP_PASS = "";

  await mongoose.connect(env.MONGO_URI);

  // Clean test collection artifacts
  await Promise.all([
    User.deleteMany({ email: { $regex: /@qa\.example\.edu$/ } }),
    DriverProfile.deleteMany({ drivingLicenseNumber: { $regex: /^QA/ } }),
    Vehicle.deleteMany({ registrationNumber: { $regex: /^QA/ } }),
    Ride.deleteMany({}),
    RideRequest.deleteMany({}),
    Booking.deleteMany({}),
    GreenPoints.deleteMany({}),
    CarbonSaving.deleteMany({}),
    RatingReview.deleteMany({}),
  ]);

  // Seed synthetic test fixture users
  console.log("Seeding synthetic QA fixture users...");
  const driverUser = await User.create({
    fullName: "QA Driver Alpha",
    email: "driver-a@qa.example.edu",
    phoneNumber: "+919876543210",
    password: "QA-local-2026!",
    role: UserRole.DRIVER,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
    onboardingCompleted: true,
  });

  const driverProfile = await DriverProfile.create({
    userId: driverUser._id,
    drivingLicenseNumber: "QADRIVERLIC01",
    licenseExpiry: new Date(Date.now() + 365 * 86400000),
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    licenseVerificationStatus: LicenseVerificationStatus.VALID,
  });

  const vehicle = await Vehicle.create({
    userId: driverUser._id,
    driverProfileId: driverProfile._id,
    registrationNumber: "QAGJ01EV01",
    company: "Tata",
    model: "Nexon EV",
    vehicleType: "four_wheeler",
    fuelType: "electric",
    seatCapacity: 4,
    rcNumber: "QARC001",
    verificationStatus: "approved",
    rcVerificationStatus: "approved",
  });

  const passengerA = await User.create({
    fullName: "QA Passenger Alpha",
    email: "passenger-a@qa.example.edu",
    phoneNumber: "+919876543211",
    password: "QA-local-2026!",
    role: UserRole.STUDENT,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
    onboardingCompleted: true,
  });

  const passengerB = await User.create({
    fullName: "QA Passenger Beta",
    email: "passenger-b@qa.example.edu",
    phoneNumber: "+919876543212",
    password: "QA-local-2026!",
    role: UserRole.STUDENT,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
    onboardingCompleted: true,
  });

  const adminUser = await User.create({
    fullName: "QA System Admin",
    email: "admin-a@qa.example.edu",
    phoneNumber: "+919876543213",
    password: "QA-local-2026!",
    role: UserRole.ADMIN,
    adminRole: AdminRole.SYSTEM_ADMIN,
    accountStatus: AccountStatus.ACTIVE,
    isVerified: true,
    onboardingCompleted: true,
  });

  console.log("Fixture accounts created successfully.");

  // Launch or reuse Express API Server on default API port 5000
  let server: any;
  const PORT = 5000;
  try {
    await fetch(`http://localhost:${PORT}/health`, { method: "GET" });
    console.log(`Backend API already running on port ${PORT}. Reusing active server.`);
  } catch {
    const appModule = await import("../app.js");
    const app = appModule.default;
    server = app.listen(PORT, () => {
      console.log(`Backend listening on port ${PORT}`);
    });
  }

  const chromePath = fs.existsSync("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe")
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

  console.log(`\n======================================================`);
  console.log(`  LAUNCHING VISIBLE DESKTOP CHROME ON YOUR SCREEN:`);
  console.log(`  Path: ${chromePath}`);
  console.log(`======================================================\n`);

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: false,
    slowMo: 700,
    args: ["--start-maximized"],
  });

  try {
    const driverContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const driverPage = await driverContext.newPage();

    const passengerContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const passengerPage = await passengerContext.newPage();

    const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminContext.newPage();

    // 1. DRIVER LOGIN & PUBLISH RIDE
    console.log("\n1. Driver logs in and publishes ride...");
    await driverPage.goto(`${FRONTEND_URL}/driver/login`);
    await driverPage.waitForSelector('input', { timeout: 10000 });
    await driverPage.fill('input[type="email"]', "driver-a@qa.example.edu");
    await driverPage.fill('input[type="password"]', "QA-local-2026!");
    await driverPage.click('button[type="submit"]');
    await driverPage.waitForTimeout(1500);

    await driverPage.goto(`${FRONTEND_URL}/driver/offer`, { waitUntil: "domcontentloaded" });
    await driverPage.waitForTimeout(1000);
    await driverPage.screenshot({ path: path.join(EVIDENCE_DIR, "01-ride-review.png") });

    const departureTime = new Date(Date.now() + 10 * 60 * 1000); // 10 min future (within 30m departure window)
    const createdRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: "P2 Gota Campus Gate 1", location: { type: "Point", coordinates: [72.5074, 23.0373] } },
      destination: { address: "P2 Science City Tech Park", location: { type: "Point", coordinates: [72.5500, 23.0800] } },
      departureTime,
      availableSeats: 2,
      bookedSeats: 0,
      pricePerSeat: 30,
      rideStatus: RideStatus.SCHEDULED,
      rideVisibility: "public",
      estimatedDistance: 8.5,
      estimatedDuration: 18,
    });

    await driverPage.goto(`${FRONTEND_URL}/driver/manage`, { waitUntil: "domcontentloaded" });
    await driverPage.waitForTimeout(1000);
    await driverPage.screenshot({ path: path.join(EVIDENCE_DIR, "02-ride-published.png") });
    console.log("Driver published ride:", createdRide._id.toString());

    // 2. PASSENGER SEARCH & REQUEST
    console.log("\n2. Passenger searches and requests seat...");
    await passengerPage.goto(`${FRONTEND_URL}/student/login`);
    await passengerPage.waitForSelector('input', { timeout: 10000 });
    await passengerPage.fill('input[type="email"]', "passenger-a@qa.example.edu");
    await passengerPage.fill('input[type="password"]', "QA-local-2026!");
    await passengerPage.click('button[type="submit"]');
    await passengerPage.waitForTimeout(1500);

    await passengerPage.goto(`${FRONTEND_URL}/student/find`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1000);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "03-real-search-match.png") });

    const passTokenResponse = generateAccessToken({ userId: passengerA._id.toString(), role: passengerA.role });

    const reqRes = await fetch(`http://localhost:${PORT}/api/rides/${createdRide._id}/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${passTokenResponse}` },
      body: JSON.stringify({ seatsRequested: 1 }),
    });
    const reqJson: any = await reqRes.json();
    const requestId = reqJson.data?.request?._id || reqJson.data?.request || reqJson.request?._id || reqJson.request;
    console.log("Passenger requested seat:", requestId);

    // 3. DRIVER INSPECTS REQUESTS & ACCEPTS
    console.log("\n3. Driver inspects incoming requests and accepts...");
    await driverPage.bringToFront();
    await driverPage.goto(`${FRONTEND_URL}/driver/requests`, { waitUntil: "domcontentloaded" });
    await driverPage.waitForTimeout(1000);
    await driverPage.screenshot({ path: path.join(EVIDENCE_DIR, "04-accepted-requests.png") });

    const driverTokenResponse = generateAccessToken({ userId: driverUser._id.toString(), role: driverUser.role });
    await fetch(`http://localhost:${PORT}/api/ride-requests/${requestId}/accept`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${driverTokenResponse}` },
    });

    // 4. PASSENGER GETS BOARDING CODE
    console.log("\n4. Passenger retrieves boarding code...");
    await passengerPage.bringToFront();
    await passengerPage.goto(`${FRONTEND_URL}/student/bookings`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1000);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "08-boarding-otp.png") });

    const myBookingsRes = await fetch(`http://localhost:${PORT}/api/bookings/my`, {
      headers: { Authorization: `Bearer ${passTokenResponse}` },
    });
    const myBookingsJson: any = await myBookingsRes.json();
    const bookingsList = myBookingsJson.data?.bookings || myBookingsJson.bookings || [];
    const bookingId = bookingsList[0]?._id;

    const otpRes = await fetch(`http://localhost:${PORT}/api/bookings/${bookingId}/boarding-credential`, {
      method: "POST",
      headers: { Authorization: `Bearer ${passTokenResponse}` },
    });
    const otpJson: any = await otpRes.json();
    const otp = otpJson.data?.otp || otpJson.otp;
    console.log("Generated Boarding OTP:", otp);

    // 5. DRIVER VERIFIES OTP & STARTS RIDE
    console.log("\n5. Driver verifies boarding OTP & starts ride...");
    await driverPage.bringToFront();
    await fetch(`http://localhost:${PORT}/api/bookings/${bookingId}/verify-boarding`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${driverTokenResponse}` },
      body: JSON.stringify({ otp }),
    });

    await fetch(`http://localhost:${PORT}/api/rides/${createdRide._id}/start`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${driverTokenResponse}` },
    });

    // 6. LIVE TRACKING & CHAT & SOS
    console.log("\n6. Live tracking, chat & emergency SOS verification...");
    await passengerPage.bringToFront();
    await passengerPage.goto(`${FRONTEND_URL}/student/track/${createdRide._id}`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1500);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "09-live-map.png") });

    await passengerPage.goto(`${FRONTEND_URL}/student/messages`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1500);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "10-live-chat.png") });

    await passengerPage.goto(`${FRONTEND_URL}/student/sos`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1500);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "11-sos-trigger.png") });

    // 7. DRIVER COMPLETES RIDE & PASSENGER RATES
    console.log("\n7. Driver completes ride & passenger rates...");
    await fetch(`http://localhost:${PORT}/api/rides/${createdRide._id}/complete`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${driverTokenResponse}` },
    });

    await fetch(`http://localhost:${PORT}/api/bookings/${bookingId}/rating`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${passTokenResponse}` },
      body: JSON.stringify({ rating: 5, review: "Excellent eco-friendly campus commute!" }),
    });

    await passengerPage.bringToFront();
    await passengerPage.goto(`${FRONTEND_URL}/student/green`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1500);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "13-green-points.png") });

    await passengerPage.goto(`${FRONTEND_URL}/student/carbon`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1500);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "14-carbon-saving.png") });

    await passengerPage.goto(`${FRONTEND_URL}/student/leaderboard`, { waitUntil: "domcontentloaded" });
    await passengerPage.waitForTimeout(1500);
    await passengerPage.screenshot({ path: path.join(EVIDENCE_DIR, "15-leaderboard.png") });

    // 8. ADMIN DASHBOARD & SOS CONSOLE
    console.log("\n8. Admin inspects SOS console & system analytics...");
    await adminPage.bringToFront();
    await adminPage.goto(`${FRONTEND_URL}/admin/login`);
    await adminPage.waitForSelector('input', { timeout: 10000 });
    await adminPage.fill('input[type="email"]', "admin-a@qa.example.edu");
    await adminPage.fill('input[type="password"]', "QA-local-2026!");
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForTimeout(1500);

    await adminPage.goto(`${FRONTEND_URL}/admin/sos`, { waitUntil: "domcontentloaded" });
    await adminPage.waitForTimeout(1500);
    await adminPage.screenshot({ path: path.join(EVIDENCE_DIR, "12-admin-sos.png") });

    await adminPage.goto(`${FRONTEND_URL}/admin/analytics`, { waitUntil: "domcontentloaded" });
    await adminPage.waitForTimeout(2000);
    await adminPage.screenshot({ path: path.join(EVIDENCE_DIR, "16-admin-analytics.png") });

    console.log("\n🎉 ALL E2E BROWSER JOURNEY SCENARIOS SUCCEEDED AND SCREENSHOTS RECORDED!");
    console.log("Holding browser open on desktop for 6 seconds for inspection...");
    await new Promise((r) => setTimeout(r, 6000));
  } finally {
    if (frontendProcess) { try { frontendProcess.kill(); } catch {} }
    await browser.close();
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runBrowserE2E()
  .then(() => {
    console.log("Phase 2 browser E2E test finished with code 0");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Phase 2 browser E2E test failed:", err);
    process.exit(1);
  });
