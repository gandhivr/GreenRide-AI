# Start here: GreenRide AI for the team

GreenRide AI is a free carpool app for LJ University students. Drivers offer seats, students request them, and safety and
verification are built in. `backend/` is the API (Node.js, Express, TypeScript, MongoDB, Socket.IO). `GreenRidemainV1/` is the
web and Android app (React 19, TanStack Start, Vite, Capacitor; synced with Lovable).

## 1. Where things stand (14 Dec 2026)

| Done and in `main` | Not built yet |
|---|---|
| M0 demo stack · M1 honest scheduled trip (boarding code, no-show, points once) · M2 account and identity security (hashed codes, real password reset, admin two-factor, roster-backed ID checks) · M3 private documents and admin permissions (the college keeps **one admin who can do everything** since 9 Dec, `HANDOVER.md` §6c) · M4 SOS (built, then **switched off by college decision on 9 Dec**; only a "Call 112" button remains, `HANDOVER.md` §6b) · M5 campus, gates and campus confirmation for drivers (the gate list is provisional until LJ confirms it) · **M6 one-tap live commute, core slice** (PR 11: go online, Ride now, ranked offers, first accept books; on in the demo stack, **off on the live site** through `LIVE_COMMUTE_ENABLED`). The driver gets the student's pickup after accepting, and students never see a driver's home (PR 14) · M7 real settings and honest pages, and its leftovers: N44, N51, N58 and sign-in messages for screen readers (PR 12); saved-ride alerts for manual rides (F7) and resuming a paused routine (N52) on branch `fix/pre-handover-batch` · part of M9 (CI on every pull request, Android debug target, release docs) | **M8 background jobs** · **M6 beyond the core slice** (`HANDOVER.md` §6d "Not done") · rest of M9 (phone testing, release checks) · screen-reader messages beyond the sign-in pages (C10) |

Live site: `greenride-ai.vercel.app` (Vercel project `greenride-ai`). API: `greenride-ai.onrender.com` (Render). Database:
MongoDB Atlas.

## 2. Read these, in this order

1. [`docs/release/PLAN.md`](docs/release/PLAN.md): the plan (milestones M0–M9, issue ledger, owner decisions, sign-off tables).
2. [`docs/release/HANDOVER.md`](docs/release/HANDOVER.md): what was done and its evidence, test results, rollback, operator
   steps and new settings (§13).
3. [`docs/release/blueprints/`](docs/release/blueprints/): detailed designs for M6, M7, M8 and M9 (M5's is kept for
   reference). Line numbers were checked on 3 Dec, so re-check them before editing.
4. [`docs/release/ISSUE_LEDGER.md`](docs/release/ISSUE_LEDGER.md) and [`docs/release/DEMO_SCRIPT.md`](docs/release/DEMO_SCRIPT.md).
5. **Presenting to the Director (14 Dec):** [`docs/release/DIRECTOR_PRESENTATION.md`](docs/release/DIRECTOR_PRESENTATION.md):
   preparation, running order, what to say, likely questions, fallbacks.

The many older documents in the top folder (reports, viva guides, `PROJECT_STATUS.md`, the project documentation) are
history and are partly out of date. Trust `docs/release/` first.

## 3. Run it on your laptop (no passwords or secrets needed)

**Install once:** Git, Node.js 24 and MongoDB Community Server 8.x. The scripts look for `mongod` at
`C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe`, then on `PATH`. Otherwise, set `MONGOD_BINARY` to its full path.

From the project folder:

```powershell
npm ci --prefix backend; npm ci --prefix GreenRidemainV1
```

**Terminal 1, the API:**

```powershell
npm --prefix backend run demo:stack
```

This starts the API on http://localhost:5055 with a throwaway database, synthetic accounts and simulated email. `Ctrl+C`
stops it and deletes that database.

**Terminal 2, the web app.** While coding (reloads on save):

