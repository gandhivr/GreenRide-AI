# M6 backend blueprint: live commute dispatch (6a–6g, 6i; N7, N8, N9, C4)

Paths: B = `backend/src/`, F = `GreenRidemainV1/src/`. Every line number was checked against HEAD `19c53df`. This was a read-only pass: nothing was edited or run.

## 0. Preconditions you need to know first
- **M5 is not started** (`docs/release/HANDOVER.md:12`). `B config/campus.ts`, `User.affiliation` and `PASSENGER_INSTITUTE_POLICY` do not exist yet. Part 6c (affiliation in dispatch) calls M5's gate check, so the plan's order (M5 with seeded mapping, then M6) still applies. Slice 1 below can be built against that one function call.
- **The "23 review cases" are not in the repo or the plans folder.** The test list in §4 is rebuilt from plan §3 M6 (6a–6g and the Accept paragraph).
- **The "outbox from M1" is in memory only:** `B services/rideBooking.service.ts:43` (`AfterCommit`) plus `:119-186` (`transaction()`). Notification rows are written inside the transaction and socket emits run once after commit. It is not a durable collection.

## 1. Current-state map (ledger re-check)

| Row | Where it is now | Status |
|---|---|---|
| C4 shadowed handlers | `B routes/ride.routes.ts:52` comment | **Fixed in M1** (`5647b56`) |
| C4 double commute mount | `B app.ts:87-90`. The bare `/api` mount exposes `GET/POST /api/profile`, `/api/saved-routes`, `/api/recurring-templates/*`, `/api/ride-alerts`, and `POST /api/rides/:id/arrived` (`B routes/commute.routes.ts:105`), which duplicates `PATCH /rides/:rideId/arrived` (`B routes/rideExecution.routes.ts:78`). The only bare-path caller is `B scripts/test-phase3-commute.ts:140-437`. F uses only `/commute/*` (`F components/driver/RegularCommuteSection.tsx:100,215,233,251`) | **Open** |
| N7 radar REST | `B services/ride.service.ts:711-853`. Includes SCHEDULED/UPCOMING rides up to +24 h (`:725-744`). With no GPS, the marker falls back to `ride.source`, often the driver's home, rounded only to ~110 m (`:786-788`, `utils/privacy.util.ts` 3 decimal places). An old `currentLocation` still counts as `isLiveGps` (`:780-785`). `limit(40)` is unlabelled (`:755`). The payload carries `rideId`, exact heading/speed and departureTime | M1 stop-gap removed `driverId`/endpoint *fields*; **home position still leaks** |
| N7 radar socket | `B socket.ts:236-243` accepts location from UPCOMING/SCHEDULED rides (a driver at home before departure). `:272-285` emits **every sample** to the global `corridor_radar` room with `rideId` and exact heading/speed | The `'private'` check is fixed (`:270`); the rest is open |
| N8 corridor fallback | `rideBooking.service.ts:349-404 findCorridorDrivers`: matches either direction (`:367-370`) and accepts outbound **or** return time whatever the direction (`:381-387`). It contacts template drivers who have no ride and so cannot accept | Open |
| N8 broadcast create | `:406-518`: no transaction. Duplicate check `:435-441` is racy (unique index error 11000 → generic 500). `85/70` at `:460` (F9 backend still open). No cap. Exact pickup address/coordinates go to every candidate before anyone accepts (`:499`, `:506-513`). `expiresAt` 15 min (`:488`) but **nothing ever expires BROADCASTING**, so `unique_active_passenger_broadcast` (`models/rideRequest.model.ts:160-169`) blocks that passenger for good | Open |
| N8 accept/reject | `decide()` `:532-765`: never checks the caller is in `eligibleDrivers`. Ride chosen at `:606-610` is `request.rideId` or body `rideId` or **any** upcoming ride of the driver (wrong route/direction). One driver's reject marks the whole broadcast REJECTED (`:620-640`). Manual "rollback" to PENDING at `:690-696` | Open |
| N8 listing | `requests()` `:920-932`: drivers only see requests whose `rideId` is one of their rides, so broadcasts never list. `F components/ride/BookingWorkspace.tsx:268-289` shows Accept only for `pending` and disables it when `!rideId` | Open |
| N8 reconcile | `:827-896` reverts ACCEPTED-without-booking to BROADCASTING outside a transaction and can collide with the unique index. Scheduled by `B server.ts:37-46` | Open |
| N9 | `eligible()` `:94-102`, ride lookup `:609-610` and seat reservation `:672-688` all require UPCOMING/SCHEDULED with `departureTime > now`. A ride that is en-route, arrived, ongoing or "departing now" can never take a booking | **Open** |
| Execution | `B services/rideExecution.service.ts`: en-route `:306-363` and arrival `:455-520` are outside transactions and emit inline. Arrival from ONGOING sets DRIVER_ARRIVED (pickup arrival, not session arrival). Passenger cancel cutoff of departure − 15 min (`:705-710`) means a live booking can never be cancelled. Boarding window is departure + 120 min (`:171`). **F never calls `/en-route` or `/arrived`** (no matches in F), so the M1 "Today page wires en-route/arrived" item was not done | — |
| Generator | `B services/recurringTemplate.service.ts:144-324`: date taken from the server-local clock (`:176-183`, N19). Duplicate guard `:203-208` plus unique index `B models/ride.model.ts:431-438`. `matchAndNotifyAlerts` at `:241,:304`. Silent home default `[72.6322, 23.0378]` at `:529` | — |
| Other traps | `Booking` unique `{rideId, passengerId}` is **not partial** (`B models/booking.model.ts:145`): a passenger who once cancelled on a ride can never be booked onto it again. `B routes/rideBooking.routes.ts:147-158` has its own error handler that drops `code` | — |

