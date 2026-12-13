# GreenRide AI — Presenting to the Director (Monday 14 December 2026)

What to show, what to say, in what order, and what to do if something fails. The click-by-click
steps are in [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) (section numbers below point there). Everything in
the demo runs **on the laptop** with **synthetic accounts** (`@greenride.test`) and a throwaway
database: no real student data, no real email. Run every command below from the project folder.

## 1. Sunday: prepare and rehearse (about 1½ hours)

1. Get the latest code: `git switch main` then `git pull` (main has everything: M5, SOS switched off,
   one admin, live booking). Then `npm --prefix backend ci` and `npm --prefix GreenRidemainV1 ci`.
2. Build the demo version of the web app once (about 40 s):
   `npm --prefix GreenRidemainV1 run demo:build`.
3. **Rehearse the whole of §3 twice**, with a timer, using the set-up in §2.
4. **Record a backup video** of a full scheduled trip:
   - With the stack and the demo build running (§2 steps 1–2), run `node backend/e2e/demo-tour.mjs`.
   - It plays the trip in two visible windows and prints where it saved `GreenRide-demo-tour.mp4`.
   - Afterwards, restart `demo:stack` for a clean database.
5. **Optional: record live booking.** Run `node backend/e2e/m6-live-commute.mjs --headed` while
   recording the screen with Windows Game Bar (`Win + Alt + R` starts and stops it).
6. Copy the video(s) and the folder `docs/release/evidence/m6-live-commute/key/` (screenshots of every
   live-booking step) to a USB stick or your phone.
7. Charge the laptop. Close other heavy apps.

## 2. Monday, 30 minutes before

1. **Start the API:** `npm --prefix backend run demo:stack`. Leave it running. It prints
   `admin: demo.sysadmin@greenride.test (the one admin…)`. Live booking is switched on in the demo.
2. **Start the web app:** `npm --prefix GreenRidemainV1 run demo:serve`. Leave it running too.
3. **Smoke test:** run `node backend/e2e/m6-live-commute.mjs`.
   - It must end with `passed 1/1`.
   - Then stop `demo:stack` (Ctrl+C) and start it again, so the Director sees a clean database.
   - Restarting also signs everyone out, so do the next step only after this.
4. **Open four separate browser sessions.** Each needs its own sign-in, and these four never share one:

   | Window | Signed in as | Simulated location (F12 → ⋮ → More tools → **Sensors** → Location → Other…) |
   |---|---|---|
   | Chrome | Driver C `demo.driver.c@greenride.test` | `23.013`, `72.5061` (Prahlad Nagar Garden area) |
   | Chrome Incognito | Driver D `demo.driver.d@greenride.test` | `23.0273`, `72.5075` (Iscon Cross Roads area) |
   | Edge | Rider One `demo.rider1@greenride.test` | `23.0079`, `72.4953` (on the road to the main gate) |
   | Edge InPrivate | Admin `demo.sysadmin@greenride.test` (at `/admin/login`) | not needed |

   - Password for every demo account: `GreenRideDemo#2026`.
   - Leave DevTools open in the three windows that have a location.
   - If a sign-in seems to do nothing, reload and sign in again.
5. Arrange the windows so the Director can see one driver and the rider side by side.

## 3. Running order (about 12 minutes)

