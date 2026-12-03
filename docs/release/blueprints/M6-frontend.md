# M6 FRONTEND: live commute UI blueprint (checked against HEAD `19c53df`, read only)

**Prerequisite gap:** M5 has not started. `backend/src/routes/geo.routes.ts:8-10` has only search, reverse and route. There is no `GET /api/geo/campus` and no `User.affiliation`. The gate and meeting-point chips below depend on M5. Nothing in this design hard-codes a gate.

## 1. Current-state map

| Area | file:line (F = `GreenRidemainV1/src/`, B = `backend/src/`) | Today | M6 |
|---|---|---|---|
| Driver dashboard | F `routes/driver._app.dashboard.tsx:141-142,183,246` | "Offer a Ride", "Manage Today's Rides" and `RegularCommuteSection`. There is no way to go online. | GoOnlineCard at the top |
| Driver Today | F `routes/driver._app.today.tsx:31-33` → `components/driver/LiveDriverToday.tsx`. Lines 35-405 are a dead `TodayPage` with fixture passengers (`:18-29`) that never renders. | `LiveDriverToday.tsx:94-112` opens its own socket with a fixed token. GPS watch at `:260-335`. | Compact online status. Accepting an offer opens the booked ride. |
| Broadcast (N8) | F `routes/student._app.find.tsx:416-480` POST `/ride-requests/broadcast`; button at `:818-843` shows only when the scheduled search finds 0 rides. F `components/ride/BookingWorkspace.tsx:259-261` shows "Ride unavailable"; `:274-279` disables Accept when `!rideId`. B `services/rideBooking.service.ts:928-931` lists only requests on the driver's own rides. | **Still open.** Drivers never see a broadcast request. F9 `85/70` is still at B `rideBooking.service.ts:460`. | Replaced by Ride now |
| Radar (N7) | F `lib/useLiveCorridorRadar.ts:62-72` (fixed token), `:79-118`; F `find.tsx:166-180,675-787` labels everything "Drivers En Route" (`:690`). B `services/ride.service.ts:725-732` includes scheduled rides and uses the ride source as the position (`:786`). F `find.tsx:182-207` loads `GET /rides/:id` (`:185`), which reveals both endpoints before any booking. F `components/map/GeoMap.tsx:18-39` still types `driverId`, `driverPhone`, `source`, `destination`. | M1 stop-gap holds: B `ride.service.ts:823-824` and `socket.ts:272-286` send `rideId` and a short name but no driverId, and coordinates are rounded to 3 decimals. | Rewrite (count cells, no `rideId`) |
| Socket clients | F `lib/useNotifications.ts:96`, `useLiveCorridorRadar.ts:68`, `LiveDriverToday.tsx:98`, `components/realtime/RideChat.tsx:184`, `routes/student._app.track.$id.tsx:171`, `routes/student._app.sos.tsx:97`, `routes/admin._app.sos.tsx:67` | 7 separate `io()` calls. Each reads `auth:{token}` once. Access tokens last 15 min (B `config/env.ts:11`), so any reconnect after 15 min fails sign-in and gives up after 5-6 tries. **New finding N51 (P1 for live).** | One shared client; the other sockets switch to an auth callback |
| Error codes | F `lib/ride-api.ts:116-123,173-180` (no `code`); B `routes/rideBooking.routes.ts:147-158` (local handler drops `ApiError.code`) | The UI cannot branch on error codes. **New finding N52.** | Pass `code` and `details` through |
| Pickup (P6) | F `lib/location-presets.ts:103-125` | Exact match only: **N20 fixed in M1 (✓)**. | — |
| | F `components/location/LocationSearchInput.tsx:163-182` | GPS keeps exact coordinates; snapping only changes the label. | — |
| | F `components/location/LocationMapPicker.tsx:32-33,99-106` | The pin starts at LJ, and an unmoved pin can be confirmed, so a pickup can silently land at LJ. | `requireMove` |
| | F `components/driver/RegularCommuteSection.tsx:83-85` vs `location-presets.ts:11-16` | Two different LJ coordinates inside the frontend (N19). | M5 |
| Map (D6) | F `GeoMap.tsx:575-577` OSM tiles; F `lib/api/geo.ts:151-160` public OSRM | Still open. | List-first UI |
| Vehicles (N24) | F `routes/driver._app.vehicles.tsx` → `LiveVehicles` | Confirmed: no link anywhere. `RoleLayout.tsx:237` only sets the active tab. | Link it |
| Bookings | F `BookingWorkspace.tsx:360` | Shows a hard-coded "+20 Green Points · ~1.2 kg CO₂" on every completed booking. **New finding N53.** | Remove |
| C4 | B `app.ts:89-90` | Commute routes are still mounted twice. The frontend calls only `/commute/*` (checked), so removing the bare `/api` mount is safe. | Backend M6 |
| Infra | F `routes/__root.tsx:1,147` | The React Query provider exists but nothing uses it. Unit tests run as `node --test "src/**/*.test.ts"` and need pure modules with relative `.ts` imports and no `@/` alias (pattern: `lib/sos-status.test.ts`). | Use both |