## 2. Design (additive, backward compatible)

### 2.1 `B config/liveCommute.ts`
Frozen object with plan values:
- `enabled()` reads `process.env.LIVE_COMMUTE_ENABLED === 'true'`. Unset means off; the demo stack and live tests set it to true.
- Session 90 min (max 120). Heartbeat 20 s, stale 60 s, ended at 300 s. `departAt` up to +30 min.
- Pickup offset ≤ 1000 m, drop ≤ 1500 m, detour ≤ 2000 m and ≤ 8 min, pickup ETA ≤ 15 min.
- Origin gate: same point ≤ 150 m; same-gate pickups allowed while waiting or progress < 250 m; otherwise pickup must be ≥ 300 m ahead; switch to `moving` at 250 m from the gate or `departAt` + 10 min.
- Arrival: within 250 m of the gate, within 300 m of the home area, or < 300 m of route left.
- Offers 40 s, 3 per round, 2 rounds. Request lives 150 s.
- Preview scope 5 km, cap 20, 12 per minute.
- Reuse: endpoints ≤ 500 m, window [−120, +30] min, confirm if > 15 min, generated occurrence 4 h, conflict 3 h.
- Home snapping 500 m. Sweeper every 10 s.
- Detour factor ×1.3. Minutes come from the existing `applyCityTrafficEta(km, 0)` (25 km/h floor, `B services/geo.service.ts:45`).

Add `B services/liveClock.ts` (`now()`, overridable in tests) so every expiry can be tested without real waiting.

### 2.2 Models
**`B models/commuteSession.model.ts`** (new collection):
- `driverId`, `driverProfileId`, `vehicleId`.
- `direction: to_campus|from_campus`, `campusId`, `gateId`.
- `origin` / `destination: {kind: home_area|meeting_point|gate, refId?, label, location}`. Home area is stored **snapped only**, labelled "Home area (approx.)".
- `route: [[lng,lat]]`: origin → template stops in this direction's order → destination.
- `departAt`, `startedAt`, `expiresAt`, `seatsOffered`.
- `rideId`, `rideOrigin: created|reused|reused_moved`, `rideDepartureBefore?`.
- `status: online|ended`, `endedAt`, `endReason`: driver_offline, expired, heartbeat_lost, arrived, suspended, driver_revoked, vehicle_revoked, ride_cancelled or ride_completed.
- `phase: waiting_at_origin|moving|arrived`.
- `lastHeartbeatAt`, `lastGps{location, accuracyM, capturedAt}`, `progressM`.
- `dispatchPoint`: the origin while waiting, the last GPS while moving.
- `openOfferId?`, `radarMarkerId` (random per session), `version`.
- Indexes: unique partial `{driverId}` where `status: 'online'`; 2dsphere on `dispatchPoint`; `{status, lastHeartbeatAt}`; `{status, expiresAt}`; `{rideId}`.

