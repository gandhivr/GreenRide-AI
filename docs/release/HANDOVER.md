# GreenRide AI — Release handover (checkpoint after M2, M3, M4, M5 and two review rounds)

_Updated 9 Dec 2026 (SOS switched off by college decision, §6b; M5 merged, §6a; one admin, §6c; M6 live commute core slice, §6d). Durable checkpoint: what changed, evidence, open blockers, next step, rollback._

## 1. Where things stand

| Item | Value |
|---|---|
| Branch | `release/lj-demo-readiness` — **pushed to GitHub on 3 Dec at the owner's request** (`origin/release/lj-demo-readiness`). Nothing merged into `main`, nothing deployed |
| Base | `fix/standalone-sos` @ `50b6930` + `origin/main` @ `d124e6c` (PR #4) merged → **`94aa1b4`** (M0 baseline commit); `origin/main` @ `82fddd5` (PR #5 merge, same files) merged in `d4f97c5` |
| Milestones done | M0, M1, M2, M3, M4, plus N47 (search past midnight), two multi-agent review rounds (§9), early M9 pieces (API base, production build guard, Android debug target, CI file, lint ratchet) |
| M5 (8 Dec) | **Done and merged into `main`** (PR gandhivr/GreenRide-AI#8, merge `6ea3bff`) — §6a |
| SOS (9 Dec) | **Switched off by college decision and merged into `main`** (PR gandhivr/GreenRide-AI#9, merge `63e64e2`); only a "Call 112" button remains — §6b. The recorded demo tour's fix (`5532a6a`) came after that merge and arrives with the one-admin PR |
| One admin (9 Dec) | **The demo has one admin who can do everything** (college decision), on branch `feat/one-admin` (cut from `feat/sos-switch-off`) — §6c |
| M6 (9 Dec) | **Core slice done on branch `claude/affectionate-boyd-41a49a`** (cut from `main` @ `63e64e2`, `main` @ `e4e2678` merged in; in its own PR into `main`): driver goes online once, passenger asks once, ranked offers, first accept books; lifecycle 6g; reuse table 6e. Behind `LIVE_COMMUTE_ENABLED` (off by default). Browser walkthrough 2/2 PASS on `acb8f0e` — §6d. The rest of M6 is listed in §6d |
| Not started | M8 (jobs/operations), rest of M9 (device checks, release docs); M7 partly done (§11) |
| **Pending — not claimed** | **M6 beyond the core slice (§6d "Not done"). Android testing of this branch on a phone: not done** (a debug APK pointing at the local demo was built on 3 Dec — `evidence/m9-android/build.json` — but never installed on a device) |
| Untouched (not ours) | `GreenRidemainV1/src/routeTree.gen.ts` (line-ending drift only), `graphify-out/*` (graphify hook), untracked `PROJECT_OVERVIEW_AND_STATUS.md` |
| PRs | gandhivr/GreenRide-AI#5 (standalone SOS) was **merged** into `main` (`82fddd5`). No PR is open for this branch yet |

Commits on top of `94aa1b4` (oldest → newest): `f47fb8e` style · `68b8e50` M0 tooling · `5647b56` M1 · `95f1799` docs ·
`d4dbd6c` style · `b85f109` M2 codes/reset · `cfdea58` N41 · `708cf49` docs · `f98b029` M2 sockets/limits · `880a84d` M2 driver
evidence · `35c6f84` docs · `b19ad35` M2 onboarding honesty · `249a0f0` docs · **`4564969`** S1/N15/S7 · **`0fb1896`** N4 ·
**`f4c1f7b`** S4/N42/N43 · `ad7eaba` M2 evidence · **`fd175d1`** M3 · `ea4db3d` M3 evidence · **`c0a1fe8`** M4 · `2317c9c` /
`8d4e829` / **`294c658`** M4 fixes · `321fb77` M4 evidence · **`d9ae11e`** N47 + demo script · `ba2bbeb` test safety ·
`c676795` final M1 evidence — followed by the review-fix and docs commits listed in §9, then (3 Dec) `455afc6`, `6698016`,
`85ac89e`, `5f36975` second-review fixes · `233544c` runner roster isolation (N55) · `8133da7` early M9 (API base, build guard,
Android debug target, CI) · `f57b69a` docs, issue ledger, M5–M9 blueprints · `d4f97c5` merge of `origin/main`.

## 2. M0 baseline (merged commit `94aa1b4`, before any change)

| Check | Result |
|---|---|
| Backend type-check `tsc --noEmit` | exit 0 |
| Backend tests `npm test` (isolated replica set) | **32 test files · 209 tests · 209 pass · 0 fail · 0 skipped** · 327 s |
| Frontend build `vite build` | exit 0 · 32 s |
| Frontend lint | > 5 min (walks `android/`); with `--ignore-pattern "android/**"` 22 s; mostly CRLF artefacts (see earlier checkpoint) |

## 3. M1 — smallest complete trip (`5647b56`) and its re-verification

M1 changes and their failing-first evidence are unchanged from the previous checkpoint (7 of 8 new tests failed on `94aa1b4`;
5/5 real-UI runs passed on `5647b56`; record in `docs/release/evidence/m1/`).

| Re-run | Commit | Result |
|---|---|---|
| Trip + no-show | `b85f109` | FAIL at "track" → N41 (fixed in `cfdea58`) |
| Trip + no-show | `cfdea58` | PASS (`evidence/m1-no-show/`) |
| Trip + no-show, 23:52 IST | `321fb77` | FAIL at "find": the 00:22 ride was invisible to a "today" search → **N47** (fixed in `d9ae11e`; `evidence/m1-n47-failure-321fb77/`) |
| Trip + no-show | `d9ae11e` | first attempt stopped at "verify" only because the harness matched the exact row text and M2 added the passenger ID badge ("Demo Rider One **LJ email only** · 1 seats · Boarded") — the app was correct; harness fixed |
| **Trip + no-show (final)** | **`d9ae11e`** | **PASS, 52.6 s, 0 console errors**: Rider One `completed`, **exactly 1 points row**, a second complete → 400, still 1 row; **Rider Two no-show: 0 points rows, told "not marked on board"** (`evidence/m1-final/`) |

GPS in every automated run is **simulated by the harness** (fixed point at Iscon Cross Roads, moved during tracking) and every
screenshot carries a red "TEST HARNESS · SIMULATED GPS" banner. The 4 Dec script (`docs/release/DEMO_SCRIPT.md`) says how to set and
announce simulated GPS in a manual run (DevTools → Sensors).

## 4. M2 — identity & account trust (complete)

| Slice | Commit | What | Failing-first (new tests on the commit before) |
|---|---|---|---|
| M2a/b | `b85f109` | N1/S2/N23 purpose-bound HMAC codes, verify-otp only for unverified sign-up, real password reset (F3/C3), no SSO buttons (N28) | `auth-otp-purpose` **4/5 fail** on `95f1799` |
| M2c | `f98b029`, `880a84d` | N11 suspension ends live sockets; S6 per-purpose rate limits; N27; N3/N5 driver re-verification guard and evidence rules | `admin-suspend-sockets` (1) + `auth-rate-limits` (2) + `driver-submit-guard` (3) **6/6 fail** on `708cf49` |
| M2d | `b19ad35` | N6 no invented verification results/identities in onboarding; N16/N37 LJ email hints | (UI) |
| M2e | `4564969` | **S1** auto-approval only when the enrollment number read from the card finds a roster record whose name is on the card and matches the account; **N15** reviewer decisions written to `User.studentVerification` (reviewer, reason, time); **S7** drivers see "ID verified" / "LJ email only" (status only); dry-run-first migration script | `verification-roster` **4/4 fail** on `249a0f0` (old rule auto-approved a self-typed number and a name-only roster hit) |
| M2f | `0fb1896` | **N4** an identity-linked name cannot be changed by its owner; System Admin / Reviewer correction with a reason, audited `USER_NAME_CORRECTED` | `account-name-lock` **3/4 fail** on `4564969` (the control case passes on both) |
| M2g | `f4c1f7b` | **S4** `ADMIN_MFA_REQUIRED` (unset = required in production) → enrolment-only session (REST 403 `MFA_ENROLLMENT_REQUIRED`, no socket); enrolment pending until confirmed; secrets AES-256-GCM at rest (`MFA_ENCRYPTION_KEY`); 50-bit scrypt-salted single-use recovery codes (use audited); each TOTP step usable once; step-2 token bound to `tokenVersion`; System Admin reset with reason (audited, sessions ended). **N42 (P0)**: the sign-in response for an MFA admin carried the TOTP secret — the password alone could mint codes. **N43**: MFA verify had no email, so every admin on a network shared one 10-try bucket | `admin-mfa` **6/6 fail** on `0fb1896` (incl. "secret must not be in the response") |

Browser evidence (role-specific): `backend/e2e/m2-admin-mfa.mjs` — **10/10 PASS on `f4c1f7b`** (`evidence/m2-admin-mfa/`):
forced enrolment (admin pages redirect to setup; API 403), sign-in with a new code, the same code refused, Support Operator not
offered "Reset two-factor" (API 403), System Admin reset with reason (audited; reviewer's open session ends). The authenticator is
**simulated by the harness** (RFC 6238 from the on-page setup key) and labelled on screen. The final M1 run also shows the
passenger ID badge in the driver's manifest (`evidence/m1-final/key/06-verify-code-driver.png`).

## 5. M3 — demo-critical document privacy + admin permissions (`fd175d1`)

- **Documents (owner decision):** every upload is OCR-read from a temp file **first** (S3), then re-encoded (auto-rotated,
  ≤ ~250 KB, EXIF/GPS stripped) and stored in private MongoDB storage (GridFS) — never on the host disk or a public URL (Cloudinary
  is off the ID path). Survives a wiped disk (D1). Deleted **30 days after the review decision**; reviewers then see "Deleted 30
  days after the review decision" (410). Replaced uploads are removed; failed temp uploads swept hourly; total capped at 100 MB
  (`DOCUMENT_STORE_CAP_MB`): uploads pause with a clear message and System Admins are notified. Legacy disk files still open.
  Extracted text fields are untouched (their retention is an open LJ decision). Roster sheets are deleted right after import.
- **N26:** every admin view is audited, thumbnails included (the old test that asserted otherwise was rewritten).
- **N12/C7 permissions:** heatmap Safety/System only, ~1 km cells, cells with < 3 rides hidden, now in the menu; roster list
  System Admin + Reviewer, import System Admin only; SOS detail Safety/System; live location exact + driver phone only for
  Safety/System (others ~110 m, no phone); SOS-scoped ride chat for Safety (read/write) and System Admin (read) while an incident
  is open or resolved < 24 h — REST and socket.
- **N50 (found while testing):** the temp upload folder was only created at boot; if it disappeared, every upload failed until a
  restart. Now re-created on demand.
- Tests: `document-store` (3), `admin-rbac-matrix` (5: heatmap, roster, SOS detail, live location, SOS chat incl. socket and the
  24 h window), rewritten N26 test. **Failing-first on `f4c1f7b`: 9/9 new or changed tests fail; the 10 unchanged
  document-access tests pass on both.**
- Browser evidence: `backend/e2e/m3-documents-rbac.mjs` — **9/9 PASS on `fd175d1`** (`evidence/m3-documents-rbac/`): Rider Two
  uploads a **synthetic** ID card ("TEST DOCUMENT - NOT A REAL ID", with fake camera EXIF) through the real page; real OCR cannot
  match it, so it goes to a reviewer; not on the host disk; the Verification Reviewer views it (audited) and receives a re-encoded
  copy without EXIF (21 KB); the Support Operator sees no documents, gets 404 on the file URL and a clear "no access" card on the
  heatmap; the Safety Operator opens the heatmap.

**Incident (N49, my error, disclosed):** the first version of `document-store.test.ts` "simulated a wiped disk" with
`fs.rmSync(<cwd>/private_uploads, { recursive: true })`. Tests run from `backend/`, so every test run from 1 Dec ~23:23 IST until
`ba2bbeb` (2 Dec) **deleted `backend/private_uploads`** — the gitignored local folder where uploads made through a local backend
were kept. I could not see what it held before (nothing in this session listed it), and the deletion bypasses the Recycle Bin, so
it is not recoverable from git. If Windows File History / restore points are enabled, "Restore previous versions" on that folder
may have a copy. The live server and all databases were not touched. Fixed in `ba2bbeb` (the test now proves "no copy on disk"
without deleting anything); recorded as a standing rule for future sessions.

## 6. M4 — SOS honesty (`c0a1fe8`, `2317c9c`, `8d4e829`, `294c658`)

> **9 Dec 2026: SOS is switched off by college decision (§6b).** This section records what M4 built; none of it is shown while
> `SOS_ENABLED` / `VITE_SOS_ENABLED` are unset.

- Each stage the reporter sees is backed by evidence recorded on the incident: received (reference) → **in-app alerts to Safety
  Operators and System Admins only** (count) → how many had the app open (live socket push, counted) → the alert email's **real**
  outcome (accepted with the provider's message id / **simulated — never "sent"** / failed then retried with backoff / not set up)
  → acknowledged → resolved or false alarm. Each change is pushed live to the reporter; `GET /sos/mine` restores it after a reload.
- Copy: the SOS page no longer shows the two campus numbers LJ has not confirmed, "Emergency Dispatch Transmitted", "Campus
  Security Command" or a "Safety Guarantee"; **112 first; "not a 24/7 service"**. Admin SOS page: no fake "24/7 dispatch" / "100%"
  tiles; shows the delivery evidence. Email HTML escapes user text; `SOS_EMAIL_SINK` sandbox; the demo stack uses a synthetic alert
  inbox with a memory sink, so the status honestly reads "simulated (no real email was sent)".
- `sos-status` (4) — **4/4 fail on `fd175d1`** (no evidence recorded; no status push).
- Browser evidence: `backend/e2e/m4-sos-status.mjs` (student + Safety Operator, live updates). The run on `8d4e829` found **N46**:
  after a reload a *resolved* alert replaced the SOS button for up to 24 h — fixed in `294c658`. **12/12 PASS on `294c658`**
  (`evidence/m4-sos-status/`), starting from exactly the state that exposed N46.

## 6b. SOS switched off by college decision (9 Dec 2026, branch `feat/sos-switch-off`, cut from `main` @ `6ea3bff`)

**Why.** After seeing the app, the professor asked for SOS to be removed, and said the Director would ask the same. The college
can only connect LJ students with trusted LJ student drivers. Nobody can watch SOS alerts around the clock, so an alert could be
missed. An accidental press could also lead staff into unnecessary action. The owner asked for SOS to be switched off and only a
"Call 112" button kept.

**What changed** (`c6da22b` test · `1cc8a19` server · `b7aacf2` web)

- **Server:** `SOS_ENABLED` (unset = off; read on every request, `backend/src/config/sos.ts`). With it off, all 7 SOS endpoints
  answer **410 `SOS_REMOVED`** "SOS is not part of GreenRide. In an emergency, call 112." The gate sits in front of each route,
  so no other `/api` route is affected. No SOS record or admin SOS alert can be created, even by a direct service call. Admins
  get no ride-chat access through an old SOS incident; the chat refusal no longer mentions SOS. The SOS email retry job does not
  run, and the API logs `[SOS] Switched off (college decision)` at start-up.
- **Web:** `VITE_SOS_ENABLED` (unset = off; `GreenRidemainV1/src/lib/features.ts`). Every SOS button, link, menu item, quick
  action, tile, badge and sentence is hidden for students, drivers and admins. The in-ride SOS buttons (passenger tracking
  screen, driver's ride card and Today screen) and the header shield become a red **"Call 112"** link
  (`components/safety/EmergencyCallButton.tsx`). It only opens the phone's dialer, and GreenRide is not told. The Profile row
  now reads "Emergency: call 112. Opens your phone's dialer. GreenRide does not monitor emergencies." `/student/sos` and
  `/admin/sos` redirect to the dashboards. Notifications left over from SOS are not shown or counted. The landing page no
  longer promises SOS.
- **What stays:** the SOS code, collections and records are untouched, and nothing is deleted or migrated. Old incidents stay
  in the database for audit. The M4 tests run with `SOS_ENABLED=true`, so the feature is still tested and can return.

**Evidence**

| Check | Result |
|---|---|
| Acceptance test `sos-disabled` written first | **4/4 fail on `main` @ `6ea3bff`** (`evidence/sos-switch-off/failing-first-6ea3bff.txt`) → **4/4 pass**. It covers: 7 endpoints × 4 callers (anonymous, student, System Admin, Safety Operator) get 410; no record and no admin alert are created; an old incident gives no chat access; `SOS_ENABLED=true` brings it back and unsetting it switches it off again |
| SOS-related files with SOS on (`sos-status`, `sos-standalone`, `admin-rbac-matrix`) + `sos-disabled`, on `b7aacf2` | **35/35 pass** (47 s) |
| Backend full suite on the `1cc8a19` server code | **373 tests: 371 pass, 0 fail, 2 todo (M6)**, 890 s (`evidence/sos-switch-off/backend-tests.txt`). The last edit to `sos-disabled` came after this run started; it is covered by the row above |
| Backend `tsc` · web `tsc` · web unit tests · lint ratchet · `build:dev` (web re-run on `b7aacf2`) | 0 · 0 · **84/84** · pass · exit 0 |
| Browser check, demo stack, both flags unset (`evidence/sos-switch-off/summary.json`; repeated on `b7aacf2` because review fixes came after the first run, incl. the admin's user sheet; the API log shows the pages made no SOS calls) | **PASS**: endpoints 410; Rider One sees the "112" header link and the Profile row with no SOS text; `/student/sos` and `/admin/sos` redirect; the System Admin's dashboard, sidebar, analytics, notifications and live rides show no SOS; Driver A sees the "112" link; no console errors |
| Independent review of the diff | no defects; its three minor points were fixed before commit |

**Not covered:** the in-ride "Call 112" buttons were not opened in the browser, because they need an active booking. They
replace the SOS button in the same place in the code and pass the type check. Tapping `tel:112` on a real phone is part of the
M9 phone check.

**Switching it back on** (only if the college changes its mind): set `SOS_ENABLED=true` on the API (Render) **and**
`VITE_SOS_ENABLED=true` for the web build (Vercel, then redeploy). With both set, the app behaves exactly as M4 (§6) describes.
The M4 browser walkthrough (`backend/e2e/m4-sos-status.mjs`) needs both. Before switching on, plan §2 decision 4 (incident owner,
hours, campus number, `ADMIN_ALERT_EMAIL`) must be answered. **Rollback of the change itself:** `git revert b7aacf2 1cc8a19`
(keep `c6da22b` or revert it too: its test fails once the switch is gone). **Nothing needs setting on Render or Vercel after the
merge: off is the default.**

## 6c. One admin who can do everything (9 Dec 2026, branch `feat/one-admin`, cut from `feat/sos-switch-off`)

**Why.** The professor asked for a single admin account holding everything related to admin.

**What was already true.** The System Admin passes every admin permission check on the server
(`backend/src/middleware/rbac.middleware.ts:30`), and every capability in the web permission map
includes it. On the live server, admin accounts come only from `ADMIN_EMAILS`, and each one is made
a System Admin. So one admin already *could* do everything. What showed four admins was the demo.

**What changed** (`9da0da2` test · `d9dea7f` seed · docs)
- The demo stack seeds **one admin**, `demo.sysadmin@greenride.test` (System Admin). The start-up log
  says so.
- The three limited-role accounts (`demo.reviewer@`, `demo.safety@`, `demo.support@greenride.test`)
  are seeded only with `npm --prefix backend run demo:stack -- --all-admin-roles`. Only the automated
  permission walkthroughs (`backend/e2e/m2`, `m3`, `m5`, and `m4` with SOS switched on) use them, and
  their headers say so. A default seed removes them from a demo database that still has them.
- The permission code is unchanged and still tested (`admin-rbac-matrix` and others create their own
  admins). It is dormant: every admin created through `ADMIN_EMAILS` is a System Admin. The only way to
  give an admin a limited role is the System-Admin-only API call `POST /api/admin/users/:id/role`
  (audited), which no screen in the app uses.
- Demo script §2/§5b/§5c and the presentation guide now show one admin.

**Evidence**

| Check | Result |
|---|---|
| `demo-one-admin` test written first | **3 of 4 fail on `796fcd7`** (`evidence/one-admin/failing-first-796fcd7.txt`; the `--all-admin-roles` case is the control and passes on both) → **4/4 pass** on `d9dea7f` |
| Backend `tsc` | exit 0 |
| Browser check, default demo stack (`evidence/one-admin/summary.json`) | **PASS**: the log lists one admin; it signs in as System Admin; the three old addresses get 401; its menu has every admin section; heatmap, students, announcements and drivers open with no "no access" message; analytics, review queue, heatmap, users, roster and notifications APIs answer 200; the Users list holds 8 accounts with one admin |
| Backend full suite | not re-run locally: only the demo seed changed, and it is used by nothing but `demo-stack` and the new test. The PR's CI runs the full suite |

**One admin and two-factor sign-in.** Nobody else can reset the admin's two-factor. Self-reset is
blocked, and recovery is by **one of the recovery codes shown at set-up**, so the admin must keep them
safe. If both the phone and the codes are lost, switching `ADMIN_MFA_REQUIRED` off does **not** help:
an admin who has set up two-factor is always asked for a code (`auth.service.ts:277`). The way back is
the operator's break-glass script, run by whoever operates the server against the live database
(dry run first): `npx tsx src/scripts/reset-admin-mfa.ts --email <admin email> --reason "<why; how
identity was confirmed>"`, then the same with `--apply`. A non-local database also needs
`CONFIRM_DB=<database name>` for that run. The script is audited and tested (`admin-mfa.test.ts`).

**Owner steps on the live server (gandhivr):**
1. On Render, list exactly one address in `ADMIN_EMAILS`.
2. Removing an address does **not** take admin rights away from that account. In Admin → **Users**,
   suspend any other admin account that is still active. A System Admin may do that, and the server
   refuses to suspend the last active System Admin.

**Rollback:** `git revert d9dea7f` (and `9da0da2`, whose test expects one admin). No data changed
outside the throwaway demo database.

## 6a. M5 — campus, gates and server-enforced affiliation (branch `feat/m5-campus-affiliation`, cut from `main` @ `fcec7fe`)

**What changed**

- **One campus config, served by the server (N19).** `backend/src/config/campus.ts` holds the campus (`lj-main`, centre
  22.9925 / 72.4888, 900 m), its two gates (`lj-main-gate` 22.9975 / 72.4888, `lj-sanand-gate` 22.9875 / 72.4887), nine public
  meeting points and the institute → campus map. It is checked at start-up and served at `GET /api/geo/campus`. The web app's
  location chips, search list, commute form and ride editor take their gate coordinates from it (the old web default
  22.9912 / 72.4862, 0.27 km from the server's point, is gone). **The gate list is provisional until LJ confirms it** (the
  config says so and the commute form shows it).
- **Affiliation on the user** (`User.affiliation {status: unassigned | pending | verified, instituteCode, campusIds, source:
  roster | admin, rosterRecordId, reviewedBy, reason, at, requested}`). It becomes verified only (a) from a roster record that
  carries a known institute and that the account holds (ID roster-/reviewer-verified, or a reviewer-approved driver profile), or
  (b) from a reviewer's assignment with a written reason (audited, shown to the person). An LJ e-mail, a university name or a
  driver's "college" text never verifies; users cannot set it through account settings.
- **Server enforcement wherever a driver commits to a gate:** commute save, routine create/resume, one-off ride create/edit, and
  the rolling generator (a routine whose gate is no longer permitted is flagged, generates nothing, and is never deleted; rides
  already created are untouched). A point within 50 m of a gate is that gate (stored with the gate's own coordinates and id); a
  point inside the campus that is not a gate → 400 `GATE_REQUIRED` with the gate list; an unknown gate id → 400 `UNKNOWN_GATE`;
  a real id with other coordinates → 400 `GATE_LOCATION_MISMATCH`; not permitted → **409 `AFFILIATION_PENDING`** with details,
  the person becomes `pending` (a verified person stays verified) and the request is in the reviewer queue. Every gate of a
  permitted campus is valid. The reusable check for M6 is `AffiliationService.assertEndpointsPermitted` (pure part:
  `checkGates`); `passengerPolicyDecision` is ready for M6.
- **`PASSENGER_INSTITUTE_POLICY`** (`any_lj` default, `same_campus`, `same_institute`) is config only (validated at start-up,
  served in the campus config); **M6 enforces it.**
- **Roster (N13):** `StudentMaster.instituteCode`; the roster route now accepts CSV as well as PDF (5 MB, content checked,
  `ROSTER_FILE_REJECTED`); header aliases fixed ("Enrollment No.", "Enrollment_No"; a serial `id` column no longer wins);
  institute values are matched exactly against the config and unknown values are reported, never stored; an optional
  "institute for rows without one" never moves an existing record to another institute. Import → accounts that hold those
  records are verified (source roster; a reviewer decision is never overridden) and the import is audited with counts only.
- **Reviewer exceptions queue (A4):** `GET /api/admin/exceptions` — ID manual review, driver manual review, campus access
  pending, re-upload required — System Admin and Verification Reviewer only, no documents or OCR data in it. In the web app it
  is a third tab, **Students → Exceptions** (no new route file): "Assign campus" (campus, optional institute, reason ≥ 10
  characters) and "Reject" / "Reject request" (a confirmed person asking for another campus keeps what they have). The person's
  open page updates live (`affiliation_updated`) and gets an in-app notice with the reason.
- **N57 fixed:** route-local error handlers now forward `code` and `details`, so the UI can branch on them.
- **Migration** `npm --prefix backend run migrate:affiliation` (dry run; `--apply` to write): users without affiliation →
  unassigned, roster holders with an institute → verified; saved routines checked — not permitted → flagged and queued, campus
  end not a gate (e.g. the old web default) → flagged `gate_unresolved`; nothing deleted; rides and bookings untouched. Refuses a
  non-local database without `CONFIRM_DB=<database name>`.
- **Seeds:** the synthetic institute `DEMO-INST` (→ `lj-main`, hidden from the production config) is on the demo roster; demo
  Drivers A–D are campus-confirmed from it, **Driver E is not** (the M5 walkthrough). Local test seeds confirm their drivers.

**Evidence**

| Check | Result |
|---|---|
| Acceptance test `affiliation-enforcement` written first | **13 fail / 2 pass / 2 todo on `main` @ `fcec7fe`** (`evidence/m5-affiliation/failing-first-fcec7fe.txt`) → **15/15 pass, 2 M6 todos** on the M5 code (full suite below) |
| New tests | `campus-config` 5/5, `roster-import` 8/8, `admin-exceptions` 6/6, `affiliation-migration` 3/3, web `campus` 6/6. These were written alongside the code, so no failing-first record exists for them |
| Changed test | `commute-routes`: its payload now names the gate (`collegeGateId`) — the old payload sat 0.27 km from the gate and is refused by design |
| Browser walkthrough `backend/e2e/m5-affiliation.mjs` (demo build) | **9/9 PASS on `0bfeac7`** (`evidence/m5-affiliation/`, screenshots 01–07, `summary.json`): Driver E's commute to LJ Campus Main Gate refused with a waiting card and nothing saved → forged gate id 400 `UNKNOWN_GATE` → Support Operator: no Exceptions tab, queue and assign 403 → Verification Reviewer confirms the campus with a reason in Students → Exceptions (audited; row leaves the queue) → Driver E's open page shows "Campus confirmed" without a reload → the routine saves to the gate, 20 rides generated. Two first attempts stopped on harness selectors (N60, N61 below), fixed in the harness, not the app |
| Regressions | Same stack and commit: `m3-documents-rbac` **9/9 PASS**, `m1-scheduled-trip --with-no-show` **PASS** (Driver B, roster-confirmed, publishes through the Main Gate). Backend full suite **369 tests: 367 pass, 0 fail, 2 todo** (583 s; an earlier run had one SOS test cancelled at 217 s under load — it passes here). Backend `tsc` 0 · web `tsc` 0 · web unit tests **84/84** · lint ratchet pass · production `vite build` exit 0 (placeholder https `VITE_API_URL`) · `demo:build` exit 0 |

**Reviews:** the backend was read by an independent reviewer before commit; its findings were fixed before `8835bdf` (a confirmed driver's other-campus request can be rejected without losing their campus — `scope: 'request'`; a request can no longer undo a reviewer confirmation made at the same moment; an upload's default institute never moves an existing record; roster sync catches up routines it clears; stable queue order). The web part had a second review; fixed before `34e9216`: a slow queue response could show another kind's rows; a live decision reloaded the commute form and wiped unsaved edits; the waiting card followed the account instead of its own request; the assign dialog now warns when the person's institute cannot be kept. The lint ratchet caught three new problems, fixed in `63dc713`.

**Sign-off rows:** R4 **signed (demo, seeded data)** — `affiliation-enforcement` + `m5-affiliation`; pilot needs LJ's gate list · A3 **signed (demo) for CSV** — `roster-import`, roster → verified in `affiliation-enforcement`, assign with reason audited (`admin-exceptions`, `m5-affiliation`); the PDF path has no institute test · A4 **signed** — single queue (`admin-exceptions`, `m5-affiliation`); the audited document viewer is unchanged from M3.

**Not done / limits:** M6 parts are `test.todo` (go-online and live-offer re-checks). LJ's real gate list, institute codes and
the passenger policy are owner decisions (plan §2) — the seeded values are synthetic/provisional. The PDF roster path passes
the institute option through but has no test of its own (the CSV path is tested). A roster-verified person's campus follows
their roster record; a reviewer decision (source admin) always wins over a later import.

## 6d. M6 — one-tap live commute, core slice (branch `claude/affectionate-boyd-41a49a`, cut from `main` @ `63e64e2`)

**Switch.** `LIVE_COMMUTE_ENABLED` on the API (documented in `backend/.env.example`), **off by default**. Off: every live
action answers 404 `LIVE_COMMUTE_DISABLED`, the two state reads answer `enabled: false`, the web cards stay hidden and the
sweeper does not start. The demo stack turns it on (`LIVE_COMMUTE_ENABLED=false` before `demo:stack` turns it off). Live
actions need the replica set; without it they answer 503 `TRANSACTIONS_REQUIRED` (fail closed). **Rollback:** unset the flag.
The new collection (`commutesessions`) and the new optional `RideRequest` fields are additive; nothing else changes shape.

**What changed (server)**

- **Driver goes online once** — `POST /api/commute/live/online {direction, seats?, departInMin?, rideId?, confirmReuse?}`
  from the saved commute (home snapped to a 500 m grid and shown as "Home area (approx.)", gate, vehicle). The M5 gate rule is
  re-checked (`assertEndpointsPermitted(…, 'go_online')`). From campus: leaving now / in 10 / 20 / 30 min; waiting at the gate
  needs no GPS. One online session per driver (unique index). 90 min, extend to 120; heartbeat every 20 s; not offered after
  60 s without heartbeat or fresh GPS, ended after 300 s (`heartbeat_lost`); arriving at the destination ends it.
  `GET /api/commute/live` returns what the card needs (prepared choices, blockers, open offers, last end reason).
- **Passenger asks once** — `POST /api/ride-requests/live {pickup, destination, seats, clientRequestId}` (a retried tap
  never makes a second request), `POST /ride-requests/live/preview` (counts, 12 a minute), `GET /ride-requests/live/current`;
  cancel through the existing `PATCH /ride-requests/:id/cancel`.
- **Who gets the offer** — one pure function (`liveEligibility.ts`) for preview, every round and the accept re-check. Hard
  gates: fresh position, free seats, direction, pickup ≤ 1 km and drop ≤ 1.5 km off the route, pickup before drop and not
  behind the driver, detour ≤ 2 km and ≤ 8 min, pickup ETA ≤ 15 min, verified campus (M5), passenger institute policy.
  Ranked by pickup ETA, then detour, then start time. **At most 3 drivers per round, 2 rounds, 40 s per offer, 150 s per
  request, never the same driver twice, one open offer per driver.**
- **First accept books** in one transaction (compare-and-swap on the request; the M5 `checkGates` re-check inside it, the
  `offer_accept` request recorded after the abort; seats reserved; Booking created); socket events only after commit.
  Decline, timeout, passenger cancel and expiry close the offer or move the request on. 20 rounds of simultaneous accepts:
  always exactly one booking.
- **Counts:** eligible and contacted are separate numbers (`eligibleCount`, `rounds[{eligible, contacted}]`) and never
  summed. No driver id or position in any count or in the passenger's view; the driver's offer shows areas, the extra km/min
  and the pickup ETA, not the passenger's id or exact point.
- **The booked trip is the M1 trip:** boarding code → start → complete. Completing or cancelling the ride ends the session.
  A live booking can be cancelled before boarding without the scheduled 15-minute cutoff.
- **6g lifecycle:** suspension and blocking (`suspended`), driver revocation and a reviewer's reject (`driver_revoked`) end
  the session at once; the open offer is withdrawn so the request moves on; an unbooked live ride is removed. **Booked
  passengers keep their booking and the ride** (tracking unchanged). Seat-full sessions get no offers.
- **6e reuse (table rows 1–9):** a same-route ride in [−120, +180] min is reused; a booked one is never moved (confirm first
  when it leaves > 15 min later, then its passengers get "Your driver is on the way"); an en-route ride is the same trip; an
  unbooked occurrence is moved to now; women-only / non-public / other vehicle → 409 `RIDE_NOT_REUSABLE`; a booked ride on
  another route within 3 h → 409 `SCHEDULED_RIDE_CONFLICT`; two candidates → the driver picks; going offline keeps a reused
  ride; a ride created live carries the template and occurrence fields so the generator never duplicates it.
- Sweeper every 10 s (`liveSweeper.service.ts`). The two M5 `test.todo` cases are real tests now.

**What changed (web, no new route files)**

- `DriverLiveProvider` in the driver layout: state, heartbeat, GPS (asks for a fresh fix when the last is > 30 s old), the
  offer queue and the **offer sheet on every driver page** (countdown on the server's clock; screen readers hear it at the
  start and at 10 s; "Taken by another driver" and similar notices for 2 s).
- **Go online** card on the driver dashboard (direction, seats, leaving-in chips for the evening, blockers, confirm dialogs
  for a booked ride or two candidates, "Offers arrive only while GreenRide is open on this device").
- **Ride now** card on the student dashboard (my location — only a fix ≤ 60 s old and ≤ 100 m — or a meeting point; gate;
  seats; live counts; cancel; accepted → driver first name, vehicle, Track your ride and **Call 112**; no match → scheduled
  search). One socket per tab that reads the current token at every (re)connect (N51, for this socket only).

**Evidence**

| Check | Result |
|---|---|
| Failing first | `evidence/m6-live-core/failing-first.txt` (tests at `63e64e2`, before any code) and `web-failing-first.txt`; `m6-lifecycle/failing-first.txt` (4/4 fail → pass); `m6-reuse/failing-first.txt` (row 2 failed; rows 1, 3–8 passed on their first run because the core slice had built them, so they are not failing-first); `m6-live-core/web-booking-finished-failing-first.txt`, `web-fix-time-failing-first.txt` |
| Backend tests | `live-session` 11/11, `live-dispatch` 13/13, `affiliation-enforcement` 17/17 (no todo), `live-lifecycle` 4/4, `live-reuse` 8/8 |
| Full backend suite | **397/397 pass, 0 todo** at `51ea73b` (31 min). At `c96a638` (45 min, run while two browser walkthroughs ran on the same machine): **407/409** — the 20-round simultaneous-accept test ran past the suite-wide 120 s limit (it takes ~80–96 s alone) and its loop then cancelled the next test's offer (`OFFER_NOT_FOUND`). The test now has its own 360 s limit (assertions unchanged); `live-dispatch` 13/13 alone. **Final run at `ea632e0`: 409/409 pass, 0 fail, 0 todo** (24 min, quiet machine) |
| Web | `tsc` 0 · unit tests **95/95** · lint ratchet pass · `build:dev` exit 0 (at `acb8f0e`) |
| Browser walkthrough `backend/e2e/m6-live-commute.mjs` (demo stack) | **2/2 PASS on `acb8f0e`** (first 2/2 on `fdec43f`; `evidence/m6-live-commute/summary.json`, key screenshots from run 1), plus **1/1 PASS on `acb8f0e`** with `--fixed-gps` (each location set once, as with DevTools Sensors in a manual demo; `fixed-gps-summary.json`): Drivers C and D go online to campus → Rider One: "2 drivers online within 5 km · 2 can take this route now" → request: "2 drivers can take this route · asking 2 now · round 1 of 2" → both drivers get the offer (no rider id in it; no driver id in the rider's view) → C declines, the request keeps searching → D accepts → "Your driver is coming" → boarding code → verified → start → complete ("1 boarded passenger(s) credited"); D's session ends `ride_completed`; C goes offline. Simulated GPS, labelled on every screenshot |
| Found by the walkthrough, fixed in `3315207` and `acb8f0e` | A phone standing still stops sending location after 60 s (the watch does not fire again), so the driver went "location out of date" and could not accept: the heartbeat now asks for a fresh fix. A refused accept left the offer to come back on the next poll: it is now declined at once and never re-shown. The rider card said "Your driver is coming" after the ride had ended. A browser location override (DevTools Sensors, the harness) keeps the time it was set, so a manual demo went stale after a minute: a fix asked for with `maximumAge` now counts as at most that old (Geolocation API rule) |
| After merging `main` @ `e4e2678` (one admin, PR #10) | Merge `9fa2856` (doc conflicts only; M6 renumbered §6d): `demo-one-admin`, `live-session`, `live-lifecycle`, `live-reuse`, `affiliation-enforcement` **44/44**; web `tsc` 0, unit 95/95, lint ratchet pass; walkthrough **1/1 PASS on `9fa2856`** with the one-admin demo seed. The full backend suite was not re-run after the merge (409/409 at `ea632e0`; `main` added only the seed change and its own test) |

**Not done (M6 beyond the core slice), safest first**

1. **6e route/stop compatibility (`ROUTE_INCOMPATIBLE`).** Reuse checks only that both ends are within 500 m; a reused
   ride's intermediate stops and its existing bookings' pickups are not yet projected onto the session route.
2. **Radar rewrite (S5):** read only from sessions (moving, GPS ≤ 60 s, free seats), hide markers within 1 km of a home
   area, `departing` entries for waiting evening drivers, no `rideId`. The current radar is unchanged.
3. **Legacy broadcast fixes (N8)** on the same `offers[]` (direction + time pairing, cap 6, eligible only, expiry, cancel)
   and the rewrite of the two `rides-broadcast.test.ts` cases that encode the old bug.
4. **Admin live-requests view** (counts, rounds, close reasons).
5. Second-gate pickup (`gateLegs`) and meeting points as ride stops.
6. N51 for the other sockets (chat, notifications, tracking) — only the live socket reads the fresh token.
7. F8: offers arrive only while the app is open (stated on the card); no push notifications.
8. Migration 6i: not needed for a flag-off rollout (nothing existing changes shape); write it before turning the flag on
   over old data if the plan's data checks require it.
9. Android device test of the live flow.

Known console noise in the walkthrough: one 409 when the driver's last heartbeat lands just after completing the ride ended
the session (the page re-reads the state), and the existing tracking page's 403 polls after a ride is completed.

## 7. Suites and builds

| Check | Commit | Result |
|---|---|---|
| Backend full `npm test` | `fd175d1` | **43 test files · 251/251 pass**, 0 skipped, 445 s |
| Backend full `npm test` | `c0a1fe8` | **44 test files · 255/255 pass**, 0 skipped, 696 s (run alongside browser walkthroughs) |
| Backend `tsc --noEmit` | each slice | exit 0 |
| Web unit tests `npm test` | `c0a1fe8` | 22/22 |
| Web `tsc --noEmit` | each slice | 0 errors |
| Web production build `vite build` | `c676795` | exit 0, 43 s |
| Backend full `npm test` (local, IST) | `f57b69a` (all review fixes) | **324/324 pass**, 0 skipped, 568 s |
| Backend full suite on GitHub CI (ubuntu, UTC) | `d4f97c5` | **pass** (CI "Backend" job) |
| Web `tsc --noEmit` · unit tests · lint ratchet | `f57b69a` | 0 errors · **62/62** · pass (baseline tightened) |
| CI web + Android jobs | `d4f97c5` → `f146757` | failed at `npm ci` (lock file out of sync, pre-existing) → lock synced in `f146757`, re-run |
| Browser walkthroughs on `f146757` (demo stack, fresh DB) | `f146757` | **M4 SOS 13/13 PASS**, **M3 documents/RBAC 9/9 PASS**, **M1 trip + no-show PASS** (`evidence/m4-sos-status/`, `m3-documents-rbac/`, `m1-no-show/`). The first M4 attempt timed out at the first page load while the full suite was running (machine load; manual sign-in checked fine) — re-run after the suite |
| Navigation fix (`ba12b2a`) on the demo build | `8a7c878` | **m7-navigation 19/19** (driver reaches the booked ride from Ride Requests, Home and My Rides by clicking only; rider reaches Live Tracking from My Rides), **M4 13/13, M3 9/9, M1 trip + no-show — all PASS** |
| Demo build (`npm run demo:build` / `demo:serve`, Node preset, demo mode) | `310b266` | form live 0.4–0.7 s after opening (dev server: 0.4–1.3 s warm, 2–4 s cold); 15/15 sign-ins typed right after load succeeded; **M4 13/13, M3 9/9, M1 trip + no-show, M2 10/10 all PASS against the build** |
| SOS switch-off (backend full suite, web, browser check) | `1cc8a19` / `b7aacf2` | **373 tests: 371 pass, 0 fail, 2 todo** · SOS files 35/35 · web 84/84 · both `tsc` 0 · lint ratchet pass · `build:dev` exit 0 · browser check PASS (§6b) |
| M5 (backend full suite, web, builds, walkthroughs) | `0bfeac7` | **369 tests: 367 pass, 0 fail, 2 todo** · web 84/84 · both `tsc` 0 · lint ratchet pass · `vite build` and `demo:build` exit 0 · **M5 9/9, M3 9/9, M1 trip + no-show PASS** on the demo build (§6a) |
| Browser walkthroughs after M7 (fresh dev server) | `abb90a1` | **M4 13/13, M3 9/9, M1 trip + no-show, M2 two-factor 10/10 — all PASS**. Harness fixes first: wait for React hydration before typing (in the dev server typed text was cleared when the form finished loading 2–4 s after load), M3 accepts the renamed "Submit ID" button, M2 accepts the clearer reused-code message |

A run started on `f4c1f7b` was discarded (I edited sources while it ran; its results were not reported).

## 8. Findings recorded this session (beyond the plan ledger)

| ID | Finding | Pri | Status |
|---|---|---|---|
| N42 | Sign-in response for an MFA admin included the TOTP secret | P0 | fixed `f4c1f7b` |
| N43 | MFA verify rate limit shared by all admins on a network (no email in body) | P1 | fixed `f4c1f7b` |
| N44 | RC upload creates a vehicle with invented defaults when OCR cannot read it ("Tata Motors", "Nexon EV", EV/electric, 4 seats) — affects CO₂ and what passengers see | P1 | open → M6/M7 vehicle confirmation |
| N45 | Student ID upload page claims "Verified against LJ University Official Master Database" / "instant database verification" and animates a fake progress bar | P2 | open → M7 |
| N46 | A resolved SOS restored after reload hid the SOS button for 24 h | P0 | fixed `294c658` |
| N47 | Late-evening "today" search missed rides leaving just after midnight | P1 | fixed `d9ae11e` |
| N48 | Rider tracking screen showed two different ETAs/distances (map header vs card) | P2 | see §9 |
| N49 | My test deleted `backend/private_uploads` on each run | — | fixed `ba2bbeb`; disclosed in §5 |
| N50 | Temp upload folder not re-created after deletion → uploads failed until restart | P2 | fixed `fd175d1` |
| N22, N24, N25 (blocked by config hook), N35, N38, N39, N40 | from the previous checkpoint | | open |
| N51 | An approved vehicle's plate and seat capacity can be edited without re-review | P1 | open → M7 |
| N52 | Paused-commute badge reads the wrong field, so a paused routine cannot be resumed from the UI | P1 | open → M8 |
| N53 | A phone or the native app could not reach the API (hard-coded `:5000` / `localhost`) | P1 | fixed `8133da7` (`api-base.ts`, 7 tests); device check pending |
| N54 | Geolocation is blocked on a plain-http LAN address (not a secure context) | P1 | open → M9: phone checks use USB + `adb reverse` to `http://localhost`; Wi-Fi mode has no GPS |
| N55 | The test runner loaded the local private roster file (when present) into throwaway test databases | P1 | fixed `233544c`. Nothing left the machine (local databases, deleted after each run). On 3 Dec an agent also briefly started a repo-wide text search that would have scanned that file; it was stopped and its output never read |
| N56 | Every socket client keeps the token it started with, so reconnects after 15 min fail | P1 (live) | open → M6 |
| N57 | Route-local error handlers drop `ApiError.code`, so the UI cannot branch on error codes | P2 | fixed `4563ce1` (code and details forwarded) |
| N58 | Every completed booking shows a hard-coded "+20 Green Points · ~1.2 kg CO₂" | P1 | open → M6/M7 |
| N60 | The commute form's home quick-picks name `bapunagar` and `satellite`, which have no preset, so only two chips show (found by the M5 harness) | P3 | open → M7 |
| N61 | The commute form defaults to 3 seats whatever the vehicle; a one-seat scooter's routine is refused until the driver lowers it (server check is right) | P2 | open → M7 |
| N62 | The commute form's vehicle list shows "Demo EV Scooter E ()": the registration number is missing from what it receives | P3 | open → M7 |
| N59 | `seed-test-accounts.ts` hard-codes one roster row with a person's name and enrolment number (local/test seeding only) | — | **owner to confirm** whether it is real personal data; if so, replace it with a synthetic row |

## 9. Multi-agent review of the M2–M4 changes (2–3 Dec)

**First review** (6 reviewers by area, every finding then checked by independent skeptics): **44 confirmed, 4 refuted**
(auth/MFA 5 · documents/privacy 8 · admin RBAC/realtime 7 · SOS honesty 12 · identity/search 8 · tests/scripts safety 8).
All 44 are fixed, each with a test where a test can show it:

| Fix commit | Findings | What changed | Failing-first |
|---|---|---|---|
| `8b0b5ae` | #1–#5, #32–#37, #39 | second MFA verify route on the per-account limiter; TOTP step, failure count and recovery-code use claimed atomically (parallel replays refused); undecryptable secret → clear 409, recovery codes still work; no silent re-enrolment over working two-factor; pending ID review locks the name; approve/reject only on an open submission (older ones `superseded`); one roster record verifies one account; account name may not add words the roster lacks; roster data never returned to the uploader; name fallback regex-escaped; MFA tests pinned to fixed time steps | on `035ebd7`: the 7 new/changed cases fail, the 14 unchanged pass |
| `754ca1e` | #6–#13, #38, #41–#43 | 30-day clock only for the decided record's files; any return to review stops it (incl. front-only re-upload); orphan clean-up when a later step fails or the client disconnects; temp files removed when the response ends + 10-min sweep; legacy disk files follow the same retention (`document_legacy`); PDFs refused for identity documents (their metadata/embedded EXIF cannot be stripped); storage failures → 503; tests use their own `UPLOAD_ROOT` and pinned settings so `backend/.env` cannot leak in | on `8b0b5ae`: #6/#7, #8, #9/#12, #11 fail; #10 not showable on the old code (it used another folder) |
| `9ea51b6` | #14–#16, #18, #19 | analytics top places only with ≥ 3 distinct drivers; user detail hides SOS text and ride addresses from Support/Reviewer; heatmap cells need 3 distinct drivers; read-only System Admin sends no typing signal; UI now offers "Correct name" and the Safety Operator SOS-chat reply box the server allows | on `754ca1e`: the 4 new/changed cases fail, the 4 unchanged pass |
| `3b7887e` | #17, #20–#31, #40 | staff screens react to the live SOS alert (so "had GreenRide open and were alerted on screen" is true); confirmation no longer waits on the mail provider; `recordedAt` separates "alerting…" from "0 staff"; retries atomic, ≤ 5, stop on staff response or removed address (`sending` / `gave_up` / `stopped`); reporter view everywhere; push about another alert never replaces the open one; in-ride and driver SOS show only recorded stages (driver SOS sends GPS, falls back to standalone); remaining "campus security dispatch" / unconfirmed-number copy removed | see the re-run below |
| `19c53df` | #44 | browser harnesses write to a temp folder; tracked evidence is replaced only by a passing run | (harness) |

**Second review** (3 Dec, of `8b0b5ae` … `19c53df`; same method): **26 confirmed, 1 refuted**. All 26 fixed, plus the follow-up
problems the fix-checkers raised (round 3). Every fix area was re-run file by file through the test runner:

| Fix commit | Re-review findings | What changed | Tests |
|---|---|---|---|
| `455afc6` | R1–R6, R12 + follow-ups | lone System Admin can re-enrol after losing the authenticator (recovery code + second factor); the sign-in code reused at re-enrol gets `MFA_CODE_ALREADY_USED` without counting toward the lockout; operator break-glass script `reset-admin-mfa.ts` (dry run first, `CONFIRM_DB`, audited, ends sessions); recovery-code use never undone by a save; name locked while OCR runs; decisions keyed on the reviewed submission (409 on stale); approve refused after a name change but reject allowed; one roster record ↔ one account via `rosterRecordId` (dry-run backfill for older reviewer approvals); students can no longer list, mark or delete their own ID-review items (that deleted them from the reviewer queue); passenger ID upload swaps files atomically | `admin-mfa` 19/19, `verification-roster` 18/18, `account-name-lock` 5/5, `notification-privacy` 4/4 (new) |
| `6698016` | R7–R11 + follow-ups | no unreferenced files from simultaneous uploads; final automatic failures keep the 30-day clock; a rejected/revoked driver cannot stop it by uploading, and a reject that lands during OCR is no longer undone; `register-legacy-document-decisions.ts` gives legacy disk files of already-decided records their clock (operator step, §13); driver upload pages show the server's message on an error instead of "enter manually" | `document-store` 17/17, `driver-submit-guard` 3/3, `admin-documents` 11/11, `admin-driver-review` 9/9 |
| `85ac89e` | R13–R17 | driver drop-off address hidden from Support/Reviewer; SOS section consistent with its count; "Correct name" only where allowed; editor and SOS chat drawer state reset per user/ride | `admin-rbac-matrix` 9/9 + 3 web tests |
| `5f36975` | R18–R26 + follow-ups | late email result never overwrites "stopped"; stale "sending" reclaimed after 2 min; reporter view versioned; an alert whose evidence write failed is still emailed once by the retry job; honest copy before staff alerts are recorded; open alerts first after reload; driver SOS works with poor GPS accuracy and falls back to the standalone SOS after a network error; leftover unconfirmed-number copy removed; harness "passed" requires a completed scenario | `sos-status` 15/15, `sos-harnesses-verdict` 4/4, `sos-standalone` 7/7, web `sos-status` 12/12 |
| `233544c` | N55 | runner pins an empty synthetic roster and its own `UPLOAD_ROOT` | `runner-roster-isolation` 3/3 (0/3 before) |

Failing-first was recorded by the fixers for each behaviour fix (e.g. `sos-status` 13/15 before the round-3 fix, web `sos-status`
11/12 before; `runner-roster-isolation` 0/3). Copy-only changes have no test.

Accepted limits (documented, not fixed): the 100 MB cap check can be exceeded by at most (concurrent uploads × ~250 KB) (#13
race part); recovery codes created before `f4c1f7b` stay unsalted until the admin re-enrols; when an SOS's delivery-evidence write
itself fails, the email is now recovered by the retry job but the staff/live counts for that one incident stay "alerting…"; the
admin SOS chat matches its own sent message by ride + sender + text (two tabs sending identical text at the same moment could
be confused); the new `m2-admin-mfa` re-enrol browser step was not added (the API path is covered by `admin-mfa`). The legacy phase-6a SOS script
(`npm run test:phase6a`) was changed for #40 but its re-run was **declined by the environment's safety check** (the script
exercises alert delivery); it was not worked around — the same behaviour is covered by `sos-status.test.ts` in the normal suite.

## 10. Sign-off rows with evidence now (plan §4; Demo column unless noted)

| Row | Evidence | Status |
|---|---|---|
| P1 codes hashed, lockout kept | `auth-otp-purpose` | signed |
| P2 stay signed in / suspended denied | `session-refresh.test.ts`, `admin-suspend-sockets`, auth tests | signed |
| P3 password reset | `auth-otp-purpose` + browser check (M2a/b) | signed |
| P4 no self-reactivation | `auth-otp-purpose` | signed |
| P5 ID verification + badge | `verification-roster`, M3 walkthrough, manifest badge in `m1-final` | signed (demo); pilot needs LJ's real roster |
| P8, P11, P12, P15 | M1 tests + `m1-final` | signed |
| P14 SOS staged status | `sos-status` + `m4-sos-status` | **no longer applies: SOS switched off (§6b)**. Replaced by "Call 112" (`sos-disabled`, `evidence/sos-switch-off/`) |
| P20 privacy before/after ride | radar stop-gap (M1) + admin precision (M3) | partial (full in M6) |
| R1 no auto-verify without evidence | `driver-submit-guard` | signed (test) |
| R2 revocation/rejection sticks | `driver-submit-guard`, `admin-driver-review` | signed |
| R11 boarding, start, complete, no-show | M1 tests + `m1-final` | signed |
| R13 revocation mid-session | `admin-suspend-sockets` (live sessions end) | partial (passenger safety access not separately tested) |
| A1 role × action matrix | `admin-rbac-matrix`, `admin-permissions.test.ts`, earlier RBAC tests | signed for the covered actions; full endpoint matrix partial. Since 9 Dec the college keeps **one admin (System Admin)**, so the limited roles are dormant (§6c) |
| A2 visible denied action | `m3-documents-rbac` (heatmap card), `m2-admin-mfa` (no reset button) | signed |
| R4 verified affiliation, server-enforced gate | `affiliation-enforcement` (13/15 failing first on `fcec7fe`), `m5-affiliation` | **signed (demo, seeded data)**; pilot needs LJ's real gate list and institute codes |
| A3 roster import + affiliation assignment | `roster-import`, `affiliation-enforcement`, `admin-exceptions`, `m5-affiliation` | **signed (demo) for CSV**; PDF path not tested with an institute |
| A4 audited document viewer + single exceptions queue | `document-store`, `admin-documents`, `m3-documents-rbac`, `admin-exceptions`, `m5-affiliation` | **signed** (queue added in M5) |
| A5 suspension/reactivation immediate incl. sockets | `admin-suspend-sockets` | signed |
| A6 location precision by role | `admin-rbac-matrix` | signed |
| A7 SOS acknowledge/resolve | `sos-status` + `m4-sos-status` | **no longer applies (§6b)** |
| A8 incident-scoped chat | `admin-rbac-matrix` | **no longer applies (§6b)**: with SOS off, admins get no ride-chat access through an incident (`sos-disabled`) |
| A10 heatmap (pilot row) | `admin-rbac-matrix` + `m3-documents-rbac` | signed |
| A12 admin MFA | `admin-mfa` + `m2-admin-mfa` | signed (demo: bypass closed; pilot: requires `ADMIN_MFA_REQUIRED` on in production) |

All other rows remain **not signed** (P6, P7, P9, P10, P13, P16–P19, P21, R3, R5–R10, R12, R14, R15, A9, A11).

## 11. Verdicts

- **4 Dec scheduled walkthrough:** prepared; re-run on the pushed commit is recorded in §7. Steps, simulated-GPS handling and
  limitations are in `DEMO_SCRIPT.md`; talking points, timings and the fallback plan for the university review are in
  `EXAM_PRESENTATION_GUIDE.md`. GPS in every automated run is simulated and labelled on screen.
- **M7 (3 Dec, `6ed65a4`, `2cf3ea4`):** real settings pages (F4) with server rules (`settings-m7` 6/6, 5/6 failing first);
  fabricated groups, weather card, fake pending checklist/progress, "100% verified", "certified", "Spendable Rewards" and ARAI
  claims removed (F5, F11, N18, N45); driver links to requests/history/vehicle/settings (N24); Landing link (C1). Checked in the
  browser (settings saved and kept after reload). Still open from the M7 blueprint: saved-ride alerts for manual rides (F7),
  leaderboard filter, approved-vehicle lock (N51), invented RC defaults (N44), full aria-live coverage (C10).
- **Client demo (plan §7 definition): BLOCKED** — the definition also requires both commute directions incl. evening from the gate,
  decline-then-accept, the one-tap flow (M6, **pending, no evidence**), the debug APK on the phone (**Android branch testing
  pending**) and the rest of the visible-feature clean-up (M7). M5 is done on its branch (§6a, not merged); M6 is not
  started; M7 is partly done (above).
- **Controlled LJ pilot: BLOCKED** — identity-data retention period, passenger and cross-institute policy, institute
  mapping (M5 is built; LJ's real gate list and institute codes are still needed), hosting, authorized mailbox test, push,
  signing, plus M6–M9. (The incident owner and campus security number are no longer needed: SOS is switched off, §6b.)

## 12. Next step

**9 Dec:** M5 is merged into `main` (`6ea3bff`). The owner still decides the real gate list, institute codes and
`PASSENGER_INSTITUTE_POLICY`, and approves the `migrate:affiliation` run on the live database (§13). The SOS switch-off (§6b)
is merged into `main` (PR #9, `63e64e2`). The one-admin change (§6c) is in its own PR; `main` deploys live, so the owner merges. Next
milestone: M6, which calls `assertEndpointsPermitted` for go-online and offer acceptance (the two `test.todo` cases). M6
touches the tracking screen, `LiveDriverToday` and `RoleLayout`, so it builds on `main` after the SOS change is merged.

Owner's instruction (3 Dec): finish, commit, push and review one task before starting the next. Priority for the 4 Dec
university review: M7 (visible-feature honesty and settings — the most visible open items F4, F5, F11, N18, N45), then a demo
run-through; then M5 (campus, gates, affiliation), M6 (one-tap live dispatch — reported only with its own passing evidence),
M8 (jobs), and the rest of M9 (phone checks over USB, release docs). Blueprints: `docs/release/blueprints/`. Owner decisions in
plan §2.

## 13. Rollback (current branch, local only)

- **Whole branch:** the branch is pushed but **not merged and not deployed** — `git switch main` locally; production and
  `main` (which Lovable syncs) are unaffected. Do not force-push or rewrite pushed commits (Lovable history); undo with
  `git revert` commits instead.
- **M5 (branch `feat/m5-campus-affiliation`, not merged):** until it is merged nothing on `main` changes. After a merge, undo
  with `git revert 0bfeac7 63dc713 34e9216 c930544 d8ce2e1 8835bdf 4563ce1` (test/evidence/doc commits `c087250`, `f5a5450`
  and the docs commit can stay). Data is additive: `User.affiliation` (+ index on `affiliation.status`),
  `StudentMaster.instituteCode`, `Ride/RecurringTemplate` location `gateId`, `RecurringTemplate.needsAffiliationReview` /
  `affiliationReviewReason` (+ index); audit actions `AFFILIATION_ASSIGNED`, `AFFILIATION_REVOKED`,
  `AFFILIATION_REQUEST_REJECTED`, `ROSTER_IMPORTED`. Old code ignores these fields; routines the migration flagged would start
  generating again after a revert.
- **One admin (branch `feat/one-admin`):** `git revert d9dea7f` (and `9da0da2`); the demo then seeds four
  admins again. Nothing on the live server changes either way.
- **SOS switch-off (branch `feat/sos-switch-off`):** to undo after a merge, `git revert b7aacf2 1cc8a19` (and `c6da22b`, whose
  test expects the switch). To bring SOS back without reverting, set the two flags in §6b. No data was changed.
- **One change at a time** (newest first; docs/test/evidence commits are safe to keep):
  early M9 `git revert 8133da7` (after it, a production `npm run build` no longer refuses a missing `VITE_API_URL`) · N55
  `git revert 233544c` · second review `git revert 5f36975 85ac89e 6698016 455afc6` · first review `git revert 19c53df 3b7887e
  9ea51b6 754ca1e 8b0b5ae` ·
  N47 `git revert d9ae11e` · M4 `git revert 294c658 8d4e829 2317c9c c0a1fe8` · M3 `git revert fd175d1` · S4 `git revert f4c1f7b` ·
  N4 `git revert 0fb1896` · S1/N15/S7 `git revert 4564969` · earlier M2 `b19ad35 880a84d f98b029 b85f109` · N41 `cfdea58` · M1 `5647b56`.
- **Data (all additive):** `Ride.startedAt`; `User.otpPurpose`, `User.studentVerification`, `User.mfaPendingSecret`,
  `User.mfaPendingRecoveryCodes`, `User.mfaLastUsedStep`; `DriverProfile.adminRejectedAt`; `SOS.delivery` (+ index); new
  collections `documents.files` / `documents.chunks` (GridFS) and `document_purges`; from the review rounds:
  `Notification` status `superseded` and roster fields hidden from JSON, `SOS.delivery.email` states `sending` / `gave_up` /
  `stopped` with `claimedAt`, `SOS.statusVersion`, `document_legacy` records. No migration has been run on any shared database.
- **Operator steps on a real deployment (owner approval, in this order, each dry run first):**
  1. `npx tsx src/scripts/migrate-student-verification.ts` (then `--apply`) — includes the `rosterRecordId` backfill for
     accounts a reviewer approved earlier;
  2. `npx tsx src/scripts/register-legacy-document-decisions.ts` (then `--apply`) on the host that holds the legacy upload
     folders, so legacy files of already-decided records get their 30-day clock.
  3. (M5, after merge) `npm --prefix backend run migrate:affiliation` (dry run: prints what it would change), then
     `npm --prefix backend run migrate:affiliation -- --apply`. Users without affiliation → unassigned; roster holders whose
     record has an institute → verified; routines through a gate their driver may not use → flagged (no new rides) and queued
     for reviewers; nothing deleted. Run it only after the real gate list and institute codes are in `config/campus.ts`, and
     tell drivers beforehand that a reviewer must confirm their campus.
  All three refuse a non-local database unless `CONFIRM_DB=<database name>` is set. Break-glass only:
  `npx tsx src/scripts/reset-admin-mfa.ts --email <admin> --reason "<how identity was confirmed>"` (then `--apply`).
- **Before reverting on a shared database:**
  - `f4c1f7b` (S4): admins who enrolled under it have `enc:v1:` secrets and `rc1:` recovery codes the old code cannot read — they
    could not finish two-factor. First clear `mfaEnabled` / `mfaSecret` / `mfaRecoveryCodes` for those admins (owner-approved DB
    change) or keep the commit.
  - `fd175d1` (M3): documents uploaded under it live in GridFS; the old code only serves disk files, so they would show as missing
    and those users would need to upload again. Export GridFS first if they matter.
  - `b85f109`: codes issued while it was live are hashes the old code cannot read — users simply request a new code.
- **New environment variables:** (M5) `PASSENGER_INSTITUTE_POLICY` = `any_lj` (default) | `same_campus` | `same_institute`
  — an invalid value stops the server starting; M6 enforces it. Earlier: `ADMIN_MFA_REQUIRED`, `MFA_ENCRYPTION_KEY` (set it in production; if unset the key is derived
  from `JWT_ACCESS_SECRET`, and rotating that secret then means admins re-enrol), `DOCUMENT_STORE_CAP_MB`, `SOS_EMAIL_SINK`,
  `UPLOAD_ROOT` (temp/legacy upload folder; tests set their own). Web: **`VITE_API_URL` must now be an https URL for every
  production build** (Vercel Production *and* Preview) or the build stops on purpose; `CAP_SERVER_URL` (debug APK builds only,
  loopback/emulator/private LAN). CI (`.github/workflows/ci.yml`) runs on pushes to `main` and `release/**`.
- **Demo stack:** `Ctrl+C` on `npm --prefix backend run demo:stack` deletes the throwaway database; nothing else to undo.