```powershell
npm --prefix GreenRidemainV1 run dev -- --mode demo --port 8085 --strictPort
```

To present it (fast production bundle):

```powershell
npm --prefix GreenRidemainV1 run demo:build; npm --prefix GreenRidemainV1 run demo:serve
```

Open http://localhost:8085. The test accounts are in [`DEMO_SCRIPT.md` §2](docs/release/DEMO_SCRIPT.md); the password is
`GreenRideDemo#2026` and only works on the demo stack.

**Checks (the same ones CI runs):**

| What | Command |
|---|---|
| Backend type check and full test suite (starts its own temporary MongoDB, email blanked) | `cd backend; npm run lint; npm test` |
| One backend test file | `cd backend; node src/scripts/with-test-replica.mjs --test --test-concurrency=1 --test-timeout=120000 tests/<name>.test.ts` |
| Web type check, unit tests and lint | `cd GreenRidemainV1; npx tsc --noEmit; npm test; npm run lint:ratchet` |
| Web build on your laptop | `cd GreenRidemainV1; npm run build:dev` (`npm run build` refuses to build unless `VITE_API_URL` is a real https address, on purpose) |
| Browser walkthroughs (demo stack and web app running) | e.g. `node backend/e2e/m1-scheduled-trip.mjs --runs 1 --with-no-show`; the others are in `backend/e2e/` |

## 4. Rules that protect real people's data

- **Never commit or share `backend/.env`** (live email and database credentials) or **`backend/private_data/`** (the real
  student roster). Both are git-ignored, so keep it that way. Get the project with `git clone`, never as a ZIP of someone's folder.
- Test only with the synthetic `*@greenride.test` accounts on the demo stack. Never point local runs, tests or scripts at the
  live database. The migration scripts refuse a non-local database unless `CONFIRM_DB=<name>` is set, and only the owner decides that.
- Tests and the demo stack never send real email. Keep it that way.
- Live admins come from `ADMIN_EMAILS` on Render: a listed account becomes System Admin when it signs in. Removing an address
  later does **not** remove the rights (a System Admin demotes or suspends in the app), and an admin account no longer works
  as a rider account. Don't make your personal student account an admin.

## 5. How we work together

- **`main` is live.** Every merge redeploys Vercel and Render, and Lovable syncs `main`. Nobody pushes directly to `main`.
- **One task, one branch.** Start from the latest `main`, then make small commits (`feat(m5): …`, `fix: …`, `docs: …`), push,
  open a pull request into `main`, wait for green CI, let the other person look at it, and merge with **"Create a merge
  commit"**. Don't squash or rebase, so any single commit can still be reverted.
  ```powershell
  git switch main; git pull; git switch -c feat/<short-name>
  ```
- **Never force-push, rebase, amend or squash commits that are already pushed.** Lovable keeps its own history. Undo with
  `git revert`.
- Pull `main` before starting each task, especially after edits made in Lovable.
- `GreenRidemainV1/src/routeTree.gen.ts` is generated. Commit it only when you add or rename a route on purpose. Changes to it
  that are only line endings stay uncommitted.
- Finish, test and push one task before starting the next. Add a short checkpoint to `HANDOVER.md`: what changed, the
  evidence, and how to undo it.
- Live settings and live-database changes: make a backup first, do a trial run first, and the owner decides.

## 6. Who does what next (14 to about 27 Dec: gandhivr leads)

veer-shah-dev is away without a laptop until about 27 Dec. gandhivr owns `main` in that time: review, merge and decide.
Work in this order, one branch and one pull request per item (§5), with a failing test first, and update the item's row in
`ISSUE_LEDGER.md` when it is done:

1. **Merge `fix/pre-handover-batch`** once its CI is green: saved-ride alerts for manual rides (F7), resuming a paused
   routine (N52), escaped names in emails (U6), `.env.example` (U11), and this guide and the ledger brought up to date.