**Returning-user taps today** (from source):
- **Rider, scheduled:** dashboard preset link (`student._app.dashboard.tsx:130-147`) → "1-Click Request" = 2 taps. The pickup is a preset, never the rider's own location.
- **Rider, live:** Find (1) → GPS pre-fills pickup → there is no LJ chip among destinations (`find.tsx:591`), so the rider taps the field (2), types, picks a suggestion (3) → Search (4) → Broadcast (5). The request never reaches a driver.
- **Driver:** Offer (1) → route preset (`RideEditor.tsx:341-371`) (2) → Publish (3). This publishes a ride 30 min ahead (`:37-40`). Nothing makes the driver available for live requests.

## 2. Design decisions (additive; follows plan 6a-6h)

**2.1 Placement: no new route files**, so `routeTree.gen.ts` is not regenerated.
- **Passenger:**
  - `RideNowCard` at the top of `/student/dashboard`.
  - `/student/find` gets `validateSearch` `mode?: "now"|"scheduled"` and two tabs.
  - `LiveRequestBanner` in `RoleLayout` while a request is open.
- **Driver:**
  - `GoOnlineCard` on `/driver/dashboard`, with a compact copy in `LiveDriverToday`.
  - `DriverLiveLayer`, mounted in `RoleLayout` when `role==="driver"`, owns the session, heartbeat, GPS, offer queue and `LiveOfferSheet`, so offers reach the driver on any page.
- **Feature flag:** the server decides. `enabled:false` in the GET responses hides both cards, and Find shows only Scheduled (plan rollback). There is no `VITE_` flag.

**2.2 Contract the UI uses** (all calls go through `F lib/api/live.ts`, so a path change touches one file; align with the M6 backend blueprint):

| Endpoint | Request | Response |
|---|---|---|
| `GET /api/commute/live` | — | `{enabled, serverNow, session: SessionView\|null, prepared: {direction\|null, gate:{id,label}, homeArea:{label}, vehicle:{id,label,seatCapacity}, seatsDefault, seatsMax, departAtOptionsMin:[0,10,20,30]}\|null, blockers:[{code,message}], pendingOffers: OfferView[]}` |
| `POST /api/commute/live` | `{direction, gateId, seats, vehicleId, departAt?, reuseRideId?, confirmReuse?}` | 201 `{session, reusedRide?:{id,departureTime,bookedCount}}` |
| `POST /api/commute/live/heartbeat` | `{position?:{lat,lng,accuracyM,fixAt}}` | `{session}` |
| `DELETE /api/commute/live` | — | `{session, ride:{kept,cancelled}}` |
| `POST /api/ride-requests/live/:id/offers/:offerId/accept` and `/decline` | decline: `{reason?}` | accept: `{booking:{id,rideId}}`; replaying an accept returns the same booking |
| `POST /api/ride-requests/live/preview` | `{pickup, destination, seats}` | `{nearbyOnline, eligibleForRoute, scopeKm, capped, computedAt}` (12 per minute per user) |
| `POST /api/ride-requests/live` | `{pickup:{source:"gps"\|"meeting_point"\|"gate"\|"pin"\|"landmark", lat,lng,label, accuracyM?, fixAt?, placeId?}, destination:{gateId?\|lat,lng,label}, seats, clientRequestId}` | 201 `{request: RequestView}` |
| `GET /api/ride-requests/live/current` | — | `{enabled, serverNow, request\|null, recentDestinations:[{label,lat,lng}] (≤3, own requests only)}` |
| `PATCH /api/ride-requests/:id/cancel` (exists) | — | updated request |
| `GET /api/rides/live-available` (rewritten) | pickup | `{cells:[{lat,lng,label,count,phase}], nearbyOnline, scopeKm, capped, computedAt}`. `drivers` is dropped; the old client's `Array.isArray` check already tolerates that. |
| `GET /api/admin/live-requests` (`rides.monitor`) | — | `[{id, phase, ageSec, eligibleCount, rounds}]`, counts only |

