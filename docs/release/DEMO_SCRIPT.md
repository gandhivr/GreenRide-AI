# GreenRide AI — Demo script (M1: scheduled trip, synthetic accounts)

Everything below runs **locally** against a throwaway database with **clearly synthetic accounts**.
No real student data, no real email (all email is a logged simulation), no production services.
The web app is the development build; this is **not** a signed release.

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
(leave running — starts a private replica set on 127.0.0.1:27027, seeds synthetic accounts, API on :5055)
```powershell
npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort
```
(leave running — web app on http://localhost:8085, pointed at the demo API by `GreenRidemainV1/.env.demo`)

Stopping `demo:stack` (Ctrl+C) shuts the database down and deletes it; the next start is fresh.

## 2. Synthetic accounts (password for all: `GreenRideDemo#2026`, demo stack only)

| Role | Email |
|---|---|
| Rider | `demo.rider1@greenride.test`, `demo.rider2@greenride.test` |
| Driver A (1 seat, scooter) | `demo.driver.a@greenride.test` |
| Drivers B–E | `demo.driver.b@…` to `demo.driver.e@greenride.test` |
| System Admin / Reviewer / Safety / Support | `demo.sysadmin@`, `demo.reviewer@`, `demo.safety@`, `demo.support@greenride.test` |

Use **two browser windows that do not share storage** (e.g. a normal window for the driver at
`http://127.0.0.1:8085` and another for the rider at `http://localhost:8085`, or two profiles).

## 3. Walkthrough (≈5 minutes)

| # | Who | Action | What the audience should see |
|---|---|---|---|
| 1 | Driver | `/driver/login` → sign in as Driver A | Dashboard: driver **VERIFIED**, vehicle **approved** |
| 2 | Driver | **Offer Ride** → pickup chip *Iscon Cross Roads* → destination: type `LJ Campus Main`, pick *LJ Campus Main Gate* from the list → keep the default time (≈30 min ahead) → **Publish Ride** | "Your ride has been published." Price is free (₹0) |
| 3 | Rider | `/student/login` → sign in as Rider One → **Find** → pickup chip *Iscon Cross Roads* → destination *LJ Campus Main Gate* (pick from list) → **Search Available Rides** | Driver A's ride, 1 seat left |
| 4 | Rider | **1-Click Request (Free)** | Tracking screen: "Waiting for … to accept" (no live map claims yet) |
| 5 | Driver | **Activity → Incoming requests** → **Accept** | "Booking confirmed" |
| 6 | Rider | (same screen) | A 6-digit **boarding code** appears |
| 7 | Driver | **Today** → **Manifest & Details** → **Verify boarding for Demo Rider One** → type the rider's code | Passenger row shows **Boarded** |
| 8 | Driver | **Start Ride Now** | Ride starts; location sharing begins (browser asks for location permission) |
| 9 | Rider | (tracking screen) | Live map: "Live location", distance and ETA to the drop |
| 10 | Driver | **Complete Ride** → dialog explains only verified passengers earn points → **Yes, Complete Ride** | Toast: "1 boarded passenger(s) credited with Green Points." |
| 11 | Rider | **Community / Green points** (or notifications) | Points added **once** for this ride |

Optional proof of the boarding gate: repeat 1–5, skip step 7, then start and complete — the rider is
marked **not boarded**, gets **no points**, and receives a notification explaining why.

## 4. Automated repeat (same steps, real browser UI)

```powershell
node backend/e2e/m1-scheduled-trip.mjs --runs 5
```
Two isolated browser sessions drive the steps above and record per-step timings, screenshots and a
`summary.json` under `docs/release/evidence/m1/`. Browser geolocation is **emulated by the test
harness** (driver at Iscon Cross Roads) so location sharing can be shown without a moving phone.

## 5. Known limitations to state during the demo

- Local development build and synthetic data; not the deployed site and not a signed Android release.
- Alerts appear while the app is open (no push notifications when backgrounded or locked).
- The one-tap "go online / request now" commute flow is milestone M6 and is **not** part of this demo
  until it has its own passing evidence.
- SOS: the screen now claims only that GreenRide received the alert; staged staff acknowledgement is M4.
