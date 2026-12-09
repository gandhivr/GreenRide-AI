> **Status note (8 Dec 2026).** This is the team's working plan (rev 2, 1 Dec 2026), copied unchanged from the laptop it was
> written on so everyone has it. It is **not** updated as work lands: the current status is in [`HANDOVER.md`](HANDOVER.md),
> and the detailed designs for the remaining milestones are in [`blueprints/`](blueprints/).
> On `main` at `fcec7fe` (pull request 6, merged 8 Dec): **M0–M4 and M7 done** (M7 leftovers F7, N51, N44 and C10 still open),
> **M9 partly done** (CI, Android debug target, release docs); **M5, M6, M8 and the rest of M9 not started**.
> Section 0 below describes the repository as it was on 1 Dec 2026. Paths: B = `backend/src/`, F = `GreenRidemainV1/src/`.
>
> **College decision (9 Dec 2026): SOS is removed.** The owner decision "Out-of-ride SOS: keep" in §2 no longer applies. Nobody
> at the college can watch for alerts around the clock, so the app shows no SOS and offers only the phone's own call to 112.
> SOS is switched off (`SOS_ENABLED`, `VITE_SOS_ENABLED`; see [`HANDOVER.md`](HANDOVER.md) §6b). Sign-off rows P14, A7 and A8
> and open decision 4 (incident owner, coverage hours, `ADMIN_ALERT_EMAIL`) no longer apply.
>
> **College decision (9 Dec 2026): one admin who can do everything.** The demo seeds only the System Admin; the four-role
> walkthroughs in §3 M3/M7/M9 and the "four admins" seed in M0 now need `demo:stack -- --all-admin-roles`. The permission code
> (row A1) stays and is still tested, but the limited roles are dormant. See [`HANDOVER.md`](HANDOVER.md) §6c.

# GreenRide AI — LJ demo readiness & pilot evaluation plan (rev 2)

## Context
LJ University wants a client demonstration of GreenRide AI (free, LJ-only student carpooling) and an
honest verdict on whether it is ready for a controlled student pilot. The brief asks for a verified
baseline, a ledger of every known issue (D1–D7, F1–F12, S1–S7, C1–C10) checked against code, a
"go online once / request once / ranked offer / first accept books" commute experience built on the
existing services, trust and safety repairs first, and two separate READY/BLOCKED verdicts.
**Rev 2 (owner feedback, 1 Dec 2026):** start M0 with a fresh baseline; the smallest complete trip comes
first; document privacy and admin permissions are in the demo path; affiliation is server-enforced before
live commute; live commute handles evening departure from the gate, same-gate pickups, route-specific counts
and safe reuse of scheduled rides; explicit per-role sign-off table; indefinite retention of extracted
identity data stays an open LJ decision; demo and pilot verdicts stay separate.

## 0. Verified baseline (read-only inspection, 1 Dec 2026)
| Item | Observed | Overview said |
|---|---|---|
| Branch / HEAD | `fix/standalone-sos` @ `50b6930` (committed, pushed) | "uncommitted SOS fix" → **stale** |
| Open PR | gandhivr/GreenRide-AI#5 (SOS) OPEN | not listed |
| `origin/main` | `d124e6c` = PR #4 merged (ADMIN_EMAILS at sign-in; +`admin-bootstrap-login.test.ts`); local `main` 2 behind | `90dc0d6` → **stale** |
| Prompt vs overview | prompt says overview describes `fix/email-http-api` @ `7ada30b`; overview header says `main` @ `90dc0d6` | discrepancy recorded |
| Working tree | `routeTree.gen.ts` LF/CRLF-only drift; `graphify-out/*` modified (other tool); `PROJECT_OVERVIEW_AND_STATUS.md` untracked | preserve, never stage |
| Runtimes | Node 24.16.0, npm 11.13.0, mongod 8.3.7, OpenJDK 21; Android SDK + emulator (adb not on PATH); physical phone available | — |
| Scripts | backend `lint`=`tsc --noEmit`, `test`=`with-test-replica.mjs` (temp replica set, transports blanked), 34 test files; frontend `lint`, `build`, `mobile:sync` | "32 test files" |
| Results @ `50b6930` | backend tsc exit 0 · **204/204 tests pass** (322 s) · frontend eslint > 5 min (no `android/` ignore) | — |
| CI / Android | no `.github/`; Capacitor loads `https://greenride-ai.vercel.app`, cleartext off; only `app-debug.apk` of 5 Nov | C9, D3 confirmed |
| Env names | backend `.env.example`: PORT NODE_ENV MONGO_URI JWT_ACCESS_SECRET JWT_ACCESS_EXPIRATION JWT_REFRESH_SECRET JWT_REFRESH_EXPIRATION CLIENT_URL GEOAPIFY_API_KEY BREVO_API_KEY SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS SMTP_FROM ADMIN_ALERT_EMAIL BOARDING_OTP_SECRET ADMIN_EMAILS ALLOWED_EMAIL_DOMAINS STUDENT_MASTER_SEED_FILE ALLOW_DEMO_SEED EXTRA_ALLOWED_ORIGINS; no frontend example (D7) | — |
| Caution | local `backend/.env` has live SMTP → every local run blanks transports | — |

Evidence labels: **[src]** source file:line · **[test]** automated · **[ui]** browser · **[dev]** phone ·
**[assume]** unverified. Paths: B = `backend/src/`, F = `GreenRidemainV1/src/`.

## 1. Issue ledger
Priority: **P0** before the client demo · **P1** before the pilot · **P2** should · **BL** backlog (reason given).
Milestone numbers refer to §3.

