# GreenRide AI — Demo script, click by click (synthetic accounts)

Written for the 4 Dec review and kept up to date since. For the Director's presentation on 14 Dec,
the running order, what to say and the fallbacks are in [`DIRECTOR_PRESENTATION.md`](DIRECTOR_PRESENTATION.md).

Everything below runs **locally** against a throwaway database with **clearly synthetic accounts**
(`@greenride.test`, a reserved test domain). No real student data, no real email (alert and code
emails are captured locally and never sent), no production services. The web app is the
development build; this is **not** a signed release and **not** the deployed site.

## 0. What is real and what is simulated — say this at the start

| Item | In this demo |
|---|---|
| Accounts, students, drivers, admins | **Synthetic** (seeded by the demo stack) |
| Database | **Throwaway** local MongoDB, deleted when the stack stops |
| Email (sign-up codes) | **Simulated** — written to the server log / a memory sink; nothing is sent |
| **GPS / location** | **Simulated** unless you are physically moving: see §3. Automated runs paint a red **"TEST HARNESS · SIMULATED GPS (fixed point: Iscon Cross Roads)"** banner on every screen |
| Admin two-factor codes | Real codes from an authenticator app when you demo it (§5b); the automated run **simulates the authenticator** and says so on screen |
| ID card image (if shown) | **Synthetic** card printed "TEST DOCUMENT - NOT A REAL ID" |

## 1. Start the demo stack (clean checkout)

Prerequisites: Node 20+ (verified on 24.16), MongoDB server binary 7+ (`mongod` on PATH, or set
`MONGOD_BINARY`), Chrome or Edge.

```powershell
npm --prefix backend ci
```
```powershell
npm --prefix GreenRidemainV1 ci
```
```powershell
npm --prefix backend run demo:stack
```
(leave running — private replica set on 127.0.0.1:27027, synthetic accounts, API on :5055; it prints
`admin two-factor: optional` — add `-- --admin-mfa` only for the two-factor segment in §5b)
Web app — **use the demo build** (recommended for presenting). Build once (about 40 s; again only
after code changes):
```powershell
npm --prefix GreenRidemainV1 run demo:build
```
then start it (leave running — web app on http://localhost:8085, pointed at the demo API by
`GreenRidemainV1/.env.demo`):
```powershell
npm --prefix GreenRidemainV1 run demo:serve
```
Why: the development server compiles pages on demand, so a page could appear 2–4 s before its form was
live and early typing was cleared. Measured on 3 Dec: with the demo build the sign-in form is live
0.4–0.7 s after opening, and 15/15 sign-ins typed immediately after load succeeded; all four
walkthroughs (M1–M4) pass against it. The development server still works for coding:
`npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort` (then wait 2–3 s after
a page appears before typing).

Note (D7 build guard): a production `npm run build` stops with an error unless `VITE_API_URL` is set
to a public `https` API address (not localhost). `demo:build` is not affected: it builds in demo mode,
for Node, pointed at the local demo API, and must never be deployed.

Stopping `demo:stack` (Ctrl+C) shuts the database down and deletes it; the next start is fresh.

**Rehearsal smoke test (30 minutes before):**
```powershell
node backend/e2e/m1-scheduled-trip.mjs --runs 1 --with-no-show
```
It must end with `passed 1/1`. Then restart `demo:stack` so the audience sees a clean database.

## 1a. The easy demo: one person, with a robot driver

Double-click **`run-demo.bat`** in the project folder. It starts the demo API, the web app and the **demo driver**, and opens
the student sign-in page. You only play the student:

| # | You | What the audience sees |
|---|---|---|
| 1 | Sign in as `demo.rider1@greenride.test` (password in §2) | Student home |
| 2 | **Find a Ride** → pickup chip *Iscon Cross Roads* → destination *LJ Campus Main Gate* → **Search Available Rides** → **1-Click Request** on Demo Driver B | "Waiting for the driver to accept" |
| 3 | Wait about 5 seconds | The robot accepts, the 6-digit **boarding code** appears and the driver comes to the pickup |
| 4 | Type a **wrong** code in the *DEMO DRIVER* window first, then the real one | The wrong code is refused; the real one boards the student |
| 5 | Watch the map (about 2½ minutes) | The car drives the real road route to LJ, with distance and arrival time |
| 6 | — | "Ride completed", Green Points. The robot then publishes the next ride for the next demo |

