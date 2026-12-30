# GreenRide AI: issue ledger

_Branch `release/lj-demo-readiness` (local only; nothing pushed or deployed). Checked against **`19c53df`** on 3 Dec 2026._

> **9 Dec 2026:** the college decided to remove SOS. It is switched off (`HANDOVER.md` §6b), so the SOS rows (F1, F2, N14 as far
> as SOS email goes, N46) are closed as "feature removed"; the app offers only the phone's own call to 112.

> **14 Dec 2026:** re-checked on `main` @ `c187f37` and branch `fix/pre-handover-batch`. Fixed on that branch: F7, N52, U6,
> U11 (30 Dec: PR 17 fixed N52 and U6 the same way in `main`; the merge kept PR 17's code and this branch's U6 test). Found already fixed in the code: D7, C9, N13, N55, U12. The summary below is recounted from the rows. What is left, in
> order, is in [`START_HERE.md`](../../START_HERE.md) §6.

## What this is

This is the release's issue ledger. It lists every known issue in one place:

- plan §1 rows D1–D7, F1–F12, S1–S7, C1–C10 and N1–N26 (approved plan, rev 2);
- findings recorded in the HANDOVER checkpoints (N27–N50), recovered from the committed versions (`95f1799`, `b85f109`,
  `708cf49`, `35c6f84`, `249a0f0`) and from the current uncommitted copy;
- issues found when the M5–M9 blueprints (`docs/release/blueprints/`) re-checked the code at `19c53df` (N51–N58, plus
  unnumbered observations U1–U13);
- the two multi-agent reviews of the M2–M4 work.

`docs/release/HANDOVER.md` stays the checkpoint. This file only records status and the evidence behind it.

## Legend

**Priority** (as in the plan): **P0** before the client demo · **P1** before the pilot · **P2** should fix · **BL**
backlog (reason given) · **not set** = no priority was recorded for the finding · **—** = not applicable.

**Status**
- **Fixed**: a commit on this branch fixes it. The test or walkthrough that shows it is named. "Commit only" means no
  separate test or browser evidence was recorded.
- **Open**: the blueprint re-check at `19c53df` (or the HANDOVER) shows it is still present. "Open (… fixed)" means one
  named part is fixed and the rest is open.
- **In progress**: uncommitted work for it is in the working tree. Not counted as fixed. It is not built or tested
  unless the row names the build or test.
- **Owner decision**: waits on an open owner or LJ decision (plan §2).
- **Backlog**: deferred by the plan, with the reason.
- **Open (not verified)**: there is no evidence either way.

**Paths:** B = `backend/src/`, F = `GreenRidemainV1/src/`. Line numbers are at `19c53df`.

**Caveats**
- Other work is in progress in the working tree (re-review fixes in SOS, documents, admin user detail and tests; M9
  Android and API-address work). None of it is counted as a fix here.
- Full backend suite: 44 test files, 255/255 pass on `c0a1fe8` (HANDOVER §7). No full run after `c0a1fe8` is recorded in
  the commit messages; a full run of 273/273 on `19c53df` is recorded in HANDOVER §7.
- No device test of this branch is recorded (HANDOVER §1: Android testing not done).

## Summary

