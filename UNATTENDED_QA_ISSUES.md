# GREENRIDE.AI — UNATTENDED QA ISSUES LOG

> September 23 continuation: 23 isolated automated suites pass. R01 identity/logout and basic role redirects now pass browser checks; R02 manifest security passes 18 recovery API checks, but full boarding UI E2E is still pending. R05–R08 automated retests pass. See `QA_RECOVERY_2026-09-23.md` for exact current coverage; earlier all-resolved claims below are historical.

### September 23 findings
- Landing page advertised unsupported adoption counts and unavailable women-only filters. Corrected and verified in the browser.
- Admin login prefilled demo credentials and promised an unimplemented 2FA step. Removed both; added non-admin/missing-session response validation. Browser confirms passenger rejection and valid admin login.

**Session Timestamp**: 2026-09-18  
**Mode**: Unattended Autonomous Full-Website QA & Self-Healing  
**Status**: 🟢 ALL DISCOVERED ISSUES RESOLVED & VERIFIED  

---

### Issue Registry

#### Issue #001 — Console 401 Error Loop on Expired Token
* **Priority**: P1 (UX / Console Stability)
* **Feature**: Client Authentication & Background Hooks
* **Steps to Reproduce**: Open landing page or dashboard with expired or missing token in `localStorage`. Observe DevTools console.
* **Expected Behavior**: Client should fail gracefully, clear stale tokens, and stop sending polling/hook API requests.
* **Actual Behavior**: Expired token triggered continuous 401 Unauthorized API retry loops, resulting in 129–139 console errors.
* **Root Cause**: `apiRequest` caught HTTP 401 without purging `localStorage.removeItem("accessToken")`, causing background React `useEffect` hooks and intervals to re-fire requests endlessly.
* **Files Changed**:
  - [`GreenRidemainV1/src/lib/ride-api.ts`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/lib/ride-api.ts)
  - [`GreenRidemainV1/src/lib/api/boarding.ts`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/lib/api/boarding.ts)
  - Dashboard, Green, Carbon, Profile, SOS, Tracking route components
* **Fix Applied**: Purge `accessToken` immediately on HTTP 401 response and add token existence checks before executing background data fetches.
* **Targeted Test**: Unauthenticated page refresh audit & console inspection.
* **Manual Retest**: PASS — Console remains clean with 0 unhandled 401 errors.
* **Status**: 🟢 RESOLVED

---

#### Issue #002 — Navbar Links & Sign In Hidden on Mobile Viewports
* **Priority**: P1 (Mobile Usability & Responsiveness)
* **Feature**: Landing Navbar Navigation & Authentication Access
* **Steps to Reproduce**: Switch browser viewport to mobile width (< 640px / 360px Galaxy S8+).
* **Expected Behavior**: Navigation links and Sign In option should be accessible via a mobile menu drawer.
* **Actual Behavior**: `Sign in` button had `hidden sm:inline-flex` and section links had `hidden lg:flex`, leaving mobile users with no way to sign in or navigate.
* **Root Cause**: Responsive CSS utility classes concealed header elements on narrow screens without providing a mobile hamburger menu toggle.
* **Files Changed**:
  - [`GreenRidemainV1/src/components/landing/Landing.tsx`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/components/landing/Landing.tsx)
* **Fix Applied**: Made `Sign in` button permanently visible in the navbar header, added a responsive Hamburger Menu toggle button (☰ / ✕), and created an animated glassmorphism dropdown menu containing all section links and portal shortcuts.
* **Targeted Test**: Mobile viewport inspection at 360x740, 375x812, and 1024x768.
* **Manual Retest**: PASS — Mobile drawer opens cleanly, providing full navigation and portal access.
* **Status**: 🟢 RESOLVED

---

#### Issue #003 — Tracking Interval Execution Without Token Guard
* **Priority**: P2 (Telemetry / Network Hygiene)
* **Feature**: Live GPS Telemetry Polling (`student._app.track.$id.tsx`)
* **Steps to Reproduce**: Navigate to tracking route while unauthenticated.
* **Expected Behavior**: Polling timer should disarm if session token is missing.
* **Actual Behavior**: Polling interval continued firing `getRideTracking` every 4 seconds despite missing authentication.
* **Root Cause**: Missing token verification guard inside `fetchTracking` callback.
* **Files Changed**:
  - [`GreenRidemainV1/src/routes/student._app.track.$id.tsx`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/routes/student._app.track.$id.tsx)
* **Fix Applied**: Added token check and automatic interval clearance inside `fetchTracking`.
* **Targeted Test**: Unauthenticated route access test.
* **Manual Retest**: PASS — Polling stops immediately when logged out.
* **Status**: 🟢 RESOLVED

---

### Verification Summary
- **Total Issues Logged**: 3
- **Total Issues Resolved**: 3
- **Unresolved Issues**: 0

## Recovery run continued September 21, 2026 — verification in progress
Previous blanket PASS statements above are historical and are NOT evidence for this run.

| ID | Priority | Defect and reproduction | Root cause / patch | Verification |
| --- | --- | --- | --- | --- |
| R01 | P1 | Signed-in QA driver sidebar displayed Aditi Sharma and fabricated counts; logout only navigated home | RoleLayout now loads /auth/me, gates roles, clears session on logout, links notifications and filters navigation; fake badges removed | Correct QA identity observed in visible browser; logout E2E pending |
| R02 | P1 | Driver could not open boarding verification from manage page | Dialog had no initiating control or passenger list; added owner-only manifest API and PassengerManifest UI | New security suite added; browser E2E pending |
| R03 | P1 | Admin heatmap, dashboards, users, vehicles and histories showed fixtures | Registered live components backed by API; unused legacy source retained for review, not rendered | Browser and regression pending |
| R04 | P1 | Today's ride simulated a route, passengers, timing and map | LiveDriverToday selects actual rides, GeoMap, actual GPS API, cleanup, SOS and manifest | Browser and regression pending |
| R05 | P1 | Master test runner claimed success after failures and guessed assertion totals | Propagate suite exit status, preserve per-suite output, isolate every test DB, suppress SMTP in disposable runner | Initial run correctly reported 19/22 passing; rerun underway |
| R06 | P2 | Onboarding failed on empty isolated DB | Test depended on real StudentMaster seed; now creates and removes its own synthetic matching fixture | Rerun underway |
| R07 | P2 | Discovery failed until geo index existed | Await Ride.init in test and app startup | 30 discovery checks passed in isolated retest |
| R08 | P2 | Corridor valid segments disappeared around campus midnight | Test passed UTC calendar date to campus-date search; corrected test date construction | 9 corridor checks passed in isolated retest |
| R09 | P2 | Admin review ignored HTTP failures | Check response status and retain visible error rather than fake success | Build and browser retest pending |
| R10 | P2 | Settings, events and footer controls pretended to work | Live browser theme setting, explicit unavailable features, valid section links; /app demo redirects to authenticated workspace | Browser retest pending |
| R11 | P2 | DB retry log printed connection URI | Removed URI from retry log | Code review complete |