| ID | Verdict + evidence | Impact / role | Pri | Fix or deferral | Verify |
|---|---|---|---|---|---|
| D1 | CONFIRMED local `private_uploads` (B middleware/upload.middleware.ts:6-54); driver docs never leave disk | Docs lost on restart; reviewer can't audit | P0 (privacy path) | Bounded private store (M3) | restart test |
| D2 | CONFIRMED `setInterval` jobs (B server.ts:41-56) | Jobs stop while host sleeps | P1 | Boot catch-up + lease; hosting = owner (M8) | test |
| D3 | CONFIRMED stale debug APK (5 Nov) | Wrong origin/HTTP | P0 if Android demoed | Rebuild debug; signing = owner (M9) | build + phone |
| D4 | UNVERIFIABLE without Render access (B services/email.service.ts:27-61) | OTP mail may fail | P1 | Verified sender + authorized mailbox (owner, M8) | provider id |
| D5 | CONFIRMED in-memory maps (B socket.ts:20-21) | Double jobs if 2 instances | P1 | Mongo lease; document limit (M8) | test |
| D6 | CONFIRMED public OSRM/OSM | Map outage | P2 | Disclose; list without map (M6) | UI |
| D7 | CONFIRMED `localhost:5000` fallback (F lib/ride-api.ts:52,63) | Prod breaks if unset | P1 | `.env.example`; prod build fails if unset (M0) | build |
| F1 | PARTIAL real backend, no fake coords (F routes/student._app.sos.tsx:70-76); copy over-claims (sos.tsx:190-191,337,392-393; track.$id.tsx:444-446; LiveDriverToday.tsx:340-342) | False reassurance | P0 | Staged honest status (M4) | test + UI |
| F2 | CONFIRMED SMS stub; contact unused; email skipped if `ADMIN_ALERT_EMAIL` unset (B services/sos.service.ts:278-281) | No out-of-app alert | P0 copy / P1 delivery | Self-share to contact; SMS = owner (M4) | sandbox |
| F3 | CONFIRMED both reset pages fake (F routes/student.forgot.tsx:18-22; forgot-password.tsx:15-24) | No recovery | P0 | Real flow (M2) | E2E |
| F4 | PARTIAL backend `/auth/settings` exists (B services/auth.service.ts:639-670); UI fake | Lost settings | P0 | Wire (M7) | reload |
| F5 | CONFIRMED fake groups/events/weather (student._app.community.tsx:35-68; dashboard :163) | Fabricated | P0 | Remove (M7) | UI |
| F6 | CONFIRMED never awarded; no UI calls it | Not exposed | BL | Keep hidden (reason: no promise shown) | grep |
| F7 | CONFIRMED alerts only from recurring gen (B services/recurringTemplate.service.ts:241,304) | Manual rides silent | P1 | Manual publish triggers (M7) | test |
| F8 | CONFIRMED no push | Missed offers when backgrounded | P1 if offered | Foreground-only, disclosed; FCM = owner | phone |
| F9 | CONFIRMED `85/70` (B rideBooking.service.ts:394); `98`, `₹30` (F routes/student._app.find.tsx:171,193-198) | Made-up values | P0 | Frontend in M1; backend in M6 | test |
| F10 | CONFIRMED manual-only retry (B routes/notification.routes.ts:20) | Lost mail | P1 | Scheduled job (M8) | test |
| F11 | CONFIRMED demo button + random progress (F routes/student.pending.tsx:24-28,103-107) | Fake | P0 | Remove (M7) | UI |
| F12 | CONFIRMED unused plugins | None | BL | — | — |
| S1 | CONFIRMED self-compare (B services/verification.service.ts:43,71,176-179) + substring name → 100 (:197-219,240-242) | Fake card passes | P0 | Roster-backed only (M2) | tests |
| S2 | CONFIRMED plaintext OTP (B auth.service.ts:90,139,187,339) | DB reader signs in | P0 | Hashed purpose-bound codes (M2) | test |
| S3 | CONFIRMED delete-before-OCR + public URLs (B services/cloudinary.service.ts:23-31) | OCR empty; IDs public | P0 | Remove from ID path (M3) | test |
| S4 | CONFIRMED optional MFA, no UI; plaintext secret, unsalted recovery, no replay check (B services/mfa.service.ts) | Admin takeover | P0 bypass / P1 enforce | M2 | test |
| S5 | CONFIRMED tokens in localStorage | XSS theft | BL | Documented trade-off | — |
| S6 | CONFIRMED one 20/15 min IP bucket incl. refresh; off in dev (B middleware/rateLimiter.ts:3-13) | Campus NAT lockout | P1 | Split limiters (M2) | test |
| S7 | CONFIRMED email OTP alone books; no roster flag | Policy unclear | P1 | Separate state + badge (M2); policy = LJ | test |
| C1 | CONFIRMED 14 legacy redirect pages; link F Landing.tsx:615 | Dead link | P2 | Fix link (M7); delete = BL | UI |
| C2 | CONFIRMED ~18 unused components | Noise | BL | Not this cycle | — |
| C3 | CONFIRMED 2 forgot, 4 login, 3 register routes | Confusing | P1 | One reset flow (M2) | UI |
| C4 | CONFIRMED shadowed start/complete/cancel (B app.ts:77-78) + double commute mount (:89-90) | Divergent trip paths | P1 | Remove dead handlers (M1); mount (M6) | route test |
| C5 | CONFIRMED routeless models | None | BL | — | — |
| C6 | CONFIRMED clutter | None | BL | Leave | — |
| C7 | PARTIAL heatmap unlinked + exact pickups to every admin | Privacy | P0 | Role check + coarsen (M3) | RBAC test |
| C8 | CONFIRMED stale claims (PROJECT_STATUS.md:14,70; GreenRide_AI_Project_Documentation.md:171,336,388) | Misleads | P1 | Banner + fix (M9) | grep |
| C9 | CONFIRMED no CI | Regressions | P1 | Actions workflow (M9; push = owner) | CI |
| C10 | CONFIRMED ~43 aria-labels, 0 aria-live | A11y | P1 | Core flows (M7, M9) | keyboard/axe |