Say: *"The driver is a robot and its GPS is simulated and sped up; every check (accepting, the boarding code, the points) is
the app's real one."* It only works on this laptop and only with the synthetic accounts.

**On a phone, by USB cable:** `npm --prefix GreenRidemainV1 run android:debug -- --server http://localhost:8085` builds an app
that opens this demo instead of the live site, and prints the `adb` commands to install and connect it.

## 2. Synthetic accounts (password for all: `GreenRideDemo#2026`, demo stack only)

| Role | Email |
|---|---|
| Riders | `demo.rider1@greenride.test`, `demo.rider2@greenride.test` |
| Driver A (1 seat, scooter) | `demo.driver.a@greenride.test` |
| Driver B (3 seats) … Driver E | `demo.driver.b@…` to `demo.driver.e@greenride.test` |
| Admin (the one admin; can do everything) | `demo.sysadmin@greenride.test` |

**One admin (college decision, 9 Dec 2026).** The college keeps a single admin who can do everything,
so the demo stack seeds only this account. The permission code still supports limited admin roles.
Only the automated permission walkthroughs use them, after starting the stack with
`-- --all-admin-roles` (then `demo.reviewer@`, `demo.safety@` and `demo.support@greenride.test` also
exist). They are not part of the college's set-up.

Use **separate browser profiles (or one normal + one InPrivate window) per person** so sign-ins do
not share storage. A laptop and a phone browser on the same Wi-Fi also work if the phone can reach
the laptop (not required).

## 3. Simulated GPS — how to set it for a manual demo (state it out loud)

The driver's live position comes from **the browser's location**. A laptop on Wi-Fi gives an
approximate position that does not move, so for the demo **set the location yourself and say so**:

1. In the **driver's** window press `F12` → `⋮` (More tools) → **Sensors**.
2. **Location → Other…** → latitude `23.0273`, longitude `72.5075` (Iscon Cross Roads). Leave
   DevTools open.
3. Say: *"The driver's position here is simulated on this laptop; on a phone it is the phone's GPS."*
4. During step 9 below, change the Sensors location two or three times toward LJ Main Gate
   (e.g. `23.0290, 72.5235` → `23.0335, 72.5400`) — the rider's map follows within a few seconds.

The automated runs do the same thing (fixed start point, then small moves during tracking) and label
every screenshot with the red harness banner, so evidence can never be mistaken for real GPS.

## 4. Walkthrough (≈5 minutes)

| # | Who | Action | What the audience should see |
|---|---|---|---|
| 1 | Driver | `/driver/login` → sign in as **Driver A** | Dashboard: driver **VERIFIED**, vehicle **approved** |
| 2 | Driver | **Offer Ride** → pickup chip *Iscon Cross Roads* → destination: type `LJ Campus Main`, pick *LJ Campus Main Gate* from the list → keep the default time (≈30 min ahead) → **Publish Ride** | "Your ride has been published." The ride is free (₹0) |
| 3 | Rider | `/student/login` → **Rider One** → sidebar **Find a Ride** → pickup chip *Iscon Cross Roads* → destination *LJ Campus Main Gate* (pick from the list) → **Search Available Rides** | Driver A's ride, 1 seat left |
| 4 | Rider | **1-Click Request (Free)** | Tracking screen: "Waiting for … to accept" |
| 5 | Driver | sidebar **Ride Requests** → **Accept** — the request shows the rider with **LJ email only** or **ID verified** | "Booking confirmed"; the request now has **Open this ride (boarding, start)** |
| 6 | Rider | (same screen) | A 6-digit **boarding code** appears |
| 7 | Driver | **Open this ride (boarding, start)** (or sidebar **My Rides**, or Home → **Open this ride**) → **Manifest & Details** → **Verify boarding for Demo Rider One** → type the rider's code | Passenger row shows **Boarded** |
| 8 | Driver | **Start Ride Now** (browser asks for location → allow; position is the simulated one from §3) | Ride starts; location sharing begins |
| 9 | Rider | (tracking screen) — move the simulated location as in §3 | Live map follows: distance and ETA to the drop |
| 10 | Driver | **Complete Ride** → dialog says only code-verified passengers earn points → **Yes, Complete Ride** | Toast: "1 boarded passenger(s) credited with Green Points." |
| 11 | Rider | **Community / Green points** (or the bell) | Points added **once** for this ride |