**`RideRequest`** (new fields only; `RequestStatus` values unchanged):
- `mode?: direct|broadcast|live`. Missing on old documents: treated as `direct` if `rideId` was set at creation, otherwise `broadcast`.
- `direction?`, `campusId?`, `gateId?`, `pickupRef?`, `dropRef?`, `clientRequestId?`.
- `dispatchRound` (0), `dispatchVersion` (0, used for compare-and-swap).
- `eligibleCount?`, `eligibleComputedAt?`.
- `rounds[{round, contactedDriverCount, offerIds, startedAt, eligibleCount}]`.
- `offers[{_id, driverId, sessionId?, rideId, round, rank, status: offered|accepted|declined|expired|withdrawn, offeredAt, expiresAt, respondedAt?, metrics{pickupOffsetM, dropOffsetM, detourM, detourMin, pickupEtaMin}, withdrawReason?}]`.
- `closeReason?`: accepted, passenger_cancelled, no_match, expired, no_eligible_drivers or migrated_stale.
- State mapping: searching = BROADCASTING, so the existing unique index still allows one active request per passenger. No-match or expiry = EXPIRED plus `closeReason`.
- New indexes: `{'offers.driverId':1, 'offers.status':1}`, `{mode:1, requestStatus:1, expiresAt:1}`, unique partial `{passengerId, clientRequestId}`.
- `aiMatchScore` is no longer written.

**`RecurringTemplate`**: add `needsHomeReview?: boolean`. **Ride and Booking schemas are unchanged.** Live-created rides use the existing `rideType: 'instant'` and the existing template/occurrence fields.

### 2.3 Endpoints
New router `B routes/liveCommute.routes.ts`, mounted once at `/api`. Errors go through the global handler so `code` is returned. All return 404 `LIVE_COMMUTE_DISABLED` when the flag is off, and 503 `TRANSACTIONS_REQUIRED` without a replica set, **including in development**.