| Group | Rows | Fixed | Open | In progress | Owner decision | Backlog |
|---|---|---|---|---|---|---|
| Deploy D1–D7 | 7 | 2 | 3 | 1 | 1 | 0 |
| Feature F1–F12 | 12 | 6 | 3 | 0 | 1 | 2 |
| Security S1–S7 | 7 | 6 | 0 | 0 | 0 | 1 |
| Cleanup C1–C10 | 10 | 4 | 2 | 1 | 0 | 3 |
| New N1–N26 (plan) | 26 | 19 | 6 | 0 | 1 | 0 |
| New N27–N50 (HANDOVER) | 24 | 20 | 4 | 0 | 0 | 0 |
| New N51–N58, N63–N64 (blueprints, later) | 10 | 6 | 3 | 1 | 0 | 0 |
| Unnumbered U1–U13 (blueprints) | 13 | 3 | 10 | 0 | 0 | 0 |
| First review (#1–#44) | 44 | 44 | 0 | 0 | 0 | 0 |
| Re-review of those fixes | 26 confirmed, 1 refuted | 0 | 0 | 26 | 0 | 0 |

"Open" includes rows where one part is fixed: F2, F9, C4, N7, N14.

**P0 rows still open (fully or partly):** D3, F2, F9, N7, N8, N9, N14 (F2 and N14 only matter if SOS is switched back on).

## Deploy (D)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| D1 | Driver and ID documents were kept on the host disk (`private_uploads`) and lost on restart | P0 (privacy path) | Fixed | M3 | `fd175d1`; `document-store` test; `m3-documents-rbac` 9/9 PASS on `fd175d1` | Stored in private MongoDB storage (GridFS); survives a wiped disk locally. A restart on a real host is a pilot item: not verified. |
| D2 | Background jobs are plain `setInterval` timers; they stop while the host sleeps | P1 | Open | M8 | M8 blueprint §1: 6 timers in B `server.ts`, no lease, no last-run record, no catch-up | Hosting (always-on or disclosed sleep) is owner decision 5. |
| D3 | Debug APK is stale and opens the deployed site, not this branch | P0 if Android is demoed | In progress (built, not device-tested) | M9 | APK rebuilt 1 Dec (HANDOVER at `249a0f0` §8) still loaded the deployed site (M9 blueprint §1). A new debug APK was built on 3 Dec from `19c53df` plus the uncommitted tree, pointing at `http://localhost:8085` (`docs/release/evidence/m9-android/build.json`) | The debug-only Android changes are uncommitted. The new APK has not been installed or tested on a phone: not verified on a device. Release keystore is owner decision 7. |
| D4 | OTP and alert mail delivery cannot be checked without host access | P1 | Owner decision | M8 | M8 blueprint §1: Brevo mailer exists; only SOS records the provider message id | Needs a verified sender and an authorized test mailbox (owner decision 5). |
| D5 | In-memory socket maps; a second instance would duplicate jobs and split rooms | P1 | Open | M8 | M8 blueprint §1 | Also: no Socket.IO adapter, in-memory rate limits, per-process SOS retry flag, expiry and email outbox not claimed. Pilot limit: one instance. |
| D6 | Map and routing depend on public OSM tiles and OSRM | P2 | Open | M6 | M6-frontend blueprint §1 (F `GeoMap.tsx:575-577`, F `lib/api/geo.ts:151-160`) | Plan: disclose, and offer a list view without the map. |
| D7 | Frontend falls back to `localhost:5000` when `VITE_API_URL` is unset | P1 | **Fixed** | M0, M9 | `8133da7` (3 Dec): `build-env.ts` stops a production build unless `VITE_API_URL` is a public https address (test `build-env.test.ts`); CI runs that build. Re-checked 14 Dec | `lib/api-base.ts` still falls back to `localhost:5000`, in development only, on purpose. |

## Feature (F)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| F1 | SOS page claimed more than had happened after a tap | P0 | Fixed | M4 | `c0a1fe8`, `2317c9c`, `8d4e829`, `294c658`, `3b7887e`; `sos-status` 4/4 fail on `fd175d1`; `m4-sos-status` 12/12 PASS on `294c658` | No browser re-run is recorded after `3b7887e`. SOS files are being changed again by the re-review fixes. |
| F2 | No SMS; emergency contact unused; alert email skipped when `ADMIN_ALERT_EMAIL` is unset | P0 copy / P1 delivery | Open (copy fixed) | M4, M7 | Copy and honest email outcome ("not set up" stage, 112 first, "not a 24/7 service"): `c0a1fe8` | User-started share to the emergency contact is not built (M7 blueprint step 13, M7b). SMS is an owner item; the alert inbox target is owner decision 4. |
| F3 | Both password-reset pages were fake | P0 | Fixed | M2 | `b85f109`; `auth-otp-purpose`; real-UI reset on the demo stack (old password 401, new 200) | |
| F4 | Settings pages are fake; the backend `/auth/settings` exists but nothing calls it | P0 | **Fixed** | M7 | `2cf3ea4` (3 Dec): settings pages read and save `/auth/settings`; re-checked in the code 13 Dec. M7 blueprint §1 | Backend defects found too: client can set `emergencyContact.verified`; partial `uiPreferences` resets the theme; phones not validated; `sms` can be enabled though no SMS exists; name-lock 409 has no code; SAFETY in-app notifications dropped when in-app is off. |
| F5 | Fabricated community groups, events and weather | P0 | **Fixed** | M7 | `2cf3ea4`: fabricated groups, events and weather removed; re-checked 13 Dec. M7 blueprint §1 (F `student._app.community.tsx:35-68`) | The events page already shows "Coming soon". The dashboard `WeatherCard` already says "Coming soon. Live weather and traffic data are not connected." (F `components/ai/WeatherCard.tsx:6-7`); the made-up weather values remain only in the unused `LegacyWeatherCard` in the same file. The community groups are still made up. |
| F6 | Achievements are never awarded | BL | Backlog | — | Plan §1 | Kept hidden; nothing promises them. |
| F7 | Saved-ride alerts fire only from recurring generation, not from manual rides | P1 | **Fixed** (manual rides; see notes) | M7 | `fix/pre-handover-batch` `a6c9928`: publishing a ride by hand runs the alert matcher; the alert now links to `/student/ride/<id>` (it set a `data` field the schema does not have, so the link was lost for generated rides too). Test `ride-alerts-manual.test.ts`; failing-first in `evidence/pre-handover/` | Still open: alert notifications bypass preferences and the socket; the claim is not atomic; no visibility or women-only checks; no frontend can create an alert yet. |
| F8 | No push notifications | P1 if offered | Owner decision | — | Plan §2 decision 6 | Foreground-only, disclosed. |
| F9 | Made-up values: `85/70` score (backend); `98%` and `₹30` (frontend) | P0 | Open (frontend fixed) | M1, M6 | Frontend: `5647b56`. Backend `85 : 70` still at B `rideBooking.service.ts:460` at HEAD | Backend part is planned in M6 (S5). |
| F10 | Failed emails are retried only by hand | P1 | Open | M8 | M8 blueprint §1 | Also: no production code queues an email row; ID approve/reject emails are sent inline and reported "sent" even when nothing was sent; the immediate send races the retry; email can leave before commit; retry limit hard-coded at 3. |
| F11 | Pending page has a demo button and random progress | P0 | **Fixed** | M7 | `2cf3ea4`: demo button and random progress removed; re-checked 13 Dec. M7 blueprint §1 (F `student.pending.tsx:11-17,24-28,103-107`) | Also a false email promise, "2–5 minutes" and a dead support button. |
| F12 | Unused native plugins | BL | Backlog | — | Plan §1 | Native camera and haptics are in the next-version backlog. |

## Security (S)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| S1 | ID auto-approval compared the user with themselves; a substring name match scored 100 | P0 | Fixed | M2 | `4564969`, `8b0b5ae` (#34–#37); `verification-roster` 4/4 fail on `249a0f0` | The pilot needs LJ's real roster. |
| S2 | One-time codes stored in plain text | P0 | Fixed | M2 | `b85f109`; `auth-otp-purpose` | Plaintext codes issued up to 10 min before deploy are still honoured. |
| S3 | ID photo deleted before OCR; ID images on public URLs | P0 | Fixed | M3 | `fd175d1`; `document-store`; `m3-documents-rbac` (image not on host disk; re-encoded copy without EXIF) | Cloudinary is off the ID path. |
| S4 | Admin MFA optional with no UI; plaintext secret; unsalted recovery codes; no replay check | P0 bypass / P1 enforce | Fixed | M2 | `f4c1f7b`, `8b0b5ae` (#1–#3, #5); `admin-mfa` 6/6 fail on `0fb1896`; `m2-admin-mfa` 10/10 PASS on `f4c1f7b` | Production must keep `ADMIN_MFA_REQUIRED` on. Recovery codes made before `f4c1f7b` stay unsalted until the admin re-enrols (accepted limit). |
| S5 | Tokens kept in `localStorage` | BL | Backlog | — | Plan §1 | Documented trade-off; httpOnly cookies are in the next-version backlog. |
| S6 | One 20-per-15-min IP bucket covered all auth, including refresh | P1 | Fixed | M2 | `f98b029`; `auth-rate-limits` (fails on `708cf49`) | |
| S7 | Email OTP alone lets a student book; there was no roster flag | P1 | Fixed (state + badge) | M2 | `4564969`: separate `User.studentVerification`; drivers see "ID verified" or "LJ email only" | The passenger policy itself is owner decision 2 (default: LJ-email-verified students can ride). |

## Cleanup (C)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| C1 | Landing page links to the legacy `/app` route | P2 | **Fixed** (per commit) | M7 | `2cf3ea4` (its commit message lists C1; not re-checked 13 Dec). F `components/landing/Landing.tsx:615` at HEAD | |
| C2 | About 18 unused components | BL | Backlog | — | Plan §1 | Not this cycle. |
| C3 | Two forgot-password, four login and three register routes | P1 | Fixed (reset flow) | M2 | `b85f109`: one reset flow at `/student/forgot`; `/forgot-password` redirects; link on every sign-in page | The plan scoped only the reset flow. Duplicate login and register routes remain. |
| C4 | Shadowed start/complete/cancel handlers; commute routes mounted twice | P1 | Open (handlers fixed) | M1, M6 | Handlers removed in `5647b56`; double mount still at B `app.ts:89-90` at HEAD | M6 (S0) removes the bare `/api` mount. |
| C5 | Models with no routes | BL | Backlog | — | Plan §1 | |
| C6 | Repository clutter | BL | Backlog | — | Plan §1 | |
| C7 | Heatmap unlinked; exact pickups shown to every admin | P0 | Fixed | M3 | `fd175d1`, `9ea51b6` (#16); `admin-rbac-matrix`; `m3-documents-rbac` | Safety and System Admin only; ~1 km cells; a cell needs 3 distinct drivers. |
| C8 | Stale claims in project documents | P1 | Open | M9 | M9 blueprint §5c (more files than the plan listed) | |
| C9 | No CI | P1 | **Fixed** | M9 | `8133da7` (3 Dec): `.github/workflows/ci.yml` runs the Backend, Web, Android and demo-stack checks on every pull request (seen on PRs 12–15) |  |
| C10 | Weak accessibility: few labels, no live regions | P1 | In progress | M7, M9 | PR #12 `6120eb3`: login and sign-up errors on all auth pages are announced (`FormAlert`/`LiveStatus`); other screens not yet. M7 blueprint §1: `aria-live` in 2 files only; auth error areas have no live region | Partly better: `role="alert"` now in about 27 files. |

## New findings (N)

### N1–N26 (plan §1)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| N1 | A reset code passed `verifyOtp`, reactivating suspended users and skipping admin MFA | P0 | Fixed | M2 | `b85f109`; `auth-otp-purpose` 4/5 fail on `95f1799` | |
| N2 | Starting a ride boarded everyone; the boarding code gated nothing; NO_SHOW was unreachable | P0 | Fixed | M1 | `5647b56`; `rides-boarding-gate`; `m1-final` PASS on `d9ae11e` (no-show rider: 0 points) | |
| N3 | `/submit` re-verified a revoked driver and granted the DRIVER role | P0 | Fixed | M2 | `880a84d`; `driver-submit-guard` | |
| N4 | `fullName` editable, defeating the roster match | P0 | Fixed | M2 | `0fb1896`, `8b0b5ae` (#4, #32, #36); `account-name-lock` 3/4 fail on `4564969` | |
| N5 | Driver auto-verified from placeholder licence scores, random RC and default names | P0 | Fixed | M2 | `880a84d`; `driver-submit-guard` | Invented vehicle defaults on unread RC remain: see N44. |
| N6 | Onboarding showed fake success, defaulted to VERIFIED and filled hard-coded identities | P0 | Fixed | M2 | `b19ad35` (UI; no automated test) | False claims on the ID upload page remain: see N45. |
| N7 | Radar exposed driver id, route endpoints and home position | P0 | Open (stop-gap fixed) | M1, M6 | Stop-gap `5647b56` (radar REST and socket payload tests) | M6-backend blueprint §1: with no GPS the marker falls back to the ride source (often home) at ~110 m; scheduled rides included; stale GPS counts as live; socket sends every sample with `rideId`. |
| N8 | Broadcast dispatch does not work and is unsafe | P0 | Open | M6 | M6-backend blueprint §1 | Wrong direction pairing; no transaction; racy duplicate check (500); no cap; exact pickup sent to all; BROADCASTING never expires; any of the driver's rides can be used; one reject closes it for all; drivers never see it. |
| N9 | En-route or ongoing rides cannot accept a booking | P0 (live) | Open | M6 | M6-backend blueprint §1 (B `rideBooking.service.ts:94-102,609-610,672-688`) | |
| N10 | Booking events emitted before commit and repeated on retry | P0 (trip) | Fixed | M1 | `5647b56`; `rides-emit-after-commit` (`ride_accepted` sent twice on `94aa1b4`) | Deviation: local development without a replica set still falls back to non-atomic writes; production and tests fail closed (HANDOVER `249a0f0` §5). Duplicate request → 409: not verified. |
| N11 | Suspension did not disconnect live sockets | P1 | Fixed | M2 | `f98b029`; `admin-suspend-sockets` | |
| N12 | Admin RBAC gaps: heatmap, analytics, roster, exact location and phone, SOS detail and chat open to any admin | P0 | Fixed | M3 | `fd175d1`, `9ea51b6`; `admin-rbac-matrix`; `m3-documents-rbac` 9/9 | Full endpoint matrix is partial (HANDOVER §10, A1). |
| N13 | Roster CSV rejected; header alias bug; no institute field | P0 for live | **Fixed** | M5 | M5, PR 8 (`d8ce2e1`): CSV accepted on the roster route, header aliases fixed, institute field added; test `roster-import.test.ts`. Re-checked 14 Dec |  |
| N14 | OTP logged in plain text; email functions returned `true` when nothing was sent | P0 (SOS) | Open (SOS part fixed) | M4, M8 | SOS: `c0a1fe8` (simulated is never "sent") | M8 blueprint §1: OTP still in the non-production simulation log (B `email.service.ts:96`); notification email recorded `SENT` while simulated. |
| N15 | Admin ID decision never updated the User | P0 | Fixed | M2 | `4564969`, `8b0b5ae` (#33); `verification-roster` | |
| N16 | Register page showed the wrong domain hint | P1 | Fixed | M2 | `b19ad35` (UI; commit only) | |
| N17 | Track page invented passenger GPS, a fake call and a family link that could not open | P0 | Fixed | M1 | `5647b56` (commit only) | No test or walkthrough checks this. Related residual: invented map markers when a location is unknown (U9). |
| N18 | Misleading claims: ARAI, "CO₂ offset", "Spendable Rewards", SOS "24/7" and "100%" tiles | P0 | **Fixed** | M4, M7 | `2cf3ea4`: ARAI, "CO₂ offset" and "Spendable Rewards" wording removed (no match in the web code 13 Dec); tiles `c0a1fe8`. Tiles: `c0a1fe8` | M7 blueprint §1: the rest remains, plus new "100%" and "260+" claims on login, profile and driver pending pages. |
| N19 | Silent home default; campus coordinates differ between B and F; server-local time zone; paused routines never resume | P1 | Open | M5, M8 | M5 blueprint §1a–b; M8 blueprint §1 | On a UTC host the generator drops the series end date. The UI side of "never resume" is N52. |
| N20 | Typing "lj" placed the rider at LJ; UTC date; local 08:00 default | P0 | Fixed | M1 | `5647b56` (commit only) | No test or walkthrough checks this; the M6-frontend blueprint re-read the code (exact match only, F `lib/location-presets.ts:103-125`). Related residual: an unmoved map pin can still be confirmed at LJ (U8). |
| N21 | Direct request stored the ride's source instead of the rider's pickup | P0 (trip) | Fixed | M1 | `5647b56`; M1 test "request records rider's own pickup/drop" (stored "LJ University Main Gate" on `94aa1b4`) | |
| N22 | Boarding code comments say "Plaintext is NEVER stored", but an AES-256-GCM copy that can be decrypted is stored with the hash | P2 | Open | — | HANDOVER §8 (listed open); B `services/rideExecution.service.ts:151,204` (comments) vs `:205` (`rideOTPEncrypted`, key from `BOARDING_OTP_SECRET`, `:21-28`) | The copy lets the passenger see the active code again; anyone with the database and that secret can read it. Hash and copy are cleared on boarding (`:282`). Plan: document. |
| N23 | Resending a code cleared the brute-force lockout | P1 | Fixed | M2 | `b85f109`; `auth-otp-purpose` | |
| N24 | Driver vehicles, settings and history pages are unreachable | P1 | **Fixed** (per commit) | M6, M7 | `2cf3ea4` (its commit message lists N24; not re-checked 13 Dec). M7 blueprint §1 | The pages now show live data, but nothing links to them. |
| N25 | ESLint config does not ignore `android/`, so lint takes over 5 min | P2 | Owner decision | M0 | HANDOVER `249a0f0` §5 | The config-protection hook blocks the edit. Workaround: `npx eslint . --ignore-pattern "android/**"`. |
| N26 | Admin document views audited only with `audit=1` | P0 (privacy path) | Fixed | M3 | `fd175d1`; rewritten N26 test | Thumbnails included. |

### N27–N50 (HANDOVER checkpoints)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| N27 | Admin routes passed a rate-limit option the installed version rejects; error at every boot | P1 | Fixed | M2 | `f98b029` (commit only) | |
| N28 | Student sign-in showed Google and "Campus SSO" buttons with no handler | P0 | Fixed | M2 | `b85f109` (commit only) | |
| N29 | 401s on `/auth/*` skipped token refresh, signing users out 15 min after login | not set | Fixed | M1 | `5647b56`; 2 web refresh-path tests fail under the old rule | |
| N30 | An unexpired code could revive a cancelled booking | not set | Fixed | M1 | `5647b56`; M1 test "unexpired code cannot revive a cancelled booking" (200 instead of 409 on `94aa1b4`) | |
| N31 | Re-starting after a mid-trip arrival could expire an in-progress trip | not set | Fixed | M1 | `5647b56`; M1 test "resuming after mid-trip arrival never expires the trip" (400 instead of 200 on `94aa1b4`) | |
| N32 | Driver manifest never showed anyone as boarded | not set | Fixed | M1 | `5647b56`; `m1-final` manifest row shows "Boarded" | The test case passed on both commits (regression guard). |
| N33 | Toast container never mounted, so every toast was invisible | not set | Fixed | M1 | `5647b56`; toasts recorded in `m1-no-show` | |
| N34 | `npm test` needed a private `backend/.env` | — | Fixed | M0 | `68b8e50` (runner supplies throwaway secrets) | |
| N35 | Local auto-seeder force-verifies every driver and loads the private roster into any fresh local database | P1 | Open | M2, M3 | HANDOVER §8 | The demo stack opts out (`DISABLE_AUTO_SEED`, `68b8e50`). Related: N55. |
| N36 | Track page claimed "dispatch notified", "Campus Security" and "arterial road" | not set | Fixed | M1 | `5647b56` (commit only) | No test or walkthrough checks this. |
| N37 | Driver sign-in example email was a non-LJ address | P2 | Fixed | M2 | `b19ad35` (UI; commit only) | |
| N38 | Search score gives free points with no time or preferences, producing "100% match" | P2 | Open | M6, M7 | HANDOVER §8 | |
| N39 | Forms used before hydration submit natively (harmless reload; no data in the URL) | P2 | Open | M7 | HANDOVER §8 | |
| N40 | No description found | not set | Open (not verified) | — | HANDOVER §8 lists N40 as open "from the previous checkpoint" | No committed HANDOVER, commit message or blueprint describes it. The author should restore its description or retire the number. |
| N41 | Rider tracking never joined the live ride room after acceptance | not set | Fixed | M1 | `cfdea58`; `m1-no-show` failed at "track" on `b85f109`, PASS on `cfdea58` | |
| N42 | Sign-in response for an MFA admin carried the TOTP secret | P0 | Fixed | M2 | `f4c1f7b`; `admin-mfa` case "secret must not be in the response" fails on `0fb1896` | |
| N43 | MFA verify rate limit shared by every admin on one network | P1 | Fixed | M2 | `f4c1f7b`, `8b0b5ae` (#1) | |
| N44 | Unread RC creates a vehicle with invented make, model, fuel and seats | P1 | **Fixed** | M6, M7 | PR #12 `fbb7b0a`: an unread RC stores "Not read from RC", never an invented make/model. M7 blueprint §1 (B `controllers/driverVerification.controller.ts:248-253`) | Affects CO₂ figures and what passengers see. |
| N45 | ID upload page claims database verification and shows fake progress | P2 | **Fixed** (per commit) | M7 | `2cf3ea4` (its commit message lists N45; not re-checked 13 Dec). M7 blueprint §1 (F `student.id-upload.tsx`) | Placeholders look like real names and enrolment numbers. |
| N46 | A resolved SOS restored after reload hid the SOS button for 24 h | P0 | Fixed | M4 | `294c658`; `m4-sos-status` 12/12 PASS on `294c658` | |
| N47 | Late-evening "today" search missed rides leaving just after midnight | P1 | Fixed | M1 | `d9ae11e`; `ride-search-midnight` 1/2 fails on `321fb77`; `m1-final` PASS on `d9ae11e` | Failure kept in `evidence/m1-n47-failure-321fb77/`. |
| N48 | Rider tracking screen showed two different ETAs and distances | P2 | Fixed | M1 | `d7c60e5` (commit only) | No test or browser run recorded: not verified in the UI. |
| N49 | A test deleted `backend/private_uploads` on every run | — | Fixed | M3 | `ba2bbeb`; `754ca1e` (#42) | The folder's former contents are unknown and not recoverable from git (HANDOVER §5). |
| N50 | Temp upload folder not re-created after deletion; uploads failed until restart | P2 | Fixed | M3 | `fd175d1` (commit only) | |

### N51–N58 (found by the blueprints at `19c53df`)

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| N51 | An approved vehicle's plate and seat capacity can be edited without re-review | P1 | **Fixed** | M7 | PR #12 `fbb7b0a` + `b54c4de`: an approved vehicle answers 409 `VEHICLE_APPROVED_LOCKED` (a reject/revoke during OCR still answers 403); `driver-vehicle-lock.test.ts`. M7 blueprint §1 (its N51): B `driverVerification.controller.ts:271-273,294-316` | Plan: 409 `VEHICLE_APPROVED_LOCKED`. |
| N52 | Paused-commute badge reads the wrong field, so a paused routine can never be resumed from the UI | not set | **Fixed** | M8 | PR 17 (`672c9c2`, `97fa369`): the card reads `template.status === "PAUSED"`; test in `commute-routes.test.ts` ("the profile says whether the routine is paused…"). `fix/pre-handover-batch` had the same fix; the merge kept PR 17's | The server half of N19 (paused routines never resume on their own) is still open (M8). |
| N53 | Phone or native app cannot reach the API (hard-coded `:5000`, or `localhost` on the phone) | P1 | In progress | M9 | M9 blueprint §1 (its N51) | `DEMO_SCRIPT.md` says a phone browser on the same Wi-Fi works; that is false today. Uncommitted `api-base.ts` and its test are in the tree: not verified. |
| N54 | Geolocation is blocked on a plain-http LAN origin (not a secure context) | P1 | Open | M9 | M9 blueprint §1 (its N52) | Planned device path: USB with `adb reverse` to `http://localhost`. Wi-Fi mode has no GPS, and its evidence must say so. |
| N55 | The test runner loaded the private roster file into throwaway test databases when `backend/private_data/ljStudents.json` exists | not set | **Fixed** | M9 | `233544c` (3 Dec): the runner pins `STUDENT_MASTER_SEED_FILE` to an empty synthetic roster; test `runner-roster-isolation.test.ts`. Re-checked 14 Dec | When the file was present on the machine, each test database loaded it. Nothing left the machine: the databases are local and deleted after each run. |
| N56 | Every socket client keeps the token it started with, so reconnects after 15 min fail | P1 (live) | Open | M6 | M6-frontend blueprint §1 (its N51): 7 separate `io()` calls | |
| N57 | Route-local error handlers drop `ApiError.code`, so the UI cannot branch on error codes | not set | Open | M5, M6 | M6-frontend blueprint §1 (its N52); M5 blueprint §1c (B `ride.routes.ts:76-81`, `rideBooking.routes.ts:147-157`) | F `ApiRequestError` has no `code` field either. |
| N63 | Live booking: after accepting, the driver never receives the passenger's pickup. The manifest returns no pickup (B `services/rideBooking.service.ts:62-64`), so the driver's map labels the ride's own start point "<name> (Pickup)" (F `components/driver/LiveDriverToday.tsx:216-219`). The offer sheet promises "exact pickup are shared once you accept" (F `components/live/LiveOfferSheet.tsx:134`) | P0 (demo wording) / P1 (live) | **Fixed** | M6 | `93378a2`: the manifest returns `pickupLocation` while the booking is confirmed and not boarded (null after); the Today map marks it, with no fallback to the ride's start; the passenger list shows "Pickup: …". Failing first 3/3 → pass (`live-dispatch` N63, `rides-boarding-gate`), `evidence/driver-pickup/` | Found by the fact-check of `DIRECTOR_PRESENTATION.md` (10 Dec). Checked in the browser on the demo build (marker and list), and `m6-live-commute.mjs` 1/1 |
| N64 | A saved commute keeps the exact home point the driver picks (B `services/recurringTemplate.service.ts:584-588`), and every scheduled ride generated from it uses that point as its start or end (`:266`, `:329-330`), which students see in Find a Ride. Only live sessions snap home to a 500 m area. Plan row R5 says "never public" | P1 (privacy) | **Fixed** | M6 | `d041c33`: generated rides use a ~500 m home area (the same grid point as going online) or the public meeting point within 50 m, never the typed address; route points and stops inside the home area are left out, whichever end the home is. Failing first → pass (`live-session` N64 ×2), `evidence/driver-pickup/` | Found by the same fact-check (10 Dec); the route/stop part by an independent review. The template keeps what the driver saved (driver-only). **Rides generated before this change keep their old start until they depart (≤ 14 days)** |
| N58 | Every completed booking shows a hard-coded "+20 Green Points · ~1.2 kg CO₂" | not set | **Fixed** | M6 | PR #12 `682b148`: hard-coded Green Points/CO₂ removed from the remaining views (the booking path was fixed earlier). M6-frontend blueprint §1 (its N53); F `BookingWorkspace.tsx:360` | |

### Unnumbered observations from the blueprints (U1–U13)

U labels are temporary references, not ledger IDs. Give each an N number when it is triaged (next free: N59).

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| U1 | Booking unique index `{rideId, passengerId}` is not partial: a passenger who cancelled can never book that ride again | not set | Open | M6 | M6-backend blueprint §1; B `models/booking.model.ts:145` at HEAD | |
| U2 | Driver en-route and arrived actions are not wired in the frontend | not set | Open | M6 | M6-backend blueprint §1; HANDOVER `249a0f0` §5 deviation | M1 item moved to M6. |
| U3 | An SOS alert email left in `sending` (process died mid-send) is never retried | not set | Open | M8 | M8 blueprint §1 (no timestamp on `sending`; retry selects only `failed`) | SOS files are being changed by the re-review fixes; not re-checked. |
| U4 | Ride expiry swallows its errors and returns 0 | not set | Open | M8 | M8 blueprint §1 | |
| U5 | Readiness reports only the database and transactions, not jobs | not set | Open | M8 | M8 blueprint §1 | |
| U6 | ID approve/reject emails insert the name and reason into HTML unescaped | not set | **Fixed** | M8 | PR 17 (`53d99d8`): `escapeHtml()` for names, reasons and the notification title, message and link. Test from `fix/pre-handover-batch` (`67ea072`) in `email-brevo.test.ts`; failing-first in `evidence/pre-handover/` |  |
| U7 | Recurring generator does not check that the driver owns the vehicle | not set | Open | M8 | M8 blueprint §2.8 | |
| U8 | An unmoved map pin starts at LJ and can be confirmed as the pickup | not set | Open | M6 | M6-frontend blueprint §1 (F `LocationMapPicker.tsx:30-31` and `:65-66` default the pin to LJ; `:99-106` confirms it unchecked) | Related to N20 and P6. |
| U9 | Invented map markers when the route or passenger location is unknown | not set | Open | M5 | M5 blueprint §1b, step 20 (F `track.$id.tsx:538,546`; `LiveDriverToday.tsx:192-194`) | Related to N17. |
| U10 | Leaderboard shows a missing user as a placeholder "Campus Rider" | not set | Open | M7 | M7 blueprint §2.3 | |
| U11 | Backend `.env.example` lacks several variable names in use | not set | **Fixed** | M9 | `fix/pre-handover-batch` `ce09bd4`: `PASSENGER_INSTITUTE_POLICY` added. Every other name the server and the web app read is listed (checked 14 Dec against `process.env.*` and `import.meta.env.*`) | Names only. |
| U12 | HANDOVER says PR #5 is still open | not set | **Fixed** | M9 | `HANDOVER.md` §1 now says PR 5 was merged into `main` (`82fddd5`). Re-checked 14 Dec | Document fix only. |
| U13 | `lastDbSyncMap` in the socket server is never pruned | not set | Open | M8 | M8 blueprint §1 (part of D5) | |

## Review findings

### First multi-agent review of M2–M4 (2–3 Dec)

Six reviewers by area; every finding was checked by independent skeptics. **44 confirmed, 4 refuted** (auth/MFA 5 ·
documents/privacy 8 · admin RBAC/realtime 7 · SOS honesty 12 · identity/search 8 · tests/scripts safety 8). All 44 are
fixed (HANDOVER §9). Issue lines below come from the fix commit messages and HANDOVER §9; the reviewers' own write-ups
are not in the repository. Priorities were not recorded.

| Fix commit | Findings | Failing-first |
|---|---|---|
| `8b0b5ae` | #1–#5, #32–#37, #39 | On `035ebd7`: the 7 new or changed cases fail; the 14 unchanged pass |
| `754ca1e` | #6–#13, #38, #41–#43 | On `8b0b5ae`: #6/#7, #8, #9/#12 and #11 fail; #10 cannot be shown on the old code |
| `9ea51b6` | #14–#16, #18, #19 | On `754ca1e`: the 4 new or changed cases fail; the 4 unchanged pass |
| `3b7887e` | #17, #20–#31, #40 | New `sos-status` cases; no failing-first count or browser re-run is recorded: not verified |
| `19c53df` | #44 | Harness change |

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| #1 | Second MFA verify route used a limiter keyed on an email the caller chose | — | Fixed | M2 | `8b0b5ae` | Now on the per-account limiter. |
| #2 | One TOTP step, failure count or recovery code could be used by parallel requests | — | Fixed | M2 | `8b0b5ae` | Claimed atomically. |
| #3 | A secret that no longer decrypts gave a 500 and blocked sign-in | — | Fixed | M2 | `8b0b5ae` | Clear 409; recovery codes still work. |
| #4, #32 | A pending student-ID review did not lock the account name | — | Fixed | M2 | `8b0b5ae` | |
| #5 | An admin with working two-factor could replace it from a session | — | Fixed | M2 | `8b0b5ae` | Another System Admin resets it. |
| #6 | A review decision started the 30-day clock for the owner's other documents | — | Fixed | M3 | `754ca1e` | |
| #7, #8 | A record back in review (including a front-only re-upload) kept its deletion clock | — | Fixed | M3 | `754ca1e` | |
| #9 | New files stayed when a later step failed; replaced files removed only at response end | — | Fixed | M3 | `754ca1e` | |
| #10 | Temp uploads stayed after a failed request (e.g. OCR crash) | — | Fixed | M3 | `754ca1e` | Removed at response end; 10-min sweep. |
| #11 | Legacy disk documents did not follow retention and replacement rules | — | Fixed | M3 | `754ca1e` | |
| #12 | PDFs accepted for identity documents (metadata and embedded EXIF cannot be stripped) | — | Fixed | M3 | `754ca1e` | PDFs refused. |
| #13 | Storage failures reported as "unreadable image" | — | Fixed | M3 | `754ca1e` | Now 503. Accepted limit: the 100 MB cap can be exceeded by concurrent uploads × ~250 KB. |
| #14 | Analytics top places could point at one driver's home | — | Fixed | M3 | `9ea51b6` | Listed only with 3 or more distinct drivers. |
| #15 | Admin user detail showed SOS text and ride addresses to Support and Reviewer | — | Fixed | M3 | `9ea51b6` | |
| #16 | Heatmap threshold counted rides, so one commuter's home stayed visible | — | Fixed | M3 | `9ea51b6` | Now 3 distinct drivers. |
| #17, #24 | The reporter did not always get the reporter view (no staff names, no provider errors) | — | Fixed | M4 | `3b7887e` | |
| #18 | A read-only System Admin in SOS ride chat sent typing signals | — | Fixed | M3 | `9ea51b6` | |
| #19 | Admin UI lacked "Correct name" and the Safety Operator SOS-chat reply the server allows | — | Fixed | M3 | `9ea51b6` | |
| #20 | Staff screens did not react to the live SOS alert, so "alerted on screen" was not true | — | Fixed | M4 | `3b7887e` | |
| #21–#23 | SOS email retries not atomic, not bounded, and continued after a staff response | — | Fixed | M4 | `3b7887e` | At most 5 attempts; new states sending, gave_up, stopped. |
| #25 | The reporter's confirmation waited on the mail provider | — | Fixed | M4 | `3b7887e` | |
| #26 | Before staff alerts were recorded, the page could say no staff could receive it | — | Fixed | M4 | `3b7887e` | `recordedAt` shows "Alerting…". |
| #27 | A live update about another alert replaced the open one | — | Fixed | M4 | `3b7887e` | |
| #28, #29 | In-ride and driver SOS showed stages the server had not recorded; leftover dispatch copy | — | Fixed | M4 | `3b7887e` | Driver SOS now sends GPS and falls back to a standalone SOS. |
| #30 | Ride and category pickers stayed hidden after the last alert closed | — | Fixed | M4 | `3b7887e` | |
| #31 | Wording named only Safety Operators, though a System Admin may act | — | Fixed | M4 | `3b7887e` | Now "GreenRide safety staff". |
| #33 | Approve or reject could act on a closed or older submission | — | Fixed | M2 | `8b0b5ae` | 409; an older waiting submission is superseded. |
| #34 | One roster record could verify more than one account | — | Fixed | M2 | `8b0b5ae` | |
| #35 | Roster data (name, number, mobile) was returned to the uploader | — | Fixed | M2 | `8b0b5ae` | |
| #36 | The account name could add words the roster lacks | — | Fixed | M2 | `8b0b5ae` | |
| #37 | Name fallback did not escape regex characters | — | Fixed | M2 | `8b0b5ae` | |
| #38, #41, #42 | Tests could touch `backend/private_uploads` and pick up settings and mail transports from `backend/.env` | — | Fixed | tests | `754ca1e` | Own `UPLOAD_ROOT`; runner and helpers pin settings. |
| #39 | MFA tests were flaky at TOTP step boundaries | — | Fixed | tests | `8b0b5ae` | Pinned to fixed time steps. |
| #40 | Legacy phase-6a SOS email-failure check never reached its stub | — | Fixed | M4 | `3b7887e` | Its re-run was declined by the environment's safety check and not worked around; `sos-status` covers the behaviour. |
| #43 | A fixed sleep before checking the replaced file | — | Fixed | tests | `754ca1e` | |
| #44 | A failed harness run could overwrite committed evidence | — | Fixed | tests | `19c53df` | Harnesses write to a temp folder; only a passing run replaces evidence. |

### Re-review of the first review's fixes

| ID | Issue | Pri | Status | Milestone | Fixing commit(s) or evidence | Notes |
|---|---|---|---|---|---|---|
| RR | A second review of `8b0b5ae` … `19c53df` found **26 confirmed, 1 refuted** | not set | In progress (fix in progress) | M2–M4 | None committed yet | The re-review findings and fixes are recorded in `docs/release/HANDOVER.md` §9 (being written). Uncommitted changes are in the tree for SOS, documents, admin user detail, driver verification, and the MFA, RBAC, roster and SOS tests. Any first-review row above may be reopened by it. No results are claimed here. |