**No-show (the boarding code really gates the trip)** — use **Driver B** (3 seats): publish, let
Rider One *and* Rider Two request; accept both (set seats to 2 for the second if asked); verify only
Rider One's code; start and complete. Rider One earns points once; **Rider Two is marked "not on
board", gets no points and a notification saying why**; the completion dialog says "1 of 2
passenger(s) verified on board". Automated: `node backend/e2e/m1-scheduled-trip.mjs --runs 1 --with-no-show`.

## 5. Optional segments (each ≈1–2 minutes; all role-specific, all synthetic)

**5a. Emergency: "Call 112" (SOS removed by college decision, 9 Dec 2026).** There is no SOS in the
app any more: nobody at the college watches for alerts around the clock, so the app does not pretend to.
On the live tracking screen (and the driver's Today screen, the header and Profile) the red **Call 112**
button opens the phone's dialer and sends nothing to GreenRide or the college. Say: *GreenRide connects
verified LJ students; in an emergency, call 112.* (The old SOS can be switched back on with
`SOS_ENABLED=true` on the API and `VITE_SOS_ENABLED=true` on the web build; then
`node backend/e2e/m4-sos-status.mjs` checks it. See `HANDOVER.md` §6b.)

**5b. Admin two-factor (start the stack with `-- --admin-mfa`).** The admin signs in → is sent to
**Set up two-factor sign-in** (setup key + recovery codes) → add the key to an authenticator app →
enter the code → dashboard. Opening any admin page before that sends them back to setup. Signing in
again needs a **new** code; the same code twice is refused. With one admin, nobody else can reset
their two-factor: **a lost phone is recovered with one of the recovery codes shown at setup**, so
they must be kept somewhere safe. Automated (authenticator simulated by the harness; it also checks
the limited roles, so start with `-- --admin-mfa --all-admin-roles`): `node backend/e2e/m2-admin-mfa.mjs`.

**5c. Private documents.** Rider Two → `/student/id-upload` → upload the synthetic card (the
automated run generates one) → "Submitted. A reviewer will check your ID…". The admin → **Users** →
Rider Two → open the ID (the dialog says viewing is recorded in the audit log). The photo is kept
privately in the database (re-encoded, location data removed) and deleted 30 days after the
decision. Automated (it also checks that a limited admin role is refused, so start the stack with
`-- --all-admin-roles`): `node backend/e2e/m3-documents-rbac.mjs`.

**5d. One-tap live commute (M6, ≈3 minutes; merged into `main` as PR #11, on in the demo stack, off on the live site).** Needs three windows (Driver C,
Driver D, Rider One), each with its own simulated location (§3, Sensors → Location → Other…): **Driver C** `23.013, 72.5061`
(Prahlad Nagar Garden area), **Driver D** `23.0273, 72.5075` (Iscon Cross Roads area), **Rider One** `23.0079, 72.4953`
(on the road to the main gate). The demo stack turns live commute on; C and D already have a saved commute to LJ Campus Main
Gate. Say: *"Live offers reach a driver only while GreenRide is open on their device; positions here are simulated."*

| # | Who | Action | What the audience should see |
|---|---|---|---|
| 1 | Driver C, then D | Home → **Live commute** card → choose *Home area (approx.) → LJ Campus Main Gate* → **Go online · to LJ Campus Main Gate** | "Online", "Receiving ride offers", "Online until …". Only an approximate home area is ever shown |
| 2 | Rider One | Home → **Ride now** → *To campus* → **Use my location** → gate *LJ Campus Main Gate* | "2 drivers online within 5 km · 2 can take this route now" (counts only — no names, no positions) |
| 3 | Rider One | **Request ride now** | "Looking for a driver…", "2 drivers can take this route · asking 2 now · round 1 of 2", seconds left |
| 4 | Drivers C and D | (any page) | An offer sheet: pickup *area*, drop, seats, +km / +min, pickup ETA, a 40-second countdown. No passenger name until accepted |
| 5 | Driver C | **Decline** | The rider's request keeps searching; C is never asked again for it |
| 6 | Driver D | **Accept** | D lands on **Today**: the map marks Rider One's pickup on the route ("Demo Rider One (Pickup: …)") and **Manifest & Details** lists it; the rider sees "Your driver is coming", D's first name and vehicle, **Track your ride** and **Call 112** |
| 7 | Rider One → Driver D | **Track your ride** shows the boarding code → D: **Manifest & Details** → **Verify boarding for Demo Rider One** → code | "Boarded" (same boarding check as the scheduled trip) |
| 8 | Driver D | **Start Ride Now** → **Complete Ride** → **Yes, Complete Ride** | "1 boarded passenger(s) credited"; D is offline (the session ended with the ride) |
| 9 | Driver C | Home → **Go offline** | "You are offline" |

Say: *"Whoever accepts first gets the booking — in one database transaction, so two drivers can never both get it. The
rider sees how many drivers can take the route and how many are being asked, never who or where they are."* If no driver can
take the route, the card says so and offers the scheduled search. Automated (same steps, simulated GPS):
`node backend/e2e/m6-live-commute.mjs` — it must end with `passed 1/1`; then restart `demo:stack` for a clean database.
To show the app without live commute, start the stack with `LIVE_COMMUTE_ENABLED=false`: the two cards disappear.

## 6. Evidence on file (`docs/release/evidence/`)

| Folder | What | Result |
|---|---|---|
| `m1/` | scheduled trip ×5 (M1 commit `5647b56`) | 5/5 PASS |
| `m1-no-show/` | trip + no-show, re-run on `abb90a1` (3 Dec, after M7) | PASS |
| `m1-final/` | trip + no-show on the current branch (see HANDOVER §3) | see HANDOVER |
| `m2-admin-mfa/` | admin two-factor per role, re-run on `abb90a1` (3 Dec, after M7) | 10/10 PASS |
| `m3-documents-rbac/` | private documents + permissions per role, re-run on `abb90a1` | 9/9 PASS |
| `m4-sos-status/` | SOS student + Safety Operator, live stages, re-run on `abb90a1` (SOS switched off on 9 Dec; kept as history) | 13/13 PASS |
| `sos-switch-off/` | SOS switched off: API answers 410, no SOS anywhere in the app, "Call 112" instead | see HANDOVER §6b |
| `one-admin/` | one admin who can do everything: the demo seeds only the System Admin | see HANDOVER §6c |
| `m6-live-commute/` | live commute: C and D online → Ride now → offers → C declines → D accepts → board → complete (`acb8f0e`; also once with each location set only once, `fixed-gps-summary.json`) | 2/2 + 1/1 PASS |
| `m6-live-core/`, `m6-lifecycle/`, `m6-reuse/` | M6 failing-first test output | see HANDOVER §6d |

## 7. Known limitations to state during the demo

- Local development build, synthetic data, throwaway database; not the deployed site; **not** a
  signed Android release.
- **One-tap live commute (M6) is the core slice only** (segment 5d; merged into `main`, switched off on the live site by
  `LIVE_COMMUTE_ENABLED` until the pilot): offers reach a driver only while the app is open on their device; the radar map, the admin live-requests view
  and pickups at a second gate are not part of it (HANDOVER §6d "Not done").
- **Android: pending.** A debug APK of this branch was built on 3 Dec (`evidence/m9-android/`), but it
  has not been installed or tested on a phone yet.
- Location in the demo is **simulated** (§3). Real phones use their own GPS.
- Alerts appear while the app is open; there are no push notifications when backgrounded or locked.
- **There is no SOS** (college decision, 9 Dec 2026). The app offers only the phone's own call to 112;
  GreenRide does not monitor emergencies.
- Background jobs (M8) are not part of this demo. Institute/gate affiliation (M5) is built and live; in the demo, Drivers
  A–D are already campus-confirmed (the gate list is provisional until LJ confirms it). The evening departure from the gate
  is built (Go online · from LJ Campus Main Gate, leaving now / in 10–30 min) but not in the automated walkthrough. M7 (real settings, no fabricated groups/claims) is
  done (`2cf3ea4`); saved-ride alerts for manually published rides (F7) are still pending.
