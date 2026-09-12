# Phase 3B — Passenger discovery and deterministic matching

## 1. Existing functionality discovered

Phase 3A already supplied GET /api/rides, GET /api/rides/:id, text filters, future/status/remaining-seat checks, safe display projections, current driver/vehicle eligibility, and an internal nearby helper. Search/detail routes were unauthenticated. Ride has GeoJSON source/destination/currentLocation, coordinates, routePolyline, intermediateStops, departureTime and arrival estimates. Existing source/destination/currentLocation 2dsphere and status/departure/visibility indexes were retained. Remaining seats means availableSeats minus bookedSeats. No backend distance utility or smart-match algorithm was found. Passenger find/detail pages used RIDES demo data and simulated booking/acceptance/completion timers. Route fields exist, but the current publish flow does not populate reliable corridor geometry.

## 2. Changes made

Extended the existing RideService rather than introducing another search API/service. Added indexed endpoint matching, centralized scoring constants and a MongoDB spherical-distance expression helper. Secured both discovery routes using existing account authentication. Replaced passenger demo pages with live search/read-only details. Updated prior Phase 3A disclosure tests to authenticate a passenger, as anonymous access is intentionally no longer supported. Fixed a dependency bug where the legacy allowWomenOnly filter could override the audience restriction. Existing driver mutations and Phase 2B verification code remain unchanged by Phase 3B.

## 3. Search eligibility rule

Viewer: authenticated, isVerified=true, accountStatus=active. Passenger access does not require a DriverProfile or driver verification. An active driver in MANUAL_REVIEW/UNDER_REVIEW can search as a passenger. Suspended/blocked/deactivated/unverified viewers are denied. The supplied TEST 4 contradicted the explicit access policy by saying suspended viewers are allowed; the explicit access policy takes precedence.

Ride: isDeleted=false, future departure, offered-minus-booked seats at least requested seats, eligible lifecycle, public visibility, allowWomenOnly not true, driver account active/OTP verified with Driver role, DriverProfile VERIFIED, and an approved vehicle/RC linked to the same driver and profile. Restricted audiences remain excluded until reliable audience-membership policy exists. Stored public visibility means visible to authenticated campus accounts, not the internet.

## 4. Searchable statuses

Only upcoming and scheduled. active, ongoing, completed, cancelled, expired are excluded. No new statuses or seat inventory mutations.

## 5. Geospatial strategy

MongoDB $geoNear on source.location applies the existing source 2dsphere index, pickup radius and eligibility query. Destination $geoWithin/$centerSphere excludes incompatible endpoints. Destination distance uses a spherical haversine expression after indexed filtering. Coordinates are longitude,latitude; labels are display context and do not restrict coordinate matches. Default pickup and destination radius: 2,000m; accepted range: 100–10,000m. A local endpoint direction-vector comparison excludes reverse/perpendicular travel; it is not a road-routing or corridor engine.

## 6. Time matching

Search dates use Asia/Kolkata (+05:30), independent of server/browser timezone. Optional preferredTime is ISO8601 with an offset and must belong to the selected campus date. Default tolerance: 60 minutes, configurable per request within 5–180 minutes. Query intersects the campus day, tolerance window and future-only rule. Without preferredTime, time contributes full credit and all future departures on the day are candidates. Legacy date-only text search also uses the campus timezone.

## 7. Match score

Deterministic, not machine learning:

score = round(35 × directionAlignment + 25 × pickupQuality + 20 × timeQuality + 10 × destinationQuality + 10 × preferenceQuality)

Direction alignment is the positive cosine of the passenger/ride endpoint directions. Pickup/destination quality = max(0, 1 − distance/radius). Time quality = max(0, 1 − absoluteTimeDifference/tolerance). Preference quality is the fraction of requested luggage/helmet preferences satisfied, or 1 when none are supplied. Weights/defaults live in backend/src/services/rideMatching.ts. Hard failures are removed first; scores below 40 are excluded. Labels: 90+ Excellent Match, 75+ Very Good Match, 60+ Good Match, otherwise Fair Match. Responses include human-readable proximity/time/seat reasons, not verification internals.

## 8. Ranking and pagination

MongoDB sorts all eligible scored candidates by score descending, time difference ascending, pickup distance ascending, departure ascending, then _id ascending. Only then does $facet apply page/limit and count total results. Default limit 10, maximum 100. No pre-ranking candidate cap that could hide better results. Page is validated and bounded. The legacy text-only query path retains its supported sorting behavior and has no artificial match score without coordinates.

## 9. API endpoints and input

GET /api/rides and GET /api/rides/:id now require authentication. No duplicate endpoint was created. Existing management routes are preserved.