**New findings:**

| ID | Evidence | Impact | Pri | Fix |
|---|---|---|---|---|
| N1 | B auth.service.ts:315-344 + 471-483: reset code accepted by `verifyOtp` → `ACTIVE` + tokens | Suspended users self-reinstate; **admin MFA bypass** | **P0** | M2 |
| N2 | B services/rideExecution.service.ts:383-386 start promotes all CONFIRMED→ONGOING; :568 completes them | Boarding code gates nothing; NO_SHOW unreachable | **P0** | M1 |
| N3 | B services/driverVerification.service.ts:267-281 `/submit` re-verifies revoked driver, grants DRIVER role | Revocation ineffective | **P0** | M2 |
| N4 | B auth.service.ts:605-607 `fullName` editable | Defeats roster match | **P0** | M2 |
| N5 | driverVerification controller :43-47 `PENDING_` licence scores; service :201 random RC; :216-224 name defaults | Auto-verify without evidence | **P0** | M2 |
| N6 | F student.id-upload.tsx:79-101 fake success; F driver.pending.tsx:23-37 defaults VERIFIED; hard-coded identities F driver.student-id.tsx:63-72, driver.license.tsx:67-75, driver.vehicle.tsx:69-80 | False success + personal data | **P0** | M2 |
| N7 | Radar: B ride.service.ts:720-856 (endpoints, driverId, stale GPS, scheduled included, cap unlabelled); B socket.ts:261-295 (city-wide `live_driver_moved` with endpoints; bogus `'private'` check) | Home/route exposure | **P0** | Stop-gap M1; rewrite M6 |
| N8 | B rideBooking.service.ts:283-338,369-375,440-447,540-573,860-864; F components/ride/BookingWorkspace.tsx:268-289 | Broadcast dispatch non-functional and unsafe | **P0** | M6 |
| N9 | B rideBooking.service.ts:605-621 en-route rides can't accept | Live accept impossible | P0 (live) | M6 |
| N10 | Emits before commit (B rideBooking.service.ts:160-172,661-688); duplicate → 500; non-atomic dev fallback | Phantom events | P0 (trip) | M1 |
| N11 | B socket.ts:46-94,303-363 no disconnect on suspend | Revoked user stays live | P1 | M2 |
| N12 | Admin RBAC gaps: heatmap/analytics/student-master any admin (B routes/admin.routes.ts:138-157); exact location + phone to any admin (B services/rideTracking.service.ts:317-320,415-429); `GET /sos/:id` any admin; chat on any historical SOS, can post (B controllers/chat.controller.ts:43-55; socket.ts:142-154,352-358) | PII over-exposure | **P0** | M3 |
| N13 | Roster CSV rejected (upload.middleware.ts:44-51), alias bug (B services/csvImport.service.ts:107), no institute field | No affiliation | P0 for live | M5 |
| N14 | B email.service.ts:91-94 OTP logged; 292-295, 348-351 return `true` unsent | False "sent" | P0 (SOS) | M4, M8 |
| N15 | Admin ID decision never updates User (B controllers/verification.controller.ts:105-109,147-151) | Review no effect | **P0** | M2 |
| N16 | F routes/register.tsx:70 wrong domain hint | Confusion | P1 | M2 |
| N17 | F student._app.track.$id.tsx:129-159 invented GPS; :421 fake call; :402-406 family link needs login | Fabrication | **P0** | M1 |
| N18 | ARAI claim, "CO2 offset", "Spendable Rewards", SOS "24/7"/"100%" tiles | Misleading | **P0** | M7 (tiles M4) |
| N19 | Silent home default (B recurringTemplate.service.ts:529); campus coords B:520 ≠ F RegularCommuteSection.tsx:84-85; server-local TZ; paused never resume | Wrong rides | P1 | M5, M8 |
| N20 | F find.tsx:318-337,398-411 "lj" → LJ coords; :60,125,351 UTC date; :432 local 08:00 | Silent placement at LJ | **P0** | M1 |
| N21 | B rideBooking.service.ts:217 direct request stores ride.source | Wrong pickup shown | P0 (trip) | M1 |
| N22 | B rideExecution.service.ts:195 reversible boarding copy | Comment overstates | P2 | Document |
| N23 | B auth.service.ts:383-384 resend clears lockout | Brute force | P1 | M2 |
| N24 | Orphaned driver vehicles/settings/history pages | Seat/vehicle edit unreachable | P1 | M6/M7 |
| N25 | F eslint.config.js lacks `android/` ignore | Slow lint | P2 | M0 |
| N26 | Audit only with `audit=1` (B controllers/document.controller.ts:71-90) | Unaudited ID views | P0 (privacy path) | M3 |

## 2. Owner decisions
**Decided (owner, 1 Dec 2026):**
- **Document images:** compressed (~250 KB, EXIF stripped), private in the existing MongoDB (GridFS), deleted
  30 days after approve/reject; 100 MB hard cap pauses uploads with a clear message + System Admin alert.
- **Out-of-ride SOS:** keep, with evidence-staged status, "not a 24/7 service" notice, one-tap 112 first.
- **Passenger access default:** LJ-email-verified students can ride; roster/ID verification tracked separately
  and shown as a badge; config can tighten later.
- **Device:** physical Android phone available (plus emulator).

**Open — each is a named pilot blocker until resolved (local work continues):**
1. **Retention of extracted identity data** (licence/RC numbers, expiry, roster link, fingerprint, decisions):
   kept with no automatic deletion for now; period **pending LJ approval**. A configurable purge job ships
   disabled (`IDENTITY_FIELD_RETENTION_DAYS` unset).