| Min | Part | Show | Say |
|---|---|---|---|
| 0–1 | **The problem** | — | Many LJ students travel the same roads every day, alone. GreenRide connects them with **verified LJ student drivers** going the same way. It's free, and nobody pays anybody. |
| 1–2 | **Honesty first** | DEMO_SCRIPT §0 | This is a demo on my laptop: synthetic accounts, a throwaway database, **simulated locations**. On a phone the real GPS is used. |
| 2–6 | **Live booking (the main feature)** | DEMO_SCRIPT §5d, steps 1–6 | Drivers C and D tap **Go online** once. The student taps **Ride now** once. The student sees "2 drivers can take this route · asking 2 now": numbers only, never who or where. Both drivers get an offer. C declines, D accepts, and **the first accept gets the booking**. Two drivers can never both get it. |
| 6–8 | **Boarding code and completion** | §5d steps 7–8 | The student shows a 6-digit code and the driver checks it. **Only passengers checked on board earn Green Points**, once per ride, and the driver earns points only if someone was checked on board. A no-show gets nothing. |
| 8–9 | **Who can use it** | Admin window: **Dashboard** (the ride you just did is in the numbers: rides, bookings, CO₂ estimate, Green Points leaders) → **Drivers** → **Verified** tab (each driver's student ID, licence and vehicle) → **Student Verification** → **Master Database** (the LJ roster) | Sign-up needs an LJ email. Student IDs are checked against the LJ roster, or by the admin. Drivers' licence and RC are reviewed by the admin. Drivers are tied to the LJ campus and gate. |
| 9–10 | **The college's role** | Rider window: the red **112** link | **There is no SOS** (college decision): nobody can watch alerts around the clock, and an accidental press could lead to wrong action. In an emergency the student calls 112 from the app. **One admin** does everything (college decision). |
| 10–11 | **Privacy** | — | Students never see a driver's home: live and scheduled rides show an approximate home area (about 500 m) or the public meeting point the driver chose. Offers show areas, not exact points; a driver gets the student's pickup only after accepting, and only until the student is on board. ID photos are private, location data is removed from them, they are deleted 30 days after the decision, and every admin who opens one is recorded in the audit log. |
| 11–12 | **Quality and next steps** | §5 below | Numbers from §5. What the college needs to decide for a pilot: §6. |

If time is short, skip the boarding part (6–8) and the privacy minute. **Never skip the honesty minute.**

**Worth showing after D accepts:** D's **Today** map has a marker on the route where Rider One is waiting
("Demo Rider One (Pickup: …)"), and **Manifest & Details** lists the same pickup. Both go away once Rider One is checked on board.

**If the Director asks to see a scheduled ride** (planned the day before):
- The driver uses **Offer Ride** and the student uses **Find a Ride** (DEMO_SCRIPT §4).
- It ends in the same boarding code and points.

## 4. Questions the Director may ask — short answers

- **"Is it safe? Who can drive?"** Only LJ students with a verified LJ email. A driver also needs their licence and RC reviewed by the admin, and their campus confirmed. Every booking records the driver, the passenger, and when they booked, boarded and finished. The admin's **Live Rides** screen shows the driver and passengers of any ride running or leaving today. Older rides are kept but have no screen yet; they can be looked up on request.
- **"Why is there no SOS button?"** The college decided to remove it. Nobody can monitor alerts 24/7, and a missed or accidental alert is worse than none. The app shows a **Call 112** button that opens the phone's dialer. The SOS code is kept switched off and could return only if the college names someone to answer it.
- **"Why only one admin? What if that person is away?"** The college asked for one admin, and that account can do everything. If the college later wants a backup admin, that person registers with their LJ email and is added with one server setting (`ADMIN_EMAILS`). On the live site the admin signs in with a password and a code from an authenticator app, and the recovery codes shown at set-up get them back in if the phone is lost. (In the demo, the code step is off unless the stack was started with `-- --admin-mfa`, DEMO_SCRIPT §5b. Say so if the Director watches the admin sign in.)
- **"What data do you keep?"**
  - Name, LJ email, enrollment number, and the ride history.
  - ID and licence photos, deleted 30 days after the review decision.
  - The pickup a student chooses for a ride, and a driver's position only while online or on a ride.
  - A driver's saved commute: only the driver sees the exact point they saved. Students see an approximate home area (about 500 m), or the public meeting point if the driver chose one, in live and scheduled rides alike. (Scheduled rides created before this change keep their old start point until they leave, at most two weeks.)
  - How long the details read from IDs are kept is **a decision for LJ**.
- **"Does it cost anything?"** Nothing for students: rides are free, there is no money in the app, and completed shared rides earn Green Points. The hosting is on free plans today, and the live server sleeps when nobody uses it, so the first request after a quiet period is slow. A pilot would need always-on hosting.
- **"Is it online? Does it work on phones?"**
  - The website is live and offers scheduled rides.
  - Live booking is built and tested but **switched off on the live site until the pilot**.
  - Android: say what Saturday's phone test showed, honestly.
- **"What about women-only rides?"** Not in this version. It needs a verified attribute first, so it's in the backlog.
- **"What happens if no driver accepts?"** After two rounds (about 2½ minutes) the student is told no driver accepted in time and offered the scheduled rides instead.
- **"Can a driver see where the student lives?"** No. Before accepting, an offer shows only the pickup and drop *areas*, the extra kilometres and minutes, and how many minutes away the pickup is; never the student's name or exact point. After accepting, the driver sees the student's name and the pickup the student chose (on the map and in the passenger list) until the student is on board. Students who don't want to be picked up at their door can choose a meeting point instead.

## 5. Numbers you can quote (main, 10 December 2026)

- **416 automated backend tests pass** (with the pickup and home-area fixes, 10 Dec; main had 413 on GitHub CI), plus **95 web tests**. Type checks, lint and the Android build all pass.
- **Browser walkthroughs** through the real screens with separate sessions:
  - live booking: two drivers, one declines, one accepts, then boarding and completion. It passed every recorded run, including a rehearsal on main's latest code with the demo build on 10 Dec (22 s).
  - scheduled trip with a no-show: passes (same rehearsal, 39 s). Both rehearsal results are in
    `docs/release/evidence/director-rehearsal/`.
  - both re-run after the pickup and home-area fixes (N63, N64) on 10 Dec: 27 s and 37 s, in `docs/release/evidence/driver-pickup/`.
  - private documents: 9/9.
  - campus confirmation: 9/9.
- **Every fix was tested first**: each bug got a test that failed before the fix and passes after. The code was also read by independent reviewers.
- **Two college decisions done this week:** SOS switched off, and one admin.

## 6. What the college needs to decide before a pilot (say it plainly if asked)

| Decision | Why it matters |
|---|---|
| The real gate list and institute codes | Drivers are tied to a campus and gate; today's list is provisional |
| Which students may ride with which drivers (any LJ, same campus, same institute) | It is a setting for live booking; the default is any LJ student. Scheduled rides are open to any LJ student |
| How long details read from IDs are kept | Photos are already deleted after 30 days; the extracted numbers are kept until LJ decides |
| Who the one admin is, and their phone for two-factor sign-in | Every verification and confirmation goes through them |
| Always-on hosting and a verified email sender | The free server sleeps; sign-up codes need a proper sender |
| Turning live booking on for the pilot | It is ready behind a switch; a few safety extras are planned first (HANDOVER §6d "Not done") |

**Verdicts, kept separate:**
- **Demo:** ready on the laptop, with the limits above said out loud.
- **Pilot:** waits for the decisions above and for the pilot work (background jobs, the live-booking extras, the phone checks).

## 7. If something fails during the demo

| What happens | Do this |
|---|---|
| A sign-in seems to do nothing | Reload the page and sign in again |
| A driver gets no offer | Check that driver's card says **Online** and that DevTools Sensors still has a location. On the rider's card, cancel and request again |
| A driver's card says its location is out of date | In that window's Sensors, choose the location again (or pick another and back) |
| The rider's card says no driver can take the route | Check both drivers are online and that the rider's gate is **LJ Campus Main Gate** |
| Anything else in live booking | Say "here is the same flow recorded by the automated test" and show `evidence/m6-live-commute/key/` (screenshots 02–12) or the recording from Sunday |
| The API stopped or the data is messy | Ctrl+C in the `demo:stack` window and start it again (under a minute; everyone must sign in again) |
| The laptop fails | Play the backup video from the USB stick or phone |

## 8. After the presentation

Write down what the Director asked for and decided, and send it to gandhivr. Anything about the
gate list, the admin person, data retention or the pilot date goes in `docs/release/PLAN.md` §2
("Owner decisions").