**View shapes** (each carries `rev`, a counter that increases on every change, plus `serverNow`):
- **SessionView:** `{id, rev, status:"online"|"ended", phase:"waiting_at_origin"|"moving"|"arrived", direction, origin:{label,gateId?}, destination:{label}, seatsOffered, seatsFree, departAt, expiresAt, eligible, ineligibleReason?:"gps_required"|"gps_stale"|"seats_full"|"app_inactive"|"affiliation_pending", endReason?:"driver_offline"|"expired"|"suspended"|"vehicle_revoked"|"app_closed"|"arrived", rideId?, heartbeatSec}`
- **OfferView:** `{offerId, requestId, round, expiresAt, pickupArea:{label, offRouteKm}, dropArea:{label}, detourKm, detourMin, pickupEtaMin, seats, passengerBadge}`. It has no passenger name before acceptance.
- **RequestView:** `{id, rev, phase:"searching"|"accepted"|"no_match"|"cancelled"|"expired", closeReason?:"no_eligible_drivers"|"no_driver_accepted"|"passenger_cancelled"|"request_timeout", direction, pickup:{label}, destination:{label}, seats, createdAt, expiresAt, eligibleCount, currentRound, rounds:[{round, contactedDriverCount, startedAt}], booking?:{bookingId, rideId, driverFirstName, vehicleLabel, pickupEtaMin}, fallbackSearch:{sourceLat,sourceLng,destinationLat,destinationLng,departureDate}}`

**Socket events** (server → `user:<id>`, sent after the database commit):
- `live_offer` (OfferView)
- `live_offer_closed` `{offerId, requestId, reason:"accepted_by_you"|"taken"|"expired"|"withdrawn"|"cancelled"|"declined"}`
- `commute_session_updated` (SessionView)
- `live_request_updated` (RequestView)
- `live_radar_updated` to the `corridor_radar` room. It replaces `live_driver_moved`.

No new client-to-server events.

**Error codes:**
- `LIVE_COMMUTE_DISABLED` 503
- `AFFILIATION_PENDING`, `ROUTE_INCOMPATIBLE` (details.reason), `SCHEDULED_RIDE_CONFLICT` (details.ride), `REUSE_CONFIRMATION_REQUIRED` (details.ride), `REUSE_CHOICE_REQUIRED` (details.candidates), `SESSION_ALREADY_ONLINE`, `ACTIVE_REQUEST_EXISTS` (details.request), `OFFER_EXPIRED`, `OFFER_TAKEN`, `OFFER_WITHDRAWN`, `SEATS_FULL`: all 409
- `PICKUP_REQUIRED`, `PICKUP_STALE`, `TRIP_TOO_SHORT`, `SEATS_OVER_CAPACITY`: 400
- `PASSENGER_POLICY` 403
- 429 on preview

**2.3 State, reload and reconnect (6g):**
- React Query keys `["live","session"]` and `["live","request"]` are loaded on mount, so a reload restores state.
- Socket events call `setQueryData` only when `rev` is newer. A full GET snapshot replaces local state.
- The shared socket refetches both keys on every connect after the first, on `visibilitychange` to visible, on window focus, and on Capacitor `App` `appStateChange` when active.
- While the socket is down, the client polls every 5 s (passenger searching) or 10 s (driver online).
- Socket `auth` is a callback that reads the current token. A `connect_error` mentioning "expired" triggers `refreshAccessToken` once, then a reconnect.
- Countdowns use `expiresAt - (serverNow + (Date.now() - receivedAt))`, so they survive device clock skew and background-tab timer throttling.

**2.4 Pickup (P6), never invented:**
- GPS is used only if the fix is ≤ 60 s old and accuracy ≤ 100 m.
- If accuracy is worse: "Your location is approximate (±350 m) — choose a meeting point or pin."
- If location is denied or unavailable: a picker with M5 meeting points and gates, landmark search (`LocationSearchInput`, `enableGpsButton={false}`), or a pin (`LocationMapPicker requireMove`).
- Permissions: `navigator.permissions.query` with state `granted` fetches silently; `prompt` shows a "Use my location" chip; `denied` opens the picker.
- Request stays disabled until a pickup with a source exists.
- Direction comes from the gates: a gate as pickup means `from_campus`; a gate as destination means `to_campus`. If neither end is a gate: "Live rides go to or from campus — use Scheduled."