| Method / path | Who | Body → response |
|---|---|---|
| `POST /commute/live/online` | verified driver | `{direction, gateId, origin:{kind, refId?}, departAt?, seats, vehicleId?, rideId?, confirmReuse?}` → 201 `{session, ride:{id, departureTime, remainingSeats}, rideOrigin}` · 409: `ALREADY_ONLINE`, `COMMUTE_PROFILE_REQUIRED`, `HOME_AREA_REQUIRED`, `AFFILIATION_PENDING` (M5), `CANDIDATE_CHOICE_REQUIRED {candidates}`, `CONFIRM_REUSE_REQUIRED {rideId, departureTime, bookedPassengers}`, `ROUTE_INCOMPATIBLE {rideId, reason}`, `RIDE_NOT_REUSABLE {reason}`, `SCHEDULED_RIDE_CONFLICT {rideId}` · 400: `SEATS_EXCEED_CAPACITY`, `DEPART_AT_OUT_OF_RANGE` |
| `GET /commute/live` | driver | `{session|null, openOffer|null, ride}` |
| `GET /commute/live/suggestion?lat&lng` | driver | `{direction|null, reason}`. Suggests a direction only when the template time is within ±90 min **and** the driver is within 1 km of one endpoint |
| `POST /commute/live/heartbeat` | driver | `{lat?, lng?, accuracyM?, capturedAt?}` → `{phase, eligible, gpsState, expiresAt}` |
| `POST /commute/live/extend`, `POST /commute/live/offline` | driver | `{session}` |
| `POST /ride-requests/live/preview` | passenger | `{pickup:{lat,lng,refId?}, destination:{gateId|lat,lng}, seats}` → `{nearbyOnline, eligibleForRoute, scopeKm, capped, computedAt}`. No IDs or positions. Rate-limited 12/min per user, not skipped in development (copy the `geoRateLimiter` pattern, `B middleware/rateLimiter.ts:84-97`) |
| `POST /ride-requests/live` | passenger | `{direction, gateId, pickup, drop, seats, clientRequestId}` → 201 `{request:{id, status, eligibleCount, rounds:[{round, contacted}], expiresAt, closeReason?}}` · 400 `TRIP_TOO_SHORT`, `PICKUP_REQUIRED` · 409 `ACTIVE_REQUEST_EXISTS`, `PASSENGER_NOT_ELIGIBLE` |
| `GET /ride-requests/live/current` | passenger | current request (or one closed in the last 10 min) plus booking |
| `GET /ride-requests/live/offers` | driver | open offers addressed to the caller |
| `PATCH /ride-requests/:id/offers/:offerId/accept` / `/decline` | offered driver | `{request, booking}` · 404 `OFFER_NOT_FOUND` (also returned for someone else's offer) · 409 `OFFER_EXPIRED`, `OFFER_TAKEN`, `REQUEST_CLOSED`, `SEATS_GONE`, `PICKUP_BEHIND`, `SESSION_INELIGIBLE`, `AFFILIATION_PENDING` |
| `GET /admin/live-requests` | `ridesMonitor` capability (`B config/adminCapabilities.ts:17`) | eligible vs contacted per round, no passenger coordinates |

Existing routes keep working. `PATCH /ride-requests/:id/accept|reject` and `/cancel` now hand over to the caller's open offer when `mode` is live or broadcast.

### 2.4 Socket events
- **To drivers:**
  - `live_offer {requestId, offerId, round, expiresAt, pickupArea, dropArea, seats, extraKm, extraMin, pickupEtaMin}`. Areas are a label plus a ~110 m point; never the passenger id or phone.
  - `live_offer_withdrawn {requestId, offerId, reason: taken|cancelled|expired|seat_full}`.
  - `commute_session_updated {phase, eligible, reason}` and `commute_session_ended {reason}`.
- **To passengers:** `live_request_updated {requestId, status, eligibleCount, round, contactedThisRound, closeReason}`, plus the existing `ride_accepted`.
- **From drivers:** `commute_heartbeat`. Also, `driver_location_emit` feeds the session position.
- **Radar:**
  - Room `corridor_radar:<campusId>`.
  - `live_driver_moved {markerId, lat, lng, vehicleType, hasSeats, updatedAt}`, at most one per 10 s per session.
  - `live_driver_removed {markerId}`.

### 2.5 Transactions
Move the transaction helper from `rideBooking.service.ts:43,119-186` into `B services/transaction.ts` (`runTransaction(work)` with an after-commit queue). `RideBookingService` delegates to it, which keeps `rides-emit-after-commit` green. Every write below is one transaction, with emits queued until after commit.

- **Request:**
  1. Validate.
  2. Reject a gate → same-gate or gate → same-campus trip with `TRIP_TOO_SHORT`.
  3. Compute the eligible set (§2.6) and store `eligibleCount`.
  4. Pick the top 3 for round 1 and push offers plus `rounds[0]`.
  5. Set each contacted session's `openOfferId` (conditional on it being null).
  6. If nobody is eligible, create the request already closed as EXPIRED with `no_eligible_drivers`, and include a hint to fall back to scheduled search.
- **Accept:**
  1. Idempotent replay: if the request is ACCEPTED and this driver's offer is `accepted`, return the same booking.
  2. Recheck the session is online and fresh, the driver's account, profile and vehicle, affiliation (M5), and that the passenger is active.
  3. Claim with `findOneAndUpdate({_id, mode:'live', requestStatus:BROADCASTING, dispatchVersion:v, offers:{$elemMatch:{_id:offerId, driverId, status:'offered', expiresAt:{$gt:now}}}})`: set ACCEPTED, `driverId`, `rideId`, `closeReason`; mark this offer accepted and the others withdrawn (`arrayFilters`); increment `dispatchVersion`. If it returns null, re-read and pick the right 409.
  4. Reserve seats with `Ride.findOneAndUpdate` on `rideStatus ∈ {UPCOMING, SCHEDULED, DRIVER_EN_ROUTE, DRIVER_ARRIVED, ONGOING}` and remaining seats ≥ requested. This is the N9 fix for live; there is **no `departureTime > now` check**.
  5. For an ongoing or en-route ride, check the pickup is still ahead of the driver.
  6. Create the booking with `rideRequestId`. Any error rolls back the whole transaction; there is no manual rollback.
  7. If seats are now full, withdraw the session's other open offers.
- **Decline:** conditional `offered → declined` for that offer only. If no offer is open in the round, expand.
- **Expand:** compare-and-swap on `{requestStatus:BROADCASTING, dispatchRound:r, no open offer in round r}`. Recompute eligibility, excluding everyone already contacted. Round 2 pushes new offers; after round 2 the request closes as `no_match`.
- **Cancel:** conditional `BROADCASTING → CANCELLED`, all open offers withdrawn. For an accepted **live** booking that is CONFIRMED and not yet boarded, `cancelPassengerBooking` skips the 15-min cutoff (`rideExecution.service.ts:705-710`), and the session becomes eligible again.
- **Sweeper** (`B services/liveSweeper.service.ts`, `runOnce(now)`, started in `B server.ts` with `unref`, every 10 s). It only uses conditional updates, so running it twice is safe:
  - expire offers past 40 s and then expand;
  - close requests past 150 s;
  - end sessions on heartbeat older than 60 s or 300 s, or past expiry, and change phase;
  - expire legacy BROADCASTING requests past their `expiresAt`.
- `reconcileOrphanedRequests` skips `mode: live`.

### 2.6 Eligibility
`B services/liveEligibility.ts` is a pure function `evaluate(session, ride, request, ctx)` returning `{ok, reason, metrics}`. All of these must hold:
1. Flag on; session online.
2. Freshness: waiting needs a heartbeat ≤ 60 s; moving needs GPS ≤ 60 s.
3. Driver: active account, verified profile, not revoked; vehicle approved.
4. M5: affiliation verified for this gate, and the passenger passes `PASSENGER_INSTITUTE_POLICY`.
5. Same direction and campus. Same gate, or another gate of the same campus whose gate-to-gate leg keeps the detour within limits (`gateLegs` in the campus config; M6 adds them if M5 does not).
6. Seats remaining on the ride and on the session ≥ requested.
7. Pickup ≤ 1 km and drop ≤ 1.5 km from the route, pickup before drop.
8. Pickup ahead by ≥ 300 m, with the 6b same-gate rule.
9. Detour ≤ 2 km and ≤ 8 min; pickup ETA ≤ 15 min.
10. Ride is public and not women-only.
11. The passenger has **no booking row** on that ride.
12. The driver was not already contacted for this request.
13. The session has no other open offer.
14. The boarding window (departure + 120 min) lasts at least pickup ETA + 15 min.

Ranking order: pickup ETA, then detour minutes, then session start time. No composite score is stored or shown.

`nearbyOnline` = distinct online, fresh sessions with free seats inside `scopeKm` (2dsphere on `dispatchPoint`, capped at 20). `eligibleForRoute` = those that pass every hard gate. Preview and dispatch use the same function.

### 2.7 Reuse (6e)
`B services/liveReuse.ts`:
- **Candidates:** the driver's rides that are not deleted, in UPCOMING/SCHEDULED/DRIVER_EN_ROUTE/DRIVER_ARRIVED/ONGOING, departing between now − 120 min and now + 3 h.
- **`routeCompatibility(ride, sessionRoute, bookingsWithRequests, progressM)`** returns ok or one of: `ENDPOINT_TOO_FAR`, `DIRECTION_MISMATCH`, `STOP_OFF_ROUTE`, `STOPS_OUT_OF_ORDER`, `BOOKING_OFF_ROUTE`, `BOOKING_ORDER`, `PICKUP_BEHIND_DRIVER`. Booking pickups and drops come from the linked `rideRequestId`; without one, the ride's own endpoints are used.
- **`decideReuse`** implements the 9 table rows exactly:
  - A ride with bookings is never moved.
  - A today's occurrence with no bookings or requests within 4 h is moved to now / `departAt` (`reused_moved`).
  - A different vehicle **with** bookings returns `RIDE_NOT_REUSABLE`. An unbooked different-vehicle occurrence is also treated as not reusable; this is a conservative default because the table does not cover it.
- **New live ride:** gets `recurringTemplateId`, IST `occurrenceDate` and `commuteType` (`morning` for to_campus, `evening` for from_campus) when the template has no occurrence of any status that day; otherwise none. Change the generator to use IST dates (`:176-183`), so the duplicate test is reliable.
- **Ending a session:** cancels only a ride with `rideOrigin: created`, `bookedSeats: 0` and no Booking rows.
- Live rides never call `matchAndNotifyAlerts`.

### 2.8 Lifecycle (6g)
- Hook `CommuteSessionService.endForUser(userId, reason)` into `AdminService.endLiveSessions` (`B services/admin.service.ts:36-42`, called at `:106,173,208,247,355`), driver revocation (`:285`), and vehicle rejection (`B services/driverVerification.service.ts:313,417`).
- `cancelDriverRide` and `completeRide` end the session.
- When seats are full the session stays online but is excluded and its marker is removed.
- Bookings, SOS and tracking are never touched.

### 2.9 Radar and legacy broadcast
- **Radar:** `getLiveAvailableDrivers` is rewritten to read only from sessions:
  - phase `moving`, GPS ≤ 60 s, free seats, public;
  - no marker within 1 km of a home-area origin;
  - waiting from-campus sessions appear as a `departing: [{gateLabel, minutes}]` entry with no marker;
  - response `{drivers:[{markerId, lat, lng, vehicleType, hasSeats}], departing, total, capped, scopeKm, computedAt}`; no `rideId`.
- **Socket:** `driver_location_emit` keeps the ride-room stream but emits radar only through the session path.
- **Legacy broadcast** uses the same `offers[]` with `mode: 'broadcast'`:
  - one round, cap 6;
  - each offer carries that driver's **own** compatible ride: a search hit, or the template's occurrence, paired outbound↔same direction and return↔reverse;
  - offers expire with the request (15 min, swept);
  - pickup sent only as an area label;
  - listed through `requests()` for drivers whose `offers.driverId` matches;
  - decline is per driver;
  - no 85/70.

## 3. Build order (vertical slice first)
1. **S0 foundations (0.5 d)**
   - C4: delete `app.ts:90` and `commute.routes.ts:105`; move `test-phase3-commute.ts` to `/api/commute/*` and `PATCH /arrived`.
   - `services/transaction.ts`, `liveClock.ts`, `config/liveCommute.ts`.
   - Models and indexes.
   - Fix `rideBooking.routes.ts:147-158` to pass `code` through.
2. **S1 demoable to_campus (2 d)**
   - `services/commuteSession.service.ts`: go online with create, or reuse of a single compatible unbooked ride; anything else returns a 409.
   - Heartbeat, offline.
   - `services/liveDispatch.service.ts`: request, round 1, accept, decline, cancel.
   - Sweeper (offer and request expiry, staleness).
   - `routes/liveCommute.routes.ts`, `server.ts`.
   - F: `components/driver/GoOnlineCard.tsx` and `LiveOfferSheet.tsx` on `routes/driver._app.dashboard.tsx`; passenger "Ride now" in `routes/student._app.find.tsx`; then the existing boarding, start and complete UI.
   - Wire en-route/arrived buttons in `components/driver/LiveDriverToday.tsx`.
   - The demo walk works end to end at this point.
3. **S2 (1.5 d):** rounds and expansion, preview plus limiter, eligible/contacted counts, no-match fallback, seat-full withdrawal, lifecycle hooks, `GET .../current`, admin view.
4. **S3 (1.5 d):** from_campus, phases, `departAt`, arrival only at the destination, 6b rules, `TRIP_TOO_SHORT`, `gateLegs`.
5. **S4 (1.5–2 d):** full 6e table, route compatibility, ongoing-ride reuse, IST generator fix.
6. **S5 (1 d):** radar REST and socket rewrite (`ride.service.ts`, `socket.ts`, `F lib/useLiveCorridorRadar.ts` keyed by `markerId`, list without map for D6). N8 legacy fixes, plus `F components/ride/BookingWorkspace.tsx` offer Accept/Decline. F9 at `:460`. N9 for direct accepts on rides with an online session.
7. **S6 (1 d):** M5 affiliation gates, migration script, demo seed, E2E harness, HANDOVER update.

Total about 9 days (plan estimate 7–10).

## 4. Failing-first tests

**Existing tests that encode the old behaviour:**
- `tests/rides-broadcast.test.ts`:
  - **(a2) `:84-88`** matches a reverse template by its outbound time. **(f) `:148-152`** matches a same-direction template by its return time. These are the two the plan names; rewrite both to the pairing rule.
  - **(a) `:72-82`** and **(d) `:116-127`** also conflict with "eligible-only": (a) contacts a template driver with no ride, and (d) asserts the arbitrary-ride "Publish a ride first" path. Rewrite them to: the driver is contacted with their own occurrence `rideId`; a driver who was not offered gets `OFFER_NOT_FOUND`.
- `tests/rides-emit-after-commit.test.ts:100-111` and `:135-162` expect a scheduled ride with no session on the radar. Rewrite them around a moving session.

Of the new tests below, these actually exercise today's code and fail on it: `commute-mount`, the rewritten broadcast cases, session-only radar, the N9 direct accept on an en-route ride, and the live cancel cutoff. The new live files fail today simply because the endpoints don't exist (404).

- **`commute-mount.test.ts`:** bare `/api/saved-routes`, `/api/profile` and `POST /api/rides/:id/arrived` return 404; `/api/commute/*` and `PATCH /api/rides/:id/arrived` work.
- **`rides-broadcast.test.ts` (rewritten, plus):** cap 6; each driver's own `rideId`; per-driver decline; 15-min expiry frees the passenger; drivers see offers in `incoming`; no `aiMatchScore`; exact pickup never sent before acceptance.
- **`live-session.test.ts`:**
  - flag off → 404 on every live route, scheduled search still works;
  - to_campus create (`instant` ride, template/IST occurrence fields); `ALREADY_ONLINE`;
  - seats over capacity → 400; legacy default home → `HOME_AREA_REQUIRED`;
  - from_campus `departAt` range; waiting position is the gate, not GPS; switches to moving at 250 m or `departAt` + 10 min;
  - **arrival never triggered at the origin gate**; arrival at the gate (250 m) and home area (300 m);
  - 60 s exclusion and 300 s end; 90 min expiry; extend capped at 120;
  - offline cancels only an unbooked created ride;
  - suspension, driver revocation and vehicle revocation end the session while bookings, SOS and tracking stay;
  - state restored after reconnect.
- **`live-dispatch.test.ts`:**
  - preview: nearby ≥ eligible, scope, cap, no IDs, 400 on bad pickup, 429 on the 13th call;
  - **eligibleCount equals preview `eligibleForRoute` at dispatch**; ≤ 3 per round; contacted ⊆ eligible;
  - per-driver decline; round 2 rechecks eligibility with no repeat contact; then no-match;
  - accept with idempotent replay; ≥ 50-iteration races: simultaneous accepts, two riders for one seat, accept vs cancel, expansion vs accept;
  - 40 s and 150 s expiry with the injected clock;
  - N9 accept onto en-route/ongoing rides and `PICKUP_BEHIND`;
  - 6b same-gate before departure; second gate within detour; gate→gate `TRIP_TOO_SHORT`;
  - each hard gate refuses on its own;
  - affiliation rechecked at accept; passenger policy;
  - live cancel before boarding;
  - no `matchAndNotifyAlerts`;
  - boarding, start, complete gives points once; un-boarded → NO_SHOW.
- **`live-reuse.test.ts`:** each of the 9 table rows (bookings kept, offline doesn't cancel, women-only 409, two candidates, confirm, ongoing reuse refused when an un-boarded pickup is behind); **two rides with the same endpoints but different stops: only the compatible one is reused, the other gets `ROUTE_INCOMPATIBLE` and is left untouched**; generator run creates no duplicate.
- **`live-dispatch-socket.test.ts`** (`socket.io-client`): only contacted drivers get `live_offer` and its payload holds no IDs or exact coordinates; withdrawals; passenger updates sent once after commit (use the transient-commit failure helper); radar shows only fresh moving sessions, ≤ 1 per 10 s, removal events, no `rideId`/`driverId`; a passenger socket cannot heartbeat.
- **Fixtures** (`tests/live-fixtures.ts`): `makeDriver` from `tests/admin-fixtures.ts:6` set to VERIFIED with an approved vehicle (at least 5 drivers), plus a session helper.

## 5. Browser and demo evidence
- **Harness:** `backend/e2e/m6-live-commute.mjs` (`playwright-core`, separate contexts, "SIMULATED GPS" banner). Evidence goes to `docs/release/evidence/m6-live-commute/`; failed runs must not overwrite it (pattern from `19c53df`).
- **Scenario 1, morning:** Drivers B and C go online from Gota to LJ Main Gate. Rider One checks the preview text ("2 drivers can take this route · asking 2 now"). B declines, C accepts, then booking → code → start → track → complete → points once.
- **Scenario 2, evening:** Driver D online at LJ Main Gate with `departAt` +10 min. The radar shows "Departing LJ Main Gate ~10 min" with no marker. Rider Two's same-gate request is accepted, and arrival is not triggered at the gate.
- **Scenario 3:** Driver A (1 seat) fills up and leaves the radar; going offline keeps the trip.
- **Scenario 4:** flag off shows scheduled search only.
- **Scenario 5:** passenger with GPS denied uses a meeting point.
- **Admin:** Safety Operator's eligible vs contacted view.
- **Timings to record:** time to offer, accept latency, stale-driver removal.
- **Seed changes** (`B scripts/demo/seed-demo.ts`): templates for Drivers A–E using synthetic home areas at public landmarks (Gota for A and B, Iscon for C and D, E near LJ), 08:30/17:30 IST; seeded M5 campus mapping and verified affiliation; one scheduled ride today for Driver E (reuse demo). `B scripts/demo-stack.ts` sets `LIVE_COMMUTE_ENABLED=true`.

## 6. Migration, rollback, risks, decisions
- **Migration** `B scripts/migrate-live-commute.ts`: dry-run by default; refuses a non-local database without `CONFIRM_DB` (same as `migrate-student-verification.ts`). It expires stale BROADCASTING requests (`closeReason: migrated_stale`), sets `needsHomeReview` on templates whose home is `[72.6322, 23.0378]`, and only calls `createIndexes` (never `syncIndexes`). Ride and Booking are untouched.
- **Rollback:**
  - `LIVE_COMMUTE_ENABLED=false`: live routes return 404, the sweeper skips live work, and the radar comes back empty, which is safe for privacy.
  - Revert per slice.
  - Before reverting on a shared database, expire open live requests first; otherwise old `decide()` would accept them onto an arbitrary ride. The `commutesessions` collection can then be dropped.
- **Risks:**
  - generator dates on server-local time (N19) — mitigated by the IST fix in S4;
  - the sweeper runs on one instance only (D5/M8; the conditional updates keep a second run harmless);
  - reused rides near the end of their boarding window (handled by eligibility gate 14);
  - the 1.3 detour factor is an approximation;
  - no push, so the app must be in the foreground (F8, disclosed);
  - a booked passenger still sees a reused ride's exact source (existing behaviour, P20).
- **Owner/LJ decisions:** none new. M6 depends on decision 2 (default `any_lj`), decision 3 (seeded mapping for the demo) and decision 6 (push).
- **Engineering defaults I chose** (all in config, all reversible, none of them owner decisions): at most one open offer per session; no marker within 1 km of a home origin; radar room per campus; ~110 m marker cells; live booking cancellable without the 15-min cutoff before boarding; live fails closed without transactions in every environment; an unbooked occurrence with a different vehicle is not reused.
