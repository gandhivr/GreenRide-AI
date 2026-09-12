# Phase 3C implementation report

Date: September 11, 2026

## 1. Existing RideRequest architecture
Reused the existing Mongoose RideRequest model: ride/passenger references, pending/accepted/rejected/cancelled/expired statuses, GeoJSON pickup/drop, requested seats, timestamps, expiry, match and queue fields. There was no request-management API or transactional allocation service. Existing geo and lookup indexes remain.

## 2. Existing Booking architecture
Reused Booking with ride/passenger/driver/profile/request references, lifecycle status and timing fields. Preserved the existing unique ride/passenger constraint. The legacy seatNumber field is an ordinal, not a reliable seat quantity. Added seatsBooked. rideOTP is optional and excluded by default; this phase does not generate or verify ride-start OTPs.

## 3. Changes made
Added RideBookingService and authenticated booking routes, transactional notifications, conditional seat allocation, duplicate indexes and live frontend workflows. Ride edits now reject pending requests; cancellation rejects rides with confirmed bookings. No additional runtime dependencies were installed.

## 4. Request lifecycle
Authenticated active OTP-verified passenger submits 1–8 integer seats. Identity and lifecycle fields come from the server. Requests use the ride's displayed pickup/destination; pending allocates no seats. The verified owner may accept or reject. The passenger may cancel pending requests. Rejected/cancelled requests remain in history, and another manual request is allowed if the ride remains eligible. Past/cancelled rides make pending requests non-actionable: effectiveStatus is expired/cancelled, while stored history remains unchanged.

## 5. Booking lifecycle
Acceptance produces one confirmed booking linked to its request with the exact seatsBooked quantity. Repeated acceptance returns the existing booking without allocating again. Confirmed cancellation is deliberately rejected until a complete cancellation/restoration workflow exists. Existing ride/passenger uniqueness also prevents lifetime rebooking after a legacy cancelled booking.

## 6. Seat source-of-truth
Ride.availableSeats is total offered passenger capacity. Ride.bookedSeats is allocated inventory. Remaining capacity equals availableSeats minus bookedSeats. Pending and rejected requests do not alter this inventory. Booking.seatsBooked records how many seats a confirmed request received.

## 7. Atomic/concurrency strategy
MongoDB transactions use snapshot reads and majority writes. Acceptance conditionally increments bookedSeats only if remaining capacity covers requested seats, then accepts the request, creates its booking and inserts the notification in the same transaction. Any failure rolls back every write. Mongoose retries transient transaction conflicts. Ride version increments interlock these writes with existing optimistic ride edit/cancel checks.

Transactions require a MongoDB replica set or supported sharded deployment. The local Windows MongoDB service was converted to the greenride-local single-node replica set with existing data preserved. Its configuration backup is C:\Program Files\MongoDB\Server\8.2\bin\mongod.cfg.greenride-20260911192944.bak. Primary election was verified and the full booking suite passed on this database. Application code uses MONGO_URI and also supports Atlas. Standalone transaction attempts return a safe 503 rather than partial allocation.

## 8. Duplicate prevention
A unique partial ride/passenger index covers pending and accepted requests. A unique request reference index covers bookings, alongside the preserved ride/passenger unique booking index. Server checks provide clear conflicts, and indexes close concurrency gaps. Mutations await index initialization; index failures never silently disable duplicate protection. A deployment with legacy duplicate records must reconcile those records before these indexes can build; no historical data is automatically deleted.

## 9. Ownership/IDOR controls
Authentication determines the actor. Every operation checks current account eligibility. Only an active verified owning driver manages incoming requests. Passenger lists/cancellation are scoped to the authenticated passenger. Active drivers undergoing document review may request as passengers, but cannot host/manage queues. Self-requests are denied. Ride availability, driver/profile/vehicle eligibility, future departure, visibility and seat requirements are checked server-side. Responses select display fields and omit password, OTP, DL/RC, private email/phone and verification/audit details.

