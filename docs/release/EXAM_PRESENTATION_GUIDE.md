# GreenRide AI — University review presentation guide (4 December 2026)

> **For the Director's presentation on 14 Dec, use [`DIRECTOR_PRESENTATION.md`](DIRECTOR_PRESENTATION.md).**
> This guide is the record of the 4 Dec university review.
>
> **9 Dec 2026: SOS was removed by college decision** (`HANDOVER.md` §6b). The app now offers only a
> "Call 112" button that opens the phone's dialer. **The college also keeps one admin who can do
> everything** (`HANDOVER.md` §6c). The SOS and admin parts of this guide were updated; the rest still
> describes the 4 Dec review.

A short, practical guide for presenting GreenRide AI to the examiner. The exact click-by-click demo
steps are in [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md); this guide tells you **what to say, in what order,
and what to do if something goes wrong.** Everything runs locally with synthetic accounts.

## 1. Tonight (about 30 minutes)

1. `git pull` on branch `release/lj-demo-readiness` (or keep this checkout as it is).
2. Do one full rehearsal of §3 below with the demo stack running (DEMO_SCRIPT §1).
3. Open these evidence folders once so you know what is in them (your backup if a live step fails):
   `docs/release/evidence/m1-no-show/`, `m3-documents-rbac/`, `sos-switch-off/`, `m2-admin-mfa/`.
4. **Build the demo version of the web app once** (about 40 s), from the project folder:
   `npm --prefix GreenRidemainV1 run demo:build` → ends with `[demo:build] done … Start it with: npm run demo:serve`.
   Do this again only if the code changes.
5. Charge the laptop; close other heavy apps.

## 2. 30 minutes before the review

1. Start the API: `npm --prefix backend run demo:stack` (fresh database, synthetic accounts).
2. Start the web app (the build from §1 step 4): `npm --prefix GreenRidemainV1 run demo:serve`
   → prints `[demo:serve] demo build of commit … on http://localhost:8085`. It starts in seconds and
   pages open at once (no compiling). If it says "No demo build found", run `demo:build` first.
3. Open http://localhost:8085 in Chrome and check the sign-in page appears.
4. Optional smoke test: `node backend/e2e/m1-scheduled-trip.mjs --runs 1 --with-no-show`
   → must end with `passed 1/1`. Then restart `demo:stack` so the examiner sees a clean database.
5. Open three browser windows (or one normal + two private windows) so the rider, the driver and
   the admin are signed in separately. Password for every demo account: `GreenRideDemo#2026`.

## 3. Where things are (sidebar)

| Who | Sidebar | Use it for |
|---|---|---|
| Driver | **Home** | The ride you need now (in progress, or the soonest one with passengers) → **Open this ride** |
| Driver | **Offer Ride** | Publish a ride |
| Driver | **Ride Requests** | Accept / reject passengers → **Open this ride (boarding, start)** |
| Driver | **My Rides** | All your rides, in progress first then by departure; boarding codes, start, complete |
| Driver | **Ride History** | Past trips |
| Rider | **Find a Ride** | Search and request |
| Rider | **My Rides** | Your requests and bookings → **Live Tracking** (boarding code, map) |
| Rider | **Account & Safety** | Profile, **Settings**, "Emergency: call 112" |

## 3b. Presentation flow (about 12 minutes)

| Min | Part | What to show | What to say |
|---|---|---|---|
| 0–1 | Problem | — | LJ students commute alone from the same areas; GreenRide is a **free**, LJ-only carpool app: drivers offer seats, students request them, safety and verification are built in. |
| 1–2 | Honesty slide | DEMO_SCRIPT §0 table | Synthetic accounts, throwaway database, **simulated GPS and email** in this demo. |
| 2–6 | Core trip | DEMO_SCRIPT §4 steps 1–11 | Driver publishes → rider finds and requests → driver accepts → **6-digit boarding code** → start → live tracking → complete → **Green Points given once**. |
| 6–7 | No-show | DEMO_SCRIPT §4 "No-show" | The boarding code really gates the trip: an un-boarded passenger is marked **no-show** and gets **no points**. |
| 7–8 | Emergency | DEMO_SCRIPT §5a | There is **no SOS**: nobody at the college can watch for alerts around the clock, so the app does not pretend to. The red **Call 112** button opens the phone's dialer; GreenRide is not told. |
| 9–10 | Admin | DEMO_SCRIPT §5c | **One admin who can do everything** (college decision, 9 Dec). The admin opens a student's ID photo, and **every view is audited**; photos are private and deleted 30 days after the decision. |
| 10–11 | Settings & honesty | Student → Account & Safety → **Settings** | Real settings saved to the server (emergency contact, notifications); no fake data on the community page; the ID-review page shows the real status. |
| 11–12 | Quality & next steps | §4 and §7 below | Tests, CI, reviews; what is planned next. |

