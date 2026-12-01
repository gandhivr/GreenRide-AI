# GreenRide AI — Release handover (checkpoint after M0 + M1)

_Updated 1 Dec 2026. Durable checkpoint: what changed, evidence, open blockers, next step, rollback._

## 1. Where things stand

| Item | Value |
|---|---|
| Branch | `release/lj-demo-readiness` (local only — **nothing pushed**) |
| Base | `fix/standalone-sos` @ `50b6930` + `origin/main` @ `d124e6c` (PR #4) merged → **`94aa1b4`** (M0 baseline commit) |
| Commits on top (oldest → newest) | `f47fb8e` style (Prettier, web files touched in M1) · `68b8e50` M0 tooling · `5647b56` M1 fixes · `95f1799` M0/M1 docs + evidence · `d4dbd6c` style (Prettier, sign-in pages) · `b85f109` M2 codes + password reset · **`cfdea58` N41 live-tracking fix + E2E no-show mode** |
| Untouched (not ours) | `GreenRidemainV1/src/routeTree.gen.ts` (line-ending drift only), `graphify-out/*` (graphify hook), untracked `PROJECT_OVERVIEW_AND_STATUS.md` |
| Open PR | gandhivr/GreenRide-AI#5 (standalone SOS) — still open; this branch contains it |

## 2. M0 baseline (merged commit `94aa1b4`, before any change)

| Check | Result |
|---|---|
| Backend type-check `tsc --noEmit` | exit 0 |
| Backend tests `npm test` (isolated replica set) | **32 test files · 209 tests · 209 pass · 0 fail · 0 skipped** · 327 s |
| Frontend build `vite build` | exit 0 · 32 s (chunk-size warning only) |
| Frontend lint `eslint .` | > 5 min (walks `android/`). With `--ignore-pattern "android/**"`: 22 s, 33 825 problems — 31 770 are CRLF-only `prettier/prettier` artifacts of `core.autocrlf=true` (repo stores LF); real: 1 826 formatting, 179 `no-explicit-any`, 8 `no-empty`, 4 `no-constant-condition`, 1 `prefer-const`, 1 `no-unused-expressions`, 36 warnings |
| Earlier baseline on `50b6930` (pre-merge) | 204/204 pass |

## 3. M1 — smallest complete trip (commit `5647b56`)

### What changed
| ID | Fix | Where |
|---|---|---|
| N2 | Start boards nobody; only code-verified passengers complete + earn points; others NO_SHOW (notified); driver points only if someone boarded | `backend/src/services/rideExecution.service.ts` |
| N30 (new) | Unexpired code could revive a **cancelled** booking → status-checked conditional boarding | same |
| N31 (new) | Re-start after a mid-trip arrival could **expire** an in-progress trip → `Ride.startedAt`, resume skips window | same + `models/ride.model.ts` |
| N10 | Booking socket events queued and sent once **after commit** (were inside the transaction and repeated on retry) | `backend/src/services/rideBooking.service.ts` |
| N21 | Direct request stores the rider's own pickup/drop, validated against the route (≤ 10 km, pickup before drop); old clients keep old behaviour | same + new `services/routeGeometry.ts` |
| N32 (new) | Driver manifest never reported anyone as boarded (selected a virtual alias) → returns stored flag | same |
| N7 (stop-gap) | Radar REST + socket: no `driverId` or route endpoints; campus-only rides no longer broadcast city-wide | `services/ride.service.ts`, `socket.ts` |
| C4 | Removed unreachable start/complete/cancel handlers | `routes/ride.routes.ts` |
| N29 (new) | Every role layout calls `/auth/me`; 401s on `/auth/*` skipped the refresh → **users signed out 15 min after login** | `GreenRidemainV1/src/lib/ride-api.ts`, `session-refresh.ts` |
| N33 (new) | `<Toaster>` was never mounted → all **75** `toast()` messages in the app were invisible | `routes/__root.tsx` |
| N20 | Typed text fuzzily matched to presets ("lj" → LJ coordinates); UTC date; 08:00 local default | `routes/student._app.find.tsx`, `lib/location-presets.ts` |
| F9 (web) | Fabricated 98% score, ₹30 fare, invented ride card on radar pick | `routes/student._app.find.tsx` |
| N17 + N36 (new) | Track page: invented passenger GPS, fake "Calling driver…", family-share claim, "dispatch notified", "Campus Security" and "arterial road" claims | `routes/student._app.track.$id.tsx`, `components/map/LiveRideMap.tsx` |
| — | Driver completion dialog/toast say who boarded and who earns points; driver SOS wording honest | `components/driver/LiveDriverToday.tsx` |

### Evidence
**Failing-first** — the new tests run on the unmodified merged commit `94aa1b4` (temporary worktree):

| Test | On `94aa1b4` | On `5647b56` |
|---|---|---|
| starting a ride boards nobody … NO_SHOW, no points | ✖ booking `ongoing`, expected `confirmed` | ✔ |
| boards with code → completes, points exactly once (+ manifest shows Boarded) | ✔ (regression guard) | ✔ |
| unexpired code cannot revive a cancelled booking | ✖ `200`, expected `409` | ✔ |
| resuming after mid-trip arrival never expires the trip | ✖ `400`, expected `200` | ✔ |
| request records rider's own pickup/drop; rejects reversed/off-route | ✖ stored "LJ University Main Gate" | ✔ |
| accept announces once, only after commit, under retry | ✖ `ride_accepted` emitted **2×** | ✔ |
| radar REST has no driver id / endpoints | ✖ exposes `driverId` | ✔ |
| radar socket: no campus-only broadcast, no id/endpoints | ✖ broadcast campus-only ride with `driverId`, `source`, `destination` | ✔ |

**Suites on `5647b56`:** backend **217/217 pass** (34 test files, 296 s, isolated replica set) · web unit tests **16/16** (`npm test`, incl. 2 new refresh-path tests that fail under the old rule) · `tsc --noEmit` exit 0 (backend + web) · `vite build` exit 0 (21 s).

**Real-UI walkthrough ×5** — `node backend/e2e/m1-scheduled-trip.mjs --runs 5` on `5647b56`, demo stack (fresh DB),
Chrome, two isolated browser contexts, desktop viewport, geolocation **emulated by the harness**:
publish → find → request → accept → code shown → verify code → start → track → complete → points once.

| Run | Result | Total |
|---|---|---|
| 1 | PASS | 34.1 s |
| 2 | PASS | 26.9 s |
| 3 | PASS | 27.1 s |
| 4 | PASS | 26.4 s |
| 5 | PASS | 26.5 s |

Per-step automation time, min/median/max ms (includes 2 screenshots per step — not user-perceived latency):
sign-in 4764/4899/6584 · publish 3458/4066/8496 · find 3387/3518/3859 · request 987/1000/1044 · accept 1576/1632/1783 ·
code shown 3673/3782/4285 · verify 2436/2542/2788 · start 404/416/448 · track 3498/3769/3831 · complete 845/873/928 · points check 356/364/398.
Console errors: 0 in every run. Database cross-check after the runs: 5 rides, each `completed` with one `completed`
+ code-verified booking and **exactly 2 points rows** (rider + driver); a second `complete` returned 400 in every run.
Record: `docs/release/evidence/m1/summary.json`; key screenshots in `docs/release/evidence/m1/key/` (full sets kept locally).

**Before-fix reproduction** (browser pane, synthetic accounts, demo stack at `94aa1b4` code): start without the code →
booking `ongoing`, `otpVerified:false`; complete (footer showed "1 Riders (0 Boarded)") → rider **+30 points, 0.497 kg CO₂**.

Repeatable steps: [`docs/release/DEMO_SCRIPT.md`](DEMO_SCRIPT.md).

### M1 re-verification on the M2 code (requested 1 Dec, evening)
`node backend/e2e/m1-scheduled-trip.mjs --runs 1 --with-no-show` — Driver B publishes 2 seats; Rider One boards with
the code; Rider Two is accepted but never shows a code. Fresh demo stack, Chrome, **simulated GPS labelled on every
screenshot by the harness**.

| Commit | Result | Detail |
|---|---|---|
| `b85f109` (latest M2 commit at the time) | **FAIL at "track"** | Rider's tracking page never joined the live ride room after acceptance → new defect **N41** |
| **`cfdea58`** (N41 fixed; application code clean) | **PASS**, 36.9 s, 0 console errors | Rider One `completed`+verified, **exactly 1** points row (30); second complete → 400, still 1 row. **Rider Two `no_show`, 0 points rows**, notified "Trip closed: you were not marked on board". Driver B 1 row (40). Completion dialog said "1 of 2 passenger(s) verified on board"; toast "1 boarded passenger(s) credited … 1 not verified on board (no points)". |

Record: `docs/release/evidence/m1-no-show/summary.json` (+ `key/`). N41: riders open tracking while the request is
pending (room refused) and the page only retried on reconnect — now retries on `ride_accepted` / `ride_status_updated`
and when polling sees the accepted trip; tracking step now ~1 s.

## 4. Other findings recorded this session (not yet fixed)
| ID | Finding | Pri | Planned |
|---|---|---|---|
| N27 | `admin.routes.ts:94` passes `keyGeneratorIpFallback`, unknown to the installed `express-rate-limit` → validation error at every boot | P1 | M3 |
| N28 | Student sign-in shows "Sign in with Google" / "Campus SSO" buttons; no OAuth/SSO exists (to verify) | P0 (false control) | M2 |
| N34 | `npm test` needed someone's private `backend/.env` (JWT secrets) — **fixed in M0** | — | done |
| N35 | Local auto-seeder force-verifies every driver and loads the private roster into any fresh local DB (demo now opts out) | P1 | M2/M3 |
| N37 | Driver sign-in example email `aditi@iit.ac.in` (non-LJ) | P2 | M2 (with N16) |
| N38 | Search score gives free points when no time/preferences → "100% match" labels | P2 | M6/M7 |
| N39 | Forms used before hydration submit natively (`/driver/login?`); harmless reload, no data in URL | P2 | M7 |

## 5. Deviations from the approved plan (with reason)
- **N25 not done:** adding `android` to `eslint.config.js` ignores is blocked by the local `ecc` config-protection hook.
  Equivalent without config change: `npx eslint . --ignore-pattern "android/**"`. Owner decision needed.
- **D7 partly:** `GreenRidemainV1/.env.example` added; the fail-the-build-without-`VITE_API_URL` guard is moved to M9
  (it would break local builds that rely on the default).
- **Driver en-route/arrived buttons** not added in M1: not part of the 4-Dec walkthrough; backend endpoints exist. Folded into M6 (go-online flow).
- **Booking without transactions in local development** still falls back to non-atomic writes (production and tests fail
  closed); refusing in development would break every local setup without a replica set. The demo stack always uses transactions.
- A format-on-edit hook re-formatted the nine web files with the repo's own Prettier config; the formatting is
  isolated in `f47fb8e` so `5647b56` shows only logic changes.

## 6. Sign-off rows with evidence now (see plan §4)
P8 (scheduled search + direct request — real data, IST) · P11 (boarding code gates completion) · P12 (tracking, emulated GPS) ·
P15 (points exactly once) · R11 (code verify, start, complete, no-show) · P20 (radar stop-gap only; full privacy is M6).
All other rows remain **not signed**.

## 7. Verdicts at this checkpoint
- **Client demo: BLOCKED** — M1 walkthrough is repeatable (5/5), but identity trust (M2), document privacy + admin
  permissions (M3) and SOS honesty (M4) are still open and are in the demo path.
- **Controlled LJ pilot: BLOCKED** — all owner decisions in plan §2 are open (identity-data retention, passenger and
  cross-institute policy, institute mapping, incident owner, hosting, mailbox, push, signing).

## 8. M2 — identity & account trust (in progress)

**Done (slice M2a/M2b):**
- N1/S2/N23: one-time codes are HMAC-hashed and bound to account + purpose (`signup` | `reset`; key
  `OTP_HASH_SECRET`, else derived from the JWT secret). `verify-otp` only completes an **unverified sign-up**,
  never touches `accountStatus`, and gives one generic answer for unknown emails; `forgot-password` issues codes
  only to verified **active** accounts; reset issues no tokens and ends sessions; resend never clears a lockout.
  Legacy plaintext codes (≤ 10 min old at deploy) are still honoured for their own purpose.
- F3/C3: `/student/forgot` is a real two-step reset (email → code + new password); `/forgot-password` redirects
  there; "Forgot password?" now on driver and admin sign-in too (student + generic already linked).
- Evidence: `backend/tests/auth-otp-purpose.test.ts` — **4 of 5 fail on `95f1799`** (suspended account got a
  reset code; reset code signed an MFA admin in through verify-otp; stored code = plaintext; resend cleared the
  lockout), 5/5 pass after. `admin-bootstrap-login` updated to read the code from the simulated email.
  Real-UI check on the demo stack: driver sign-in → Forgot password → code from the simulated-email log → new
  password → "Password changed"; API: old password 401, new 200.
- Android baseline (M0 item): `cap sync` + `gradlew assembleDebug` **BUILD SUCCESSFUL** (1 min 55 s), new
  `app-debug.apk` 9.8 MB; synced config loads `https://greenride-ai.vercel.app`, cleartext off. It is a debug shell
  of the deployed site, not of this branch (M9 adds a debug-only server override for device tests).

**Done (slice M2c, commits `f98b029`, `880a84d`):**
- N11: suspend / block / reactivate / admin-role change disconnect the user's live sockets; chat re-checks standing.
- S6: per-purpose auth limits (sign-in 10/account/network, codes 10/account, register 5/email, refresh own bucket,
  generous per-network ceilings). N27: removed the express-rate-limit v8-only option (boot ValidationError gone).
- N3/N5: `/submit` refuses revoked or reviewer-rejected drivers (`DriverProfile.adminRejectedAt`); placeholder licence
  numbers, loose-format licence/RC strings, a missing expiry and unread names earn nothing; unread plates are stored
  as `UNREAD-<ts>`. Old test that asserted self-reinstatement rewritten.
- N28: Google / Campus SSO buttons removed (in `b85f109`).
- Tests added: admin-suspend-sockets (1), auth-rate-limits (2), driver-submit-guard (3).

**Done (slice M2d, commit `b19ad35`):** N6 — ID upload shows only the server result (no invented "100% AI verified",
no local "verified" flag on failure); driver onboarding no longer fills a real-looking identity ("mock OCR") or uses
one as a placeholder; the driver pending page starts neutral, not "VERIFIED 100". N16/N37 — email hints are
`you@ljku.edu.in`; register only calls an LJ address a recognised campus email.

**Remaining in M2 (in this order):**
1. S1/N15/S7 — passenger ID: auto-approve only when OCR enrollment **and** name match a roster record, else manual
   review; `User.studentVerification {status, rosterRecordId, reviewedBy, reason, at}` written by admin decisions;
   "ID verified" vs "LJ email only" badge for drivers; migration of old approvals.
2. N4 — `fullName` locked once roster-linked (admin correction with reason, audited).
3. S4 — admin MFA enrollment page, `ADMIN_MFA_REQUIRED` (on in production) enroll-only session, System Admin can
   reset another admin's MFA with a reason, salted recovery hashes, TOTP replay check.
4. Failing-first worktree run of the new M2 tests on `708cf49`; full backend suite; web tests and build.
Then M3 (document privacy + admin permissions, role-specific browser evidence) and M4 (SOS, role-specific evidence).

## 8a. Next step
Finish M2 (list above), then M3 — document privacy + admin permissions.

## 9. Rollback (current branch `release/lj-demo-readiness`, local only)
- **Whole branch:** nothing is pushed or deployed — switch back with `git switch fix/standalone-sos` (or `main`);
  the branch can be kept or deleted locally. Production is unaffected.
- **One change at a time** (newest first; each is self-contained):
  `git revert cfdea58` (N41 tracking join) · `git revert b85f109` (M2 codes/reset) · `git revert 5647b56` (M1 trip
  fixes). Formatting (`d4dbd6c`, `f47fb8e`), tooling (`68b8e50`) and docs (`95f1799`) commits are safe to keep.
- **Data:** no migration has been run. Additive fields only: `Ride.startedAt`, `User.otpPurpose` (both optional).
  After reverting `b85f109`, codes issued while it was live are hashes the old code cannot read — affected users
  simply request a new code (they expire in 10 minutes anyway).
- **Demo stack:** `Ctrl+C` on `npm --prefix backend run demo:stack` deletes the throwaway database; nothing else to undo.