2. LJ passenger policy + cross-institute policy (default `any_lj`; options `same_campus`, `same_institute`).
3. Institute → campus → gate mapping data and real gate coordinates (B and F disagree today).
4. Incident owner, coverage hours, campus security number; `ADMIN_ALERT_EMAIL` target.
5. Hosting (always-on vs disclosed sleep); Brevo verified sender + authorized test mailbox.
6. Push (Firebase project). 7. Release keystore + distribution. 8. Extra email domains.
9. Outward actions (merge PR #5, push, CI, deploy, live-DB migration) — asked separately each time.

## 3. Milestones
Branch `release/lj-demo-readiness` from `fix/standalone-sos` with `origin/main` merged locally; nothing pushed
without approval; leave `routeTree.gen.ts` drift, `graphify-out/*` and the untracked overview unstaged.
Every milestone ends with: relevant tests (failing-first for each bug), UI walk, diff + role-boundary review,
re-run of earlier flows if shared state/schema changed, sign-off table update, `docs/release/HANDOVER.md`
checkpoint (changes, evidence, open blockers, next step, rollback). Effort in engineer-days.

**Demo path:** M0 → M1 → M2 → M3 → M4 → M5 (seeded mapping) → M6 → M7 → demo parts of M9.
**Pilot-only additions:** M8, the rest of M9, and the open owner decisions.
**Date priority:** a repeatable M1 walkthrough by **4 Dec 2026**. M0 items M1 doesn't need (Android baseline
build, full admin-role walk) run in the background or right after M1; nothing else starts before M1 is repeatable.

### M0 — Fresh baseline, branch, demo stack (0.5–1 d)
- `git fetch`; create branch; merge `origin/main`; record commit ids.
- Record the **actual test-file count and per-test results** (pass/fail/skip, names of any failures, duration)
  on the merged commit in `docs/release/HANDOVER.md`.
- Fresh baseline on the merged commit, before any code change: backend lint + full tests; frontend lint
  (unbounded, background) and `vite build`; Android `cap sync` + `gradlew assembleDebug`; browser walk as
  passenger, driver and each admin sub-role against the local stack, with the journey table (expected / observed
  / evidence / disposition) and "before" tap/field/permission counts.
- Then: `android` eslint ignore (N25); `GreenRidemainV1/.env.example`; prod build fails without `VITE_API_URL` (D7).
- Demo stack: `backend/src/scripts/demo-stack.mjs` (local replica set, fixed port, data under OS temp, pattern
  from `with-test-replica.mjs`) + `seed-demo.ts` refusing any non-localhost `MONGO_URI` (reuse the
  `script-guard` pattern). Synthetic `*@greenride.test` accounts (reserved TLD; local `ALLOWED_EMAIL_DOMAINS`
  adds it), transports blanked. Seeds: riders, Drivers A–E (Gota / Iskcon / LJ geometry), four admins,
  synthetic document images, seeded institute mapping. `.claude/launch.json` entries for both servers.

### M1 — Smallest complete trip, demonstrable reliably (1.5–2 d)
Flow: driver publishes a scheduled ride (existing form) → passenger finds it → direct request → driver accepts →
boarding code → start → live tracking → complete → points once.
- N2: start leaves un-boarded CONFIRMED; boarding allowed while in progress; complete → NO_SHOW, no points;
  driver Today page wires en-route/arrived. C4: remove shadowed start/complete/cancel handlers.
- N10: after-commit event outbox; duplicate request → 409; booking paths refuse to run without transactions
  outside tests. N21: store the passenger's pickup.