If time is short, skip the no-show and admin parts; never skip the honesty slide.

## 4. Numbers you can quote (all from this branch, 3 Dec 2026)

- **Backend:** 324 automated tests passed in the full suite, plus 6 new settings tests (M7).
- **Web:** 68 unit tests; type check clean; production build OK.
- **Browser walkthroughs** (real UI, separate sessions per role): SOS 13/13 (before it was switched
  off on 9 Dec), documents and permissions 9/9, scheduled trip with a no-show PASS.
- **GitHub Actions CI:** backend (type check + full test suite), web (type check, tests, lint
  ratchet, build), demo stack from a clean checkout, and Android build with a release guard.
- **Two independent multi-agent code reviews:** 44 + 26 confirmed findings, all fixed, each with a
  test where a test can show it (`docs/release/HANDOVER.md` §9).

## 5. Architecture in one minute

- **Backend:** Node.js + Express + TypeScript, MongoDB (replica set, so bookings use transactions),
  Socket.IO for live updates (tracking, chat), JWT access/refresh tokens.
- **Security:** sign-up codes stored as HMAC hashes; admin two-factor (TOTP, encrypted secrets,
  salted recovery codes); role-based permissions checked on every API and socket action; ID and
  licence photos re-encoded (EXIF/GPS removed) and stored privately in MongoDB (GridFS), deleted
  30 days after the review decision, every view audited.
- **Verification:** OCR (Tesseract) reads the ID card; it is confirmed automatically only when the
  enrolment number **and** name match the LJ roster, otherwise a reviewer decides.
- **Web/mobile:** React 19 + TanStack Start + Vite, Leaflet maps, Capacitor for the Android app.

## 6. Questions the examiner may ask — short answers

- **"Is the GPS real?"** In this demo it is simulated, so the trip can be shown indoors; on a phone
  the browser's real GPS is used. We say so on screen.
- **"What stops a fake student?"** LJ email verification to sign up; ID card checked against the
  roster or by a reviewer; the name is locked once linked to the ID; drivers need verified documents.
- **"Why is there no SOS?"** The college decided to remove it (9 Dec 2026). Nobody can watch for
  alerts around the clock, and an accidental press could lead staff into unnecessary action. The app
  connects verified LJ students; in an emergency the **Call 112** button opens the phone's dialer. The
  SOS code is kept switched off and can be turned back on if the college ever names someone to answer it.
- **"How are points protected from cheating?"** Points are given only to passengers who were verified
  on board with the boarding code, and only once per ride (tested).
- **"Why not one-tap live booking?"** It is designed (M6 blueprint) but not built yet; we only claim
  what has passing tests and evidence.
- **"Is it deployed / on the Play Store?"** Not this version. The branch is on GitHub with CI; an
  Android debug build exists but is not yet tested on a phone.

## 7. What is still pending (say it honestly if asked)

| Item | Status |
|---|---|
| One-tap "go online / ride now" live dispatch (M6) | Designed, not built |
| Campus, gates and institute affiliation (M5) | Designed, not built |
| Background jobs and email retry schedule (M8) | Designed, not built |
| Android app tested on a phone (M9) | Debug APK built, not yet installed/tested |
| Saved-ride alerts for manually published rides (F7) | Pending |
| LJ decisions (data retention period, policies) | Waiting for LJ |

## 8. If something fails during the demo

- **A page is slow the first time:** it is compiling; wait 20–30 s (that is why you warm up in §2).
- **Sign-in seems to do nothing:** reload the page and sign in again. (With the demo build the form is
  live about half a second after the page appears; measured on 3 Dec, 15/15 immediate sign-ins worked.)
- **`demo:serve` says port 8085 is in use:** another copy is already running (for example the development
  server or Claude Code's preview). Close it, or restart the laptop, and start again.
- **Anything else:** open the matching evidence folder and show the screenshots and `summary.json`
  from the automated walkthrough of the same flow (§1 step 3). Restarting `demo:stack` gives a
  clean database in under a minute.