**2.5 Counts (P10).** `lib/live/format.ts`:
- **Preview:** "4 drivers online within 5 km · 2 can take this route now", plus "(showing up to 20)" when capped, plus "updated 12 s ago".
- **Searching:** "2 drivers can take this route · asking 2 now · round 1 of 2".
- The two numbers are never added together, and no IDs are shown.
- Preview is debounced 800 ms and refreshed every 30 s (≤ 3 calls per minute). On 429: "Counts paused".

**2.6 GoOnlineCard (R6/R7):**
- **Prepared:** one button, "Go online · LJ Main Gate → Home area (Iscon) · 1 seat · leaving now". Controls: ⇄ reverse, a seat stepper (≤ `seatsMax`), and departAt chips +10/+20/+30 for evening. If `direction` is null, it shows two Go-online buttons (one explicit choice, still 1 tap).
- **Blockers:** each has a fix link (commute section, `/driver/vehicles`); pending affiliation is shown as text only.
- **Online:** phase text, e.g. "Waiting at LJ Main Gate — GPS not needed" or "GPS live". Also seats free, "Online until 09:30", and the ineligible reason (e.g. "Not receiving offers: GPS lost [Retry]"). Go offline asks for confirmation when there are bookings ("booked passengers stay booked").
- **Ended by the server:** the reason and the time are shown.
- **Reuse (6e):** each 409 gets an inline dialog. Confirm-first ("2 passengers booked for 08:15 — go online for this ride now?"); pick one of two rides; incompatible or conflict shows the reason with "Edit ride" and "Continue without live offers".
- Copy (F8): "Offers arrive only while GreenRide is open on this device."
- Heartbeat runs every `heartbeatSec`. GPS watching starts only in `moving` phase (a `to_campus` session needs it at once).

**2.7 LiveOfferSheet (R8):**
- Built on Radix `AlertDialog`, so it has `role="alertdialog"` and focus trapping.
- Shows pickup area with distance off route, drop area, "+1.2 km · +4 min", seats, ID badge (`PassengerIdBadge`), the countdown, and Decline / Accept.
- One gentle cue per offer: `navigator.vibrate?.(200)` plus a title prefix. No sound loop (native haptics are backlog F12).
- The countdown is announced at the start and once at 10 s.
- Offers queue by `expiresAt` ("1 more waiting").
- When an offer closes, the sheet shows "Taken by another driver", "Cancelled by the passenger" or "Time's up" for 2 s and disables Accept.
- Accept disables after the first tap, and retries are safe because the server returns the same booking. Success links to Today.

**2.8 Passenger states (P9).** `LiveRequestStatus`, with a `role="status" aria-live="polite"` region:
- **searching:** the counts line, a round bar driven by `expiresAt` (no invented progress), and Cancel.
- **accepted:** driver first name, vehicle, ETA, and "Open live ride" → `/student/track/$id` (boarding code).
- **no_match:** reason in words + `ScheduledFallback`, which runs the existing `/rides` search with `fallbackSearch` and an IST date, + "Try again".
- **cancelled:** "Request again".
- **expired:** the time it ended + the fallback.

**2.9 List view without the map:**
- `DriversNearbyList` is a `role="list"` of cells, e.g. "Departing LJ Main Gate ~10 min · 1 seat" (no marker) or "Moving near Iscon · 2 seats".
- The map stays hidden behind "Show map". Its preference is kept in try/catch `localStorage`.
- Targets are at least 44 px; errors use `role="alert"`.

**2.10 Taps after (returning, prepared user):**
- **Rider:** last-used or gate destination chip pre-selected → "Request ride" = **1 tap**. A different destination: chip + Request = **2 taps**. Location denied: + meeting point = 3 (2 once it is remembered).
- **Driver:** **1 tap** to go online; 2 when the reuse confirmation applies; 1 tap to accept an offer.

## 3. Implementation order

**Backend prerequisites, frontend-facing only (owned by the M6 backend work):**
- B1: optional `ApiError.details`; `rideBooking.routes.ts:147-158` returns `code` and `details`.
- B2: the endpoints and views in 2.2, with `rev` and `serverNow`.
- B3: the socket events, sent after commit. Live offers create no `Notification` rows and no `new_ride_request`.
- B4: radar returns cells.
- B5: seed and demo-stack changes (section 5).