- On-path honesty: N20 (no "lj" → coords, IST date), F9 frontend (no `98`, no `₹30`; free pricing kept),
  N17 (no invented passenger GPS, no fake call toast, no family link that can't open).
- N7 stop-gap: strip `driverId`, endpoints and addresses from radar REST + socket payloads.
- **Accept:** `rides-boarding-gate.test.ts`, `rides-emit-after-commit.test.ts`, radar payload test (all fail on
  today's code); un-boarded passenger ends NO_SHOW with no points.
- **4 Dec demo evidence:** in the real browser UI with synthetic rider + driver accounts (separate sessions):
  publish → find → request → accept → verify boarding code → start → track → complete → points awarded exactly
  once (ledger + balance checked). Run **5 times**; record per-run result, timings, commit and environment, and the
  repeatable steps in `docs/release/HANDOVER.md` + `DEMO_SCRIPT.md`.

### M2 — Identity & account trust (2–3 d)
- N1/S2/N23: purpose-bound (`signup` | `reset`) HMAC-hashed codes, 10 min, 5 attempts, resend keeps lockout;
  `verifyOtp` only for unverified signup and never changes suspended/blocked; reset issues no tokens, bumps
  `tokenVersion`; admin MFA always required at login.
- F3/C3: one reset flow at `/student/forgot`; `/forgot-password` redirects; link on all four logins; no enumeration.
- S1/N15/S7: auto-approval only when OCR enrollment **and** name match a roster record; else manual review.
  `User.studentVerification {status: none|pending|roster_verified|admin_verified|rejected, rosterRecordId,
  reviewedBy, reason, at}`; admin decision writes it; badge for drivers; resubmit from `rejected`.
  Migration: prior admin approvals → `admin_verified`; weak AI approvals → `pending`; history still opens.
- N3/N4/N5/N6/N16: `/submit` state guard; DRIVER role only on VERIFIED; points only from extracted, confirmed
  values; no fabricated numbers or identities; `fullName` locked once roster-linked (admin correction, audited);
  domain hint from config.
- N11: suspend/revoke disconnects `user:<id>` sockets; `send_message` rechecks status.
- S6: login keyed IP+email, OTP/reset per email, refresh separate, larger IP budget.
- S4: admin MFA enrollment page; `ADMIN_MFA_REQUIRED` (on in production) → enroll-only session; System Admin
  resets another admin's MFA with reason (audited); hash recovery codes with salt; TOTP replay check.
- **Accept:** `auth-otp-purpose`, `verification-roster`, `driver-submit-guard`, `admin-mfa` tests; browser reset;
  suspended user cannot regain access by any path.

### M3 — Demo-critical document privacy + admin permissions (2–3 d)
- Documents: `DocumentStore` (GridFS) for passenger ID and driver docs; validate → OCR from temp →
  compress/strip EXIF → store → delete temp (S3 order bug; Cloudinary removed from ID path); every admin read
  role-checked and audited incl. thumbnails (N26); 30-day image retention job; 100 MB cap; legacy missing files →
  `reupload_required` for pending users, "photo not retained (legacy)" for approved; history still opens.
- Admin permissions (N12, C7): capability checks on heatmap (Safety/System, coarsened), analytics,
  student-master, exact `GET /rides/:id/location` (Safety/System), `GET /sos/:id` (Safety/System); SOS chat for
  Safety/System only, while open + 24 h, read-only for System Admin; admin socket joins re-checked; menus filtered
  by the same capability map. Role × action matrix test across UI menu, REST and socket (allowed and denied).
- **Accept:** restart with upload/temp dirs wiped → Reviewer sees the document (audited), Support gets 403;
  RBAC matrix green; a denied action is visible in the UI with a clear message.

### M4 — SOS honesty (1.5–2 d)
- Staged status from separate evidence: received (incident id) → admins notified (notification count + live socket
  push to Safety/System) → email accepted by provider (message id; simulation ≠ sent, N14) → acknowledged by role →
  resolved / false alarm. Student page re-fetches its incident on load and via socket.
- Copy: no "Campus Security Command"/"dispatch"; 112 first; "not a 24/7 service" until LJ names an owner;
  emergency contact via user-initiated share. Admin: incident → affected ride (exact location for Safety);
  remove fake "24/7"/"100%" tiles. `SOS_EMAIL_SINK` sandbox; tests assert no real recipient.
- **Accept:** `sos-status.test.ts` incl. delivery failure then recovery; two-session browser run (student +
  Safety Operator) shows each stage only after its evidence.

### M5 — Campus, gates and server-enforced affiliation (1.5–2 d)
- `B config/campus.ts`: campuses, gates, public meeting points; institute → campus map; served at
  `GET /api/geo/campus`; F reads it (removes the B/F coordinate mismatch, N19).
- StudentMaster gains optional `instituteCode`; roster CSV accepted on its route + alias fix (N13).
  `User.affiliation {instituteCode, campusIds, status: unassigned|pending|verified, source: roster|admin,
  reviewedBy, reason, at}`. Verified only from a roster record with an institute or an admin assignment with
  reason; LJ email or free-text college never establishes it.
- **Enforced on the server** at template save, go-online and offer acceptance: the chosen gate must belong to a
  campus in the driver's verified `campusIds`; otherwise 409 `AFFILIATION_PENDING` with a recoverable pending
  state and a reviewer queue entry. Multiple gates of one campus are valid.
- Passenger eligibility policy `PASSENGER_INSTITUTE_POLICY` (`any_lj` default) enforced in dispatch; LJ decides.
- Reviewer "exceptions" page: ID manual review, driver manual review, affiliation pending, re-upload required.
- Migration: existing users → `unassigned` (roster-linked with institute → `verified`); existing templates whose
  gate isn't permitted → `needsAffiliationReview` (not deleted); old rides and bookings untouched and still open.
- **Accept:** `affiliation-enforcement.test.ts` (pending driver cannot save gate or go online; admin assignment
  unlocks; forged gateId in API rejected); reviewer assigns in UI and driver sees the change.

### M6 — Live commute: go online once, request once, ranked offers (7–10 d)
Base design from the dispatch review: separate `CommuteSession` (not on Ride), offers embedded in `RideRequest`
(`mode: direct|broadcast|live`, `dispatchRound`, `closeReason`, `offers[]`), single-transaction accept with
conditional updates and after-commit events, sweeper every 10 s, limits in `B config/liveCommute.ts`
(session 90 min, max 120; heartbeat 20 s, stale 60 s, end 300 s; pickup offset ≤ 1 km; drop ≤ 1.5 km; detour
≤ 2 km and ≤ 8 min; pickup ETA ≤ 15 min; offers 40 s × 3 per round × 2 rounds; request 150 s), no composite
score shown, `LIVE_COMMUTE_ENABLED` flag. Revisions required before implementation:

**6a Both directions incl. evening departure from the gate.**
- `to_campus`: origin = private home area (~500 m snapped) or public meeting point → destination = chosen gate.
  `from_campus`: origin = chosen departure gate → destination = home area / meeting point.
- Driver card: "Go online · LJ Main Gate → Home · 1 seat · leaving in 10 min" with reverse button; evening
  sessions take `departAt` (now … +30 min).
- Session `phase: waiting_at_origin | moving | arrived`. While `waiting_at_origin` the position is the declared
  public gate (not reported as GPS; radar shows "Departing LJ Main Gate ~10 min", no marker); GPS not required
  indoors. Switches to `moving` when GPS is > 250 m from the gate or at `departAt` + 10 min; `moving` needs
  fresh GPS to stay eligible.
- **Arrival is evaluated only at the destination** (to_campus: within 250 m of the gate; from_campus: within
  300 m of the home area or remaining route < 300 m) — never at the origin gate.
- Direction suggestion only when evidence is adequate (time of day vs saved schedule + current location near one
  endpoint); otherwise one explicit choice, remembered for that trip.

**6b Same-gate and campus pickups.**
- A pickup at the driver's own origin gate (same meeting-point id or within 150 m) is eligible while the session
  is `waiting_at_origin` or progress < 250 m; afterwards normal "ahead by ≥ 300 m" applies.
- A pickup at another gate of the same campus is eligible if the gate-to-gate leg (campus config) keeps detour
  within limits. Gate → gate and gate → same campus trips are rejected as too short (walkable).
- Passengers choose their gate explicitly; never inferred from email or name.

**6c Server-enforced affiliation in dispatch.** Hard gates add: driver affiliation verified for the session's
gate (rechecked at accept) and passenger policy (`PASSENGER_INSTITUTE_POLICY`).

**6d Route-specific driver counts.**
- `POST /api/ride-requests/live/preview {pickup, destination, seats}` → `{nearbyOnline, eligibleForRoute,
  scopeKm, capped, computedAt}`: distinct drivers with fresh availability and capacity within the labelled scope,
  then those that pass every hard gate for this route. No IDs or positions. Valid pickup required;
  rate-limited (12/min/user) to stop probing.
- UI: "4 drivers online within 5 km · 2 can take this route now" (+ "showing up to 20" when capped).
  Radar markers remain coarse cells from fresh sessions only; accessible list view without the map.

**6d′ Eligible vs contacted, per round.** The request stores `eligibleCount` (every driver passing all hard
gates at dispatch time) separately from `rounds[{round, contactedDriverCount, offerIds, startedAt}]`
(≤ 3 per round, ranked, never the same driver twice, never an ineligible one). Passenger sees
"2 drivers can take this route · asking 2 now"; preview, request state and admin view use the same split.
Tests assert eligible ⊇ contacted, per-round cap, no repeat contact, and that round 2 rechecks eligibility.

**6e Safe reuse of scheduled or ongoing rides (go-online decision table).**
Before any reuse, **route and stop compatibility is verified**: both endpoints within 500 m of the commute's
endpoints (or a gate of the same permitted campus within detour limits); same direction; the ride's
intermediate stops, in order, project onto the session route; every existing booking's pickup and drop lies on
that route in pickup-before-drop order; for an ongoing/en-route ride, every un-boarded pickup is still ahead of the
driver's current progress. Any failure → 409 `ROUTE_INCOMPATIBLE` with the reason; the ride is left untouched.
| Situation | Behaviour |
|---|---|
| Same-direction ride (both endpoints ≤ 500 m), departs within [−120, +30] min, same vehicle, public, not women-only | Reuse; departure, route, bookings and pending direct requests unchanged; seats offered ≤ remaining |
| That ride has confirmed bookings and departs > 15 min later | Confirm first ("2 passengers booked for 08:15 — go online for this ride now?"); passengers notified driver is on the way |
| Ride already en-route/arrived/ongoing | Reuse (same trip) |
| Today's generated occurrence with no bookings/requests within 4 h | Reuse and move departure to now / `departAt` |
| Ride is women-only / non-public / different vehicle with bookings | 409 with reason; driver edits or continues without live offers |
| A booked ride conflicts within 3 h | 409 `SCHEDULED_RIDE_CONFLICT`; schedule untouched |
| Two candidates | Return both; driver picks once |
| Go offline / session expires on a reused ride | Ride stays as published; only rides created by the session with no bookings are cancelled |
| New ride created live | Sets template + occurrence fields so the generator never duplicates it |

**6f Dispatch and booking correctness** — accept/decline/expansion/cancel exactly as the review design
(per-driver decline, compare-and-swap expansion, idempotent replay returns the same booking, passenger never
booked twice on a reused ride). Legacy broadcast fixes (N8): direction+time pairing, cap 6, eligible-only,
own `rideId`, expiry, passenger cancel, drivers list offers, no `85/70`. Rewrite the two
`rides-broadcast.test.ts` cases that encode the old bug. No `matchAndNotifyAlerts` for live rides.

**6g Lifecycle:** seat-full → off radar, offers withdrawn; suspension / vehicle revocation → session ended,
bookings, SOS and tracking kept; GPS loss → excluded, driver told; app closed → excluded after 60 s, ended after
300 s; restart/reconnect → clients re-fetch `GET /commute/live` / `GET /ride-requests/live/current`.

**6h UI:** driver `GoOnlineCard` + `LiveOfferSheet` (pickup area, drop area, +km/+min, seats, Accept/Decline,
countdown, one gentle cue) + vehicles page linked; passenger "Ride now" (pickup chip from fresh GPS or saved
meeting point, pin/landmark/gate picker when denied, destination chips, seats default 1, one "Request ride",
searching / accepted / no-match + scheduled fallback / cancelled / expired).

**6i Migration:** expire stale BROADCASTING requests; flag templates with the old default home; `createIndexes`
only. Ride and Booking documents untouched.

**Accept (failing-first):** the 23 review cases + evening `from_campus` session with same-gate pickup before
departure; arrival not triggered at origin gate; pickup at second gate within detour; gate→gate rejected;
**eligible and contacted counted separately** — preview `eligibleForRoute` equals the eligible set at dispatch
(not the recipients), each round contacts ≤ 3 drivers, contacted ⊆ eligible, no repeat contact, no IDs in any
count payload; reuse table rows (bookings kept, offline doesn't cancel, women-only 409, no duplicate generation);
**reuse test with two rides sharing endpoints but different intermediate stops** — only the stop-compatible ride
is reused, the other is rejected `ROUTE_INCOMPATIBLE` and left untouched; ongoing-ride reuse refused when an
un-boarded pickup is already behind the driver; affiliation rechecked at accept. Socket tests with
`socket.io-client`. The one-tap live-dispatch feature is reported as working only once these M6 tests and its
own browser/phone evidence pass.

### M7 — Visible-feature honesty & settings (1–1.5 d)
Wire both settings pages (F4); remove fake groups/events/weather, pending demo button, misleading wording
(F5, F11, N18); manual rides trigger saved-ride alerts (F7); Landing `/app` link (C1); a11y on auth errors,
offer sheet and request status (C10).

### M8 — Jobs & operations (1–1.5 d, pilot path)
Boot catch-up for expiry, recurring generation (IST), sweeper, outbox retry (F10) and retention under a Mongo
lease (D2/D5); readiness shows last run per job; paused templates resume when eligible; Brevo sender + authorized
mailbox test when the owner provides one (D4); document the single-instance pilot limit.

### M9 — Release verification, Android, CI, handover (2–3 d)
- Full backend suite; frontend lint + build; GitHub Actions workflow committed locally (push on approval).
- `playwright-core` multi-context E2E (rider, Drivers A–E, four admins): release scenario, simultaneous accepts,
  two riders/one seat, GPS denied, evening reversal from the gate, offline/full disappearance with trip kept,
  denied admin actions, sandbox SOS failure → recovery; timings recorded.
- Android debug build via `cap sync` + `gradlew assembleDebug`, debug-only `CAP_SERVER_URL` to the LAN demo stack
  (cleartext only in debug), installed on the physical phone: background, kill/restart, GPS off, airplane mode,
  back navigation, touch targets. Always reported as a debug build.
- Docs in `docs/release/`: HANDOVER, DEMO_SCRIPT, ISSUE_LEDGER, SIGNOFF, DEPLOY_CHECKLIST (variable names only),
  ROLLBACK; refresh `PROJECT_OVERVIEW_AND_STATUS.md`; banner stale docs (C8).

**Total:** ~20–29 engineer-days.

## 4. Feature sign-off table
Status starts "Not started"; each row needs the listed evidence before it is signed. Demo sign-off: owner.
Pilot sign-off: LJ. Baseline is from today's inspection.

**Passenger**
| # | Feature | Baseline | Acceptance check | Evidence | Demo | Pilot |
|---|---|---|---|---|---|---|
| P1 | Domain signup, OTP, resend | Works; plaintext codes | Hashed codes, lockout kept on resend | test+ui | ✓ | ✓ |
| P2 | Sign-in, stay signed in | Works | Refresh rotation; suspended denied | test | ✓ | ✓ |
| P3 | Password reset (both entries) | Fake | Code → new password → old sessions revoked | test+ui | ✓ | ✓ |
| P4 | Pending/suspended access | Self-reactivation (N1) | No path back without admin | test | ✓ | ✓ |
| P5 | ID verification + badge | Weak; fake on error | Roster-backed or admin; reason on reject | test+ui | ✓ | ✓ |
| P6 | Pickup (GPS / meeting point / pin) | "lj" → LJ coords | Never fabricated; denied-GPS path | ui+dev | ✓ | ✓ |
| P7 | Destination shortcut, seats, one "Request ride" | Absent | ≤ 2 taps returning user | ui (counted) | ✓ | ✓ |
| P8 | Scheduled search + direct request | Works; fake 98/₹30, UTC date | Real data only, IST | test+ui | ✓ | ✓ |
| P9 | Live request states + fallback | Broken | Searching/accepted/no-match/cancel/expired | test+ui | ✓ | ✓ |
| P10 | Route-specific counts: nearby online / eligible for route / contacted per round | Absent | Eligible and contacted reported separately; contacted ⊆ eligible, ≤ 3 per round; no IDs | test+ui | ✓ | ✓ |
| P11 | Boarding code | Bypassed (N2) | Only boarded passengers complete | test+ui | ✓ | ✓ |
| P12 | Tracking + reconnect | Works; invented GPS on failure | Resumes from server state | ui+dev | ✓ | ✓ |
| P13 | In-ride chat | Works | Participants only | test | ✓ | ✓ |
| P14 | SOS in-ride + off-ride | Over-claims | Staged evidence; 112 first | test+ui | ✓ | ✓ |
| P15 | Completion, points once, CO₂ estimate labelled | Points to non-boarded | Exactly once; "estimate" wording | test | ✓ | ✓ |
| P16 | History + rating | Works [src] | Opens old and new rides | ui | ✓ | ✓ |
| P17 | Settings: notifications, emergency contact | Fake | Persist across reload | test+ui | ✓ | ✓ |
| P18 | Saved ride alerts (manual + recurring) | Recurring only | Both trigger | test | — | ✓ |
| P19 | Community/leaderboard without fabrication | Fake groups | Only real data | ui | ✓ | ✓ |
| P20 | Privacy before/after ride | Leaks endpoints/IDs | Payload tests REST + socket | test | ✓ | ✓ |
| P21 | Alerts while backgrounded | None | Push on phone (if offered) | dev | disclosed | if offered |

**Driver**
| # | Feature | Baseline | Acceptance check | Evidence | Demo | Pilot |
|---|---|---|---|---|---|---|
| R1 | Documents, OCR, manual review, resubmission + reason | Loopholes | No auto-verify without evidence | test+ui | ✓ | ✓ |
| R2 | Revocation/rejection sticks | Self-reinstate (N3) | Only admin reopens | test | ✓ | ✓ |
| R3 | Approved vehicle, capacity, vehicle page | Orphaned page | Seats ≤ capacity; page reachable | test+ui | ✓ | ✓ |
| R4 | Verified affiliation, server-enforced gate | Absent | Pending blocked, admin unlocks, forged gate rejected | test+ui | ✓ (seeded) | ✓ (LJ data) |
| R5 | Saved commute (private home area / meeting point) | Silent default home | Required, snapped, never public | test | ✓ | ✓ |
| R6 | Go online one tap, both directions, evening from gate | Absent | 1 tap from prepared dashboard | ui+dev | ✓ | ✓ |
| R7 | Online lifecycle (expiry, offline, full, GPS loss, close, restart) | Absent | Each case per 6g | test+dev | ✓ | ✓ |
| R8 | Offers: accept / decline / timeout | Broken | Per-driver decline; one booking | test+ui | ✓ | ✓ |
| R9 | Scheduled/recurring rides + safe reuse | Works; no reuse | Decision table 6e | test | ✓ | ✓ |
| R10 | Direct request management | Works | Unchanged behaviour | test | ✓ | ✓ |
| R11 | Arrival, code verify (incl. failures), start, track, complete, no-show | Gate bypassed | NO_SHOW reachable | test+ui | ✓ | ✓ |
| R12 | Driver cancellation | Works [src] | Passengers notified | test | ✓ | ✓ |
| R13 | Revocation mid-session | Sockets stay | Session ends; passengers keep safety access | test | ✓ | ✓ |
| R14 | Analytics + rewards | Works [src] | Real data | ui | — | ✓ |
| R15 | Settings persist | Fake | Reload keeps values | ui | ✓ | ✓ |

**Admin**
| # | Feature | Baseline | Acceptance check | Evidence | Demo | Pilot |
|---|---|---|---|---|---|---|
| A1 | Role × action matrix (4 roles) UI/REST/socket | Gaps (N12) | Allowed + denied all pass | test | ✓ | ✓ |
| A2 | Visible denied action | Partial | Clear message, no data | ui | ✓ | ✓ |
| A3 | Roster import (PDF+CSV) + affiliation assignment | CSV broken; none | Assign with reason, audited | test+ui | ✓ | ✓ |
| A4 | Single exceptions queue + audited document viewer | Split; partial audit | Every view audited | test+ui | ✓ | ✓ |
| A5 | Role assignment, suspension, reactivation | Partial | Immediate effect incl. sockets | test | ✓ | ✓ |
| A6 | Live rides + location precision by role | Over-exposed | Exact only Safety/System | test | ✓ | ✓ |
| A7 | SOS ack/resolve/false alarm, incident → ride | Partial | Live alert; link works | test+ui | ✓ | ✓ |
| A8 | Incident-scoped chat | Too broad | Safety/System, open + 24 h | test | ✓ | ✓ |
| A9 | Notifications + announcements | Works [src] | Reach users per prefs | test | ✓ | ✓ |
| A10 | Heatmap | Exact, unlinked | Coarse, allowed roles, in menu | test | — | ✓ |
| A11 | Dashboard, analytics, carbon CSV | Works [src] | Real numbers, estimate wording | ui | ✓ | ✓ |
| A12 | Admin MFA enrollment/recovery | Bypassable, no UI | Enforced; recovery audited | test+ui | ✓ (bypass closed) | ✓ (enforced) |

## 5. Risks and rollback
| Risk | Mitigation |
|---|---|
| Geometry without road polyline | Waypoint fallback ×1.3; config limits; pilot measures real detours |
| Accept/cancel/expand races | One transaction per decision; conditional updates; ≥ 50-iteration race tests |
| Evening sessions waiting indoors without GPS | `waiting_at_origin` uses the declared public gate, never reported as GPS |
| Reused ride breaks booked passengers | Decision table 6e; departure never moved when bookings exist |
| Atlas free tier fills | 30-day image retention + 100 MB cap |
| Local runs send real mail | Blanked transports, `.test` accounts, SOS sink |
| Device-only bugs | Debug APK on the owner's phone; untested items listed |

**Rollback:** per-milestone commits on the release branch (revert per milestone); `LIVE_COMMUTE_ENABLED=false`
returns to scheduled search; `ADMIN_MFA_REQUIRED=false` relaxes enforcement; additive schema only; DB backup
before any migration on a shared DB (owner approval).

## 6. Verification and measurements
- Commands: backend `npm run lint && npm test`; frontend `npm run lint && npm run build`; E2E script;
  `gradlew assembleDebug`. Each run records commit, environment and result.
- Measured (with sample size and environment): time-to-result, offer delivery latency and count per request,
  stale-driver removal time, booking conflicts in race runs, returning-user taps/fields/permission prompts
  before vs after. Baseline from source: passenger ≈4 taps with GPS, ≈6 without; driver fills the ride form.
  Targets (not measurements until M9): passenger 2 taps, driver 1 tap.

## 7. Definition of done — two separate verdicts
Each verdict is reported on its own and cites the §4 sign-off rows it depends on (Demo column for the client
demo, Pilot column for the pilot), with the evidence for each row (test name + commit, screenshot, device note).
A row without evidence counts as not signed.
- **Client demo — READY when:** a clean checkout starts the documented demo stack; clearly synthetic accounts;
  5–10 min rider/driver/admin walkthrough (both directions incl. evening from the gate, decline then accept,
  boarding, completion with points once, sandbox SOS with staged status, a denied admin action) passes on web +
  debug APK on the phone; core builds/tests green; no false success, no private home/ID data; every
  limitation disclosed; demo sign-off rows signed.
- **Controlled LJ pilot — expected BLOCKED** after code work until the open decisions in §2 have authorized
  evidence (identity-data retention period, passenger + cross-institute policy, institute mapping, incident
  owner, authorized mailbox test, always-on hosting, persistent files after a real restart, signed HTTPS build if
  distributed, push if promised, monitoring, restore/rollback rehearsal, LJ sign-off of pilot rows). A demo pass
  does not establish pilot readiness.

## 8. Next-version backlog
FCM push (after decision) · Redis adapter + job queue · httpOnly-cookie sessions · self-hosted road router for
detours · achievements (F6) · native camera/haptics (F12) · dead-code removal (C2, C5, C6, legacy `/app`) ·
women-only matching once a verified attribute exists · demand insights from real pilot data.