## 10. API routes
All paths below have /api prefix and require authentication.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /rides/:rideId/requests | Submit pending request; body seatsRequested |
| GET | /rides/:rideId/requests | Owner's queue for one ride |
| GET | /ride-requests/my | Passenger's paginated request history |
| GET | /ride-requests/incoming | Verified driver's paginated queue |
| PATCH | /ride-requests/:id/accept | Atomic booking/seat allocation |
| PATCH | /ride-requests/:id/reject | Reject pending request |
| PATCH | /ride-requests/:id/cancel | Cancel own pending request |
| GET | /bookings/my | Passenger's paginated bookings |
| GET | /ride-requests/notifications/my | Own recent booking notifications |

Pagination accepts page and limit; defaults 1 and 20, maximum limit 100.

## 11. Frontend changes
Passenger ride details now offer seat selection and a confirmation dialog, then show pending status and a link to requests/bookings. Driver requests use real incoming data with accept/reject controls, busy states and errors. Passenger bookings show request history, pending cancellation, confirmed bookings and manual search after rejection. Both workspaces show recent notifications and refresh controls. Full-capacity acceptance and booked-ride cancellation controls are disabled/hidden. Request form state resets when navigating to a different ride.

## 12. Notification behavior
Existing Notification collection stores passenger submission confirmation, driver incoming request, passenger acceptance/rejection, and driver pending-cancellation events. Acceptance notification commits atomically with booking and seats; retries do not duplicate it. The UI fetches the latest 20 own booking-event notifications. Delivery is refresh-based, not push. Cancelling an unbooked ride marks pending requests effectively cancelled on refresh; it does not fan out separate cancellation notifications.

## 13. Files changed
Phase 3C touches backend/package.json, src/app.ts, models/rideRequest.model.ts, models/booking.model.ts and services/ride.service.ts; adds services/rideBooking.service.ts, routes/rideBooking.routes.ts and scripts/test-phase3c-bookings.ts, with-test-replica.mjs, enable-local-replica.ps1 and init-local-replica.mjs. Frontend changes include lib/ride-api.ts, components/ride/RequestSeatPanel.tsx, components/ride/BookingWorkspace.tsx, routes/student._app.ride.$id.tsx, student._app.bookings.tsx, driver._app.requests.tsx and driver._app.manage.tsx. Project Brain records and this report document the result. Earlier Phase 3A/3B work and unrelated existing edits are preserved.

## 14. Test results
Backend TypeScript build PASS. Frontend TypeScript check and production build PASS. Phase 3C real HTTP/MongoDB suite: 29 PASS, 0 FAIL, both on an isolated disposable replica set and on the configured local database. Tests clean their fixture records. Browser visual interaction was not verified.

Run from backend: npm run test:phase3c:database against a configured replica set. For isolated tests, set MONGOD_BINARY to the installed mongod executable and run npm run test:phase3c. The isolated runner owns a temporary data directory and never changes application data.

## 15. Concurrency test results
Last seat with 1+1 requests: exactly one acceptance. Two seats with 1+1: both accepted. Two seats with 2+2: exactly one acceptance. Concurrent repeated acceptance creates one booking and one allocation/acceptance notification. Concurrent duplicate submission creates one active request. Acceptance versus pending cancellation and ride cancellation maintains consistent final state. Injected booking creation failure after the allocation write rolls back seats, status, booking and notification.

## 16. Regression results
Phase 3A: 13 service checks and 39 HTTP security checks PASS. Phase 3B: 30 discovery/security/geospatial checks PASS. Phase 2B: 8 checks PASS. Student identity binding: 5 PASS. Zero-false-positive security: 5 PASS. Account/driver separation and OTP activation suite PASS. Existing build warnings about bundle size and tsconfig-path plugin remain non-blocking.

## 17. Remaining limitations
Confirmed-booking cancellation/restoration is not yet supported; drivers cannot cancel booked rides. Request pickup/drop is the listed ride endpoint pair, not a custom corridor stop. Search match context is not persisted as a trusted score, so the queue explicitly shows score unavailable rather than displaying a fabricated score. Notifications refresh on demand. Local single-node replication enables transactions but does not provide production high availability. Atlas compatibility uses standard transactions and indexes; no remote Atlas deployment test was performed. No browser visual QA or production load test was performed.

## 18. Deferred Phase 3D work
Ride-start OTP, ongoing/completed booking transitions, complete cancellation and seat-restoration policy, live tracking, payments, ratings, Green Points/carbon savings, SOS, chat and automated routing remain deferred. No automatic alternative booking or fabricated ML matching was added.

READY