**Frontend:**
1. `lib/ride-api.ts`: extract `buildApiError(status, body)`. `ApiRequestError` gains `code?` and `details?`. Export `istToday` (moved from `find.tsx:17`).
2. `lib/realtime/socket-client.ts` (pure, with an injectable `io` factory) and `lib/realtime/useRealtime.ts`: one socket per tab, `useSocketEvent`, `useOnResync`. Move `useNotifications.ts` onto it. In `LiveDriverToday.tsx`, `RideChat.tsx`, `track.$id.tsx` and both SOS pages, change `auth` to `(cb)=>cb({token: currentToken()})`.
3. `lib/api/live.ts`: types and client functions.
4. Pure modules: `lib/live/format.ts`, `countdown.ts`, `pickup.ts` (pickup rules and `liveTripDirection`), `reducer.ts`.
5. Hooks: `lib/live/useLiveRequest.ts`, `useCommuteSession.ts` (offers, heartbeat, GPS), `useLivePreview.ts`, `useLiveRadar.ts`. Delete `lib/useLiveCorridorRadar.ts`. Replace `GeoMap.tsx:18-39` with a `RadarCell` type.
6. `components/location/LocationMapPicker.tsx`: add `requireMove` (default false, so current callers keep their behaviour).
7. New `components/live/`: `PickupChip`, `PickupPicker`, `DestinationChips`, `SeatStepper`, `CountsLine`, `RideNowCard`, `LiveRequestStatus`, `ScheduledFallback`, `DriversNearbyList`, `LiveRequestBanner`. `RoadRoutePreview` takes `radarCells` for the optional map.
8. Passenger wiring:
   - `routes/student._app.dashboard.tsx`: RideNowCard at the top; the preset card at `:114-160` moves below it.
   - `routes/student._app.find.tsx`: add tabs. Delete `:182-207` (`/rides/:id` from the radar), `:416-480` and `:818-843` (broadcast; replaced by a "Try Ride now" link). Replace `:675-787` with `DriversNearbyList`.
   - `RoleLayout.tsx`: the banner.
9. Driver wiring:
   - `components/live/GoOnlineCard.tsx` on `driver._app.dashboard.tsx` above `:128`, compact copy in `LiveDriverToday.tsx`.
   - `components/live/LiveOfferSheet.tsx` and `DriverLiveLayer.tsx` in `RoleLayout.tsx` next to `<Outlet/>` (`:413`).
   - Vehicle row links to `/driver/vehicles`. Add Vehicles to the driver sidebar/account config (N24 for 6h).
10. `BookingWorkspace.tsx:259-261`: when `rideId` is empty, show "Live request · {phase}" linking to Ride now. Remove `:360` (N53).
11. `routes/admin._app.rides.tsx`: a "Live requests" panel gated by `rides.monitor`, showing counts per round.
12. `useNotifications.ts:121-126`: no toast for live requests.
13. `docs/release/DEMO_SCRIPT.md` live segment and the `HANDOVER.md` checkpoint.

## 4. Tests to write first

**Frontend** (`node --test`). Each fails today: the module or export does not exist, and test 1 also fails on behaviour because the `code` is dropped.

1. `src/lib/ride-api-errors.test.ts`
   - A 409 with `ROUTE_INCOMPATIBLE` keeps `code` and `details`.
   - The MFA 403 path is unchanged.
   - A 5xx gives the generic message.
2. `src/lib/realtime/socket-client.test.ts`
   - `auth` returns the newest token after it changes.
   - On "expired", refresh runs once, then reconnect.
   - The resync callback runs on reconnect but not on the first connect.
   - Two subscribers share one `io()` call.
3. `src/lib/live/format.test.ts`
   - Exact preview and searching lines.
   - The "(showing up to 20)" suffix when capped.
   - Singular wording.
   - Eligible and contacted are never summed.
   - 24-character hex IDs in the input never appear in the output.
   - Offer summary text.
4. `src/lib/live/countdown.test.ts`
   - A device clock 90 s fast still gives 40 s.
   - Never negative.
   - Announces once at ≤ 10 s.
5. `src/lib/live/pickup.test.ts`
   - A 61 s old fix is stale; a ±150 m fix needs a choice.
   - An unmoved pin is rejected; typed "lj" gives no pickup.
   - A meeting point is accepted with its id.
   - Direction comes from the gate end.
6. `src/lib/live/reducer.test.ts`
   - Offers: add, dedupe, close removes, a snapshot restores them after reload, ordered by `expiresAt`.
   - Requests: an older `rev` is ignored.