Smart query requires sourceLng, sourceLat, destinationLng, destinationLat, departureDate (YYYY-MM-DD). Optional: source/destination labels, preferredTime, availableSeats (1–8), pickupRadius, destinationRadius, timeTolerance, allowLuggage, helmetAvailable, existing rideType/vehicleType/driverRating filters, page and limit. Any coordinate input requires the full coordinate quartet and date. Invalid dates/coordinates/radii/pagination and mismatched preferred date return 400. Coordinate matching always uses smart ranking; legacy sort controls apply to text-only searches.

## 10. Frontend changes

/student/find now accepts route labels/coordinates, campus date, optional time, seats, radii and amenity preferences. It displays loading/error/empty states, scores/reasons, remaining seats, driver/vehicle display data, departure and pagination. Submitted filters are retained for next/previous page requests. /student/ride/$id loads current safe details and handles unavailable rides without falling back to a demo. Booking, acceptance, ratings and completion simulations were removed from this page. Shared ride-api client now has passenger types and neutral account sign-in messaging.

## 11. Index changes

None. Existing indexes suffice for this scope. A representative $geoNear execution-plan assertion checks source.location_2dsphere. This verifies indexed pickup lookup, not that MongoDB combines every existing index in the full pipeline.

## 12. Security protections

Existing database-backed authenticate middleware gates all discovery endpoints; no driver gate is applied to viewers. All hard eligibility checks precede scoring. Explicit projections reuse Phase 3A allowlists. No license/RC numbers, enrollment, StudentMaster IDs, email/phone, OCR/audit/security fields are returned. Restricted audiences fail closed, including the legacy women-only flag filter. Queries are validated in the service; text regex metacharacters are escaped. Match aggregation has a 10-second execution limit. No booking, seat reservation or payment is performed.

## 13. Phase 3B files changed

- backend/src/routes/ride.routes.ts
- backend/src/services/ride.service.ts
- backend/src/services/rideMatching.ts (new constants and expression helper)
- backend/src/validations/ride.validation.ts
- backend/src/scripts/test-phase3a-security.ts (authenticated disclosure assertions)
- backend/src/scripts/test-phase3b-discovery.ts (new HTTP/MongoDB suite)
- backend/package.json (test:phase3b)
- GreenRidemainV1/src/lib/ride-api.ts
- GreenRidemainV1/src/routes/student._app.find.tsx
- GreenRidemainV1/src/routes/student._app.ride.$id.tsx
- This report and project brain notes.

The workspace already contained Phase 3A work plus edits to database cleanup scripts and campusEvent.model.ts; those unrelated edits were preserved.

## 14. Validation

See final results below. Tests use actual Express routes, JWT authentication and MongoDB; uniquely identified fixtures are removed in finally. Coverage includes viewer status, driver status, lifecycle, seats, geospatial distance, time score, destination and reverse direction, safe fields, pagination/ranking, preferences and index use. npm run test:phase3b is the new suite.

## 15. Performance notes

No application-level full-ride-collection distance loop. Candidate filtering/scoring/ranking runs in MongoDB, and only a result page is populated/formatted in Node. Existing Phase 3A eligibility lookup enumerates active profile/vehicle pairs; replacing that with scalable joins or a materialized eligibility policy is a future optimization. Sorting/counting cost grows with eligible candidates, even though the result page is bounded. No large-scale load benchmark was performed.

## 16. Known limitations

Manual coordinate entry remains because no map/geocoder is configured. Direction compatibility is a local endpoint approximation suitable for campus trips, not traffic-aware routing or guaranteed road accessibility. Advanced intermediate-stop/polyline corridor matching is deferred. Campus/community/women-only visibility remains excluded rather than inferring membership/gender from missing or untrusted fields. No persisted query state across navigation, live availability subscription, snapshot pagination, or cross-collection transaction for eligibility changes during a request. Data can change after a search; details recheck current eligibility. Browser visual interaction was not part of the automated validation.

## 17. Deferred to Phase 3C/later

Ride requests, acceptance/rejection, transactional booking and seat reservations, notifications and payment. Ratings/completion are unchanged outside the now-read-only passenger details page. Better location selection and advanced corridor routing remain separate enhancements.

## Final validation results — September 11, 2026

| Check | Result |
|---|---|
| Phase 3B HTTP/MongoDB discovery suite | PASS — 30 checks |
| Phase 3A service suite | PASS — 13 checks |
| Phase 3A HTTP security suite | PASS — 39 checks |
| Phase 2B verification | PASS — 8 checks |
| Student identity binding | PASS — 5 checks |
| Zero-false-positive suite | PASS — 5 checks |
| Account/driver separation and OTP activation | PASS |
| Backend npm run build | PASS after correcting test-table typing |
| Frontend npm run build | PASS, client and server output |
| Frontend npx tsc --noEmit | PASS |
| Existing source 2dsphere index plan assertion | PASS |
| git diff --check | PASS |

Initial backend compilation found a typing error in the new invalid-input test table; this was corrected and the final standalone build exited successfully. No application runtime test failures remain. Existing frontend bundle-size/tooling warnings do not fail the build. Visual browser interaction and load testing were not performed.

Final verdict: READY