2. **The live-site steps in §7.** Only the owner can do them.
3. **M8 background jobs** (`docs/release/blueprints/M8.md`; re-check its line numbers first). The free Render server sleeps,
   and its `setInterval` timers stop with it. Smallest useful slice first: run each job once at start-up (catch-up) and
   record its last run, so readiness can show it (D2, U4, U5); a MongoDB lease so a second server can never run the same
   job (D5); a scheduled retry of failed emails (F10); paused routines that resume when they are eligible again (N19).
4. **M6 beyond the core slice**, safest first (`HANDOVER.md` §6d "Not done"): route and stop checks before reusing a ride,
   the radar rewrite (N7), the old broadcast path (N8), and the admin live-requests view.
5. **Smaller open rows** in `ISSUE_LEDGER.md`, for example: a student who cancelled can't book the same ride again (U1), an
   unmoved map pin can be confirmed as the pickup (U8), the "Campus Rider" placeholder on the leaderboard (U10), the
   "100% match" search score (N38), and the bare `/api` commute mount (C4).
6. **Before live commute is switched on for real students:** an end-to-end run on two real phones, the college confirms
   each driver's campus (§7), and the college decides `PASSENGER_INSTITUTE_POLICY` (`backend/.env.example`).

## 7. Live-site steps still open after pull requests 6 and 8 (owner)

Status on 14 Dec: these were not checked from here, because only the owner can see the Render and Vercel settings. The
duplicate Vercel project `green-ride-ai` still fails on every pull request (seen on PR 15), so that item is still open.
Tick each item when it is done.

- [ ] **Render:** keep `LIVE_COMMUTE_ENABLED` off (empty) until the checks in §6 item 6 are done.

- [ ] **Render:** set `MFA_ENCRYPTION_KEY` to a long random value and `ADMIN_MFA_REQUIRED=true`, **before any admin sets up
      two-factor**. Setting the key later breaks the two-factor setups made before it. To make a key:
      `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never commit the key or paste it in a chat.
- [ ] **Vercel project `green-ride-ai`:** its production build has failed since the merge, probably because `VITE_API_URL` is
      missing there. It must be `https://greenride-ai.onrender.com/api` for Production and Preview. Fix it, or delete the
      project if nobody uses it. The live site (`greenride-ai`) deployed fine.
- [ ] **Database:** take a backup, then run `migrate-student-verification.ts`: trial run first, then `--apply` (`HANDOVER.md`
      §13). Students approved by the old automatic ID check go back to "pending" for a reviewer, and they can still ride.
- [ ] `register-legacy-document-decisions.ts`: only needed if the Render server keeps uploaded files on a permanent disk.
- [ ] **Confirm each driver's campus (M5).** Once pull request 8 is live, every existing driver starts unconfirmed: their
      routines stop creating new rides, and new rides to a campus gate are refused, until a System Admin or Verification
      Reviewer confirms the driver's campus in **Students → Exceptions → Assign campus** (with a reason). Rides already
      created stay as they are. A driver whose routine is flagged `gate_unresolved` saves it again once.
- [ ] **Database, for M5:** take a backup, then run `npm --prefix backend run migrate:affiliation` (trial run), then
      `npm --prefix backend run migrate:affiliation -- --apply` with `CONFIRM_DB=<database name>` set (`HANDOVER.md` §6a).
- [ ] **Gate list:** LJ confirms the real gates and institute codes. Until then the list in `backend/src/config/campus.ts`
      is provisional.
- [ ] First real admin: the college's own account through `ADMIN_EMAILS`. Tell every admin they will set up two-factor at
      their next sign-in.
- [ ] The updated project document on branch `release/lj-demo-presentation`: open a pull request if it should go into `main`.

Decisions only LJ can make (data retention, campus and gate data, incident owner, hosting, email sender) are listed in
[`PLAN.md` §2](docs/release/PLAN.md). Until they are made, the pilot stays blocked even when the code is finished.