**Backend contract tests the UI depends on:**
- `backend/tests/live-commute-contract.test.ts`
  - Error code is passed through on `/api/ride-requests/*` (fails today at `rideBooking.routes.ts:147-158`).
  - `GET /commute/live` returns `pendingOffers` after an offer (404 today).
  - The `live_request_updated` payload deep-equals `request` from GET current (via `socket.io-client`).
  - Count payloads contain no driver IDs and no positions.
- **Radar test:** `cells` only, with no `rideId` and no `driverName` (fails today at `ride.service.ts:823-824`), and no rides that are only scheduled (fails at `:725-732`).

## 5. Browser evidence and seed

**Harness `backend/e2e/m6-live-commute.mjs`.** Follow the `m1-scheduled-trip.mjs` pattern: SIMULATED GPS banner; failed runs go to a temp folder and never replace the evidence folder `docs/release/evidence/m6-live-commute/<scenario>/`. Each run records commit, dirty flag, tap counts, offer delivery latency and time from request to accept, and requires 0 console errors.

Two sessions: `demo.driver.c@greenride.test` (Sedan C, 3 seats; avoids the M1 drivers A and B) and `demo.rider1@greenride.test`.

- **`--scenario morning`:**
  - Card prepared → Go online (driver taps = 1).
  - Rider counts preview → gate chip + Request (rider taps ≤ 2).
  - Searching shows "1 can take this route · asking 1".
  - The sheet appears with a countdown → Decline → rider sees no_match, the fallback list and Try again.
  - Driver reloads while the sheet is open: the sheet comes back with the remaining time.
  - Accept → rider sees accepted. Rider reloads and still sees accepted. Boarding code appears in track.
  - Timeout run (driver ignores the offer) → "Time's up". Cancel run → "Cancelled by the passenger".
  - `setOffline(true)` for 8 s while searching, then the UI equals the GET snapshot.
  - Go offline: the booking is kept.
- **`--scenario evening`:** the driver context has no geolocation permission. Session `from_campus` from LJ Main Gate, departAt +10. Rider pickup is the gate chip. The same-gate pickup is accepted before departure. The radar list reads "Departing LJ Main Gate ~10 min" with no marker.
- **`--scenario denied-gps`:** `demo.rider2` without permission. The picker path is used; an unmoved pin is refused; no request carries LJ coordinates unless the rider chose them.
- **`--scenario no-map`:** abort OSM tile and OSRM requests. The whole flow works keyboard-only through the list view, and the accessibility snapshot shows the live regions.
- **Optional third context:** `demo.safety@greenride.test` sees the admin counts per round.

**Seed** (`backend/src/scripts/demo/seed-demo.ts`, idempotent):
- Driver C and Driver D: saved commute with home areas Iskcon and Gota (synthetic, snapped to ~500 m), the M5 LJ Main Gate id, all 7 days, seats 2, affiliation verified via admin source.
- Rider One: no extra data; gate chips come from M5.
- Rider Two: untouched.

**`backend/src/scripts/demo-stack.ts:~143`:** add `LIVE_COMMUTE_ENABLED='true'` and `PASSENGER_INSTITUTE_POLICY='any_lj'`. The harness resets state through the API (`DELETE /commute/live`, cancel) and never touches the database directly.

## 6. Migration, rollback, risks, decisions

- **Migration:** none in the frontend. After backend step 6i, old broadcasting requests show as "Live request · expired". Only the map toggle uses `localStorage`.
- **Rollback:** `LIVE_COMMUTE_ENABLED=false` hides both cards and leaves Scheduled only. Frontend commits can be reverted on their own. The Android shell loads the deployed site, so no rebuild is needed.
- **Risks:**
  - M5 is not done, so the gate chips are blocked; do not hard-code gates.
  - Do not stage `routeTree.gen.ts`; no route files are added.
  - N51 is fixed only if every socket switches to the auth callback.
  - Background tabs throttle timers, so offers are foreground-only and this is disclosed.
  - The preview rate limit is handled by debouncing.
  - With two tabs open, the second tab's sheet closes with `accepted_by_you`.
  - The `ride_accepted` toast may duplicate the RideNow status; suppress it while the card is visible.
- **No new owner decisions.** Push stays foreground-only and disclosed (open decision 6). Gate coordinates are seeded demo values (open decision 3). Passenger policy is `any_lj`. Hiding the passenger name until acceptance is a privacy-first UI default that can be reversed later.
