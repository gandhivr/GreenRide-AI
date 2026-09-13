# GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY
*Document Version: 1.0.0 | Date: September 2026 | Authority: Codebase-Grounded Audit*

---

## 1. Executive Summary

**GreenRide.AI** is an AI-orchestrated, closed-loop university carpooling and sustainability platform designed specifically for campus commutes. 

As of this audit:
- **Phases 1, 2, 3A, 3B, 3C, 3D, 6A, and 6B** are fully implemented on the backend and validated across automated test suites running against an isolated MongoDB replica set.
- **Core User Journeys (Auth $\to$ Driver Verification $\to$ Ride Publishing $\to$ Geospatial Search $\to$ Atomic Booking $\to$ Boarding HMAC-OTP $\to$ Live GPS Tracking $\to$ Ride Completion $\to$ Ratings & Green Points $\to$ Emergency SOS)** are operational and real.
- **Key Reality Gaps Identified**:
  - **Phase 6B Live Map**: Uses schematic SVG Bézier curve animations ($t \in [0, 1]$) with live coordinates displayed in status badges; a true GIS/geographic map projection (e.g. Mapbox / Leaflet) remains deferred.
  - **Client GPS Streaming**: Operates via controlled browser HTTP polling (4000ms passenger interval, 3000ms driver throttle); real-time WebSocket/Socket.io push is not implemented for GPS.
  - **Frontend Mock Data**: While operational pages (`student.find`, `driver.manage`, `driver.today`, `student.track`, `student.sos`, `admin.sos`) connect to live APIs, secondary screens (`student.dashboard`, `driver.dashboard`, `leaderboard`, `community`, `events`, `student.green`, `student.carbon`, `admin.analytics`, `admin.heatmap`) rely on hardcoded static data arrays or synthetic mathematical functions.
  - **Interactive Browser QA**: While all 11 automated test suites pass 100%, an end-to-end multi-device browser walkthrough with real users has not yet been conducted (`FULL INTERACTIVE BROWSER QA: NOT YET COMPLETED`).

---

## 2. Canonical Phase Map & Consolidation History

| Phase | Original Purpose | Current Implementation | Status | Tests | Key Files | Remaining Limitations |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | Foundation & Student Auth | Smart onboarding, email OTP, StudentMaster binding, active account gating, brute force lockout | **COMPLETED & FROZEN** | 21 passing | `auth.service.ts`, `auth.controller.ts`, `user.model.ts` | Email fallback simulated if SMTP credentials absent |
| **Phase 2** | Database Architecture & Integrity | 18 Mongoose models, cross-model references, cascading delete integrity, geospatial indexes | **COMPLETED & FROZEN** | 13 passing | `backend/src/models/*`, `test-phase2-database.ts` | Several models (`Chat`, `Achievement`, `Community`, `CampusEvent`) are schema-only |
| **Phase 2B** | Driver Onboarding & OCR | 3-step verification (Student ID, DL, RC), OCR text extraction, admin manual review portal | **COMPLETED & FROZEN** | 13 passing | `driverVerification.service.ts`, `admin._app.drivers.tsx` | OCR uses Tesseract with mock fallback if local binary fails |
| **Phase 3A** | Ride Lifecycle Management | Driver ride creation, vehicle linkage, pricing, capacity rules, driver ride management | **COMPLETED & FROZEN** | 52 passing | `ride.service.ts`, `ride.controller.ts`, `ride.model.ts` | Does not support multi-leg or recurrent scheduling yet |
| **Phase 3B** *(Consolidated Phase 4)* | Ride Matching & Geospatial Discovery | MongoDB `2dsphere` geospatial indexing, radius filtering, departure window matching, AI match score calculation | **COMPLETED & FROZEN** | 30 passing | `rideMatching.ts`, `ride.service.ts`, `test-phase3b-discovery.ts` | Radius filter is circular Euclidean/Haversine, not road network routing |
| **Phase 3C** *(Consolidated Phase 5)* | Booking Engine & Concurrency | Atomic seat allocation, MongoDB ACID transaction sessions, pending request state machine, double-booking prevention | **COMPLETED & FROZEN** | 29 passing | `rideBooking.service.ts`, `rideBooking.routes.ts`, `booking.model.ts` | Requires MongoDB replica set (local standalone requires replica configuration) |
| **Phase 3D** *(Consolidated Phase 7)* | Ride Execution, Boarding OTP & Sustainability | HMAC-SHA256 6-digit boarding OTP, driver verification, ride completion transaction, carbon emission reduction formula, green points ledger, rating system | **COMPLETED & FROZEN** | 30 passing | `rideExecution.service.ts`, `ratingReview.model.ts`, `greenPoints.model.ts`, `carbonSaving.model.ts` | Frontend dashboard screens do not yet read the live green points/carbon ledger |
| **Phase 4** | Geospatial Matching | Consolidated into **Phase 3B** (`rideMatching.ts`) | **CONSOLIDATED** | Covered in 3B | `backend/src/services/rideMatching.ts` | N/A |
| **Phase 5** | Booking Concurrency | Consolidated into **Phase 3C** (`rideBooking.service.ts`) | **CONSOLIDATED** | Covered in 3C | `backend/src/services/rideBooking.service.ts` | N/A |
| **Phase 6A** | Active-Ride Emergency SOS | Passenger & driver SOS triggers, audit trail, server validation, secondary channel isolation (notification & email), admin incident console | **COMPLETED & FROZEN** | 46 passing | `sos.service.ts`, `sos.routes.ts`, `sos.model.ts`, `admin._app.sos.tsx` | Audio recording upload endpoint not yet connected |
| **Phase 6B** | Live GPS Driver & Ride Tracking | Verified driver publishing, passenger tracking authorization, 3s server throttle, 45s stale detection, clock skew bounds, velocity jump check (180 km/h), terminal privacy | **COMPLETED & FROZEN** | 47 passing | `rideTracking.service.ts`, `tracking.ts`, `student._app.track.$id.tsx` | HTTP polling based (no WebSocket GPS push); schematic map representation |
| **Phase 6C** | In-Ride Real-Time Chat | Ride-scoped passenger & driver live chat, Socket.io bidirectional connection, ephemeral message auto-cleanup | **PENDING** | 0 | `chat.model.ts` (Model only) | Socket.io server not yet initialized; messages UI currently mock |
| **Phase 7** | Boarding Verification & Rewards | Consolidated into **Phase 3D** (`rideExecution.service.ts`) | **CONSOLIDATED** | Covered in 3D | `backend/src/services/rideExecution.service.ts` | N/A |
| **Phase 8** | Campus Leaderboard & Gamification | Real-time leaderboard rankings, streak counters, badge & achievement unlock engine, milestone notifications | **PENDING** | 0 | `achievement.model.ts` (Model only), `student._app.leaderboard.tsx` (Mock) | No backend leaderboard API; frontend uses synthetic sine math |
| **Phase 9** | Admin Analytics & Campus Heatmaps | Aggregated ride heatmaps, origin-destination matrices, university ESG carbon reporting, fleet management | **PENDING** | 0 | `admin._app.analytics.tsx`, `admin._app.heatmap.tsx` (Mock UI) | No backend aggregation pipelines; frontend displays static math curves |

---

## 3. End-to-End User Journey Audit

### A. Account Journey
| Step | Journey Stage | Status | Implementation Details |
| :--- | :--- | :--- | :--- |
| A1 | Registration | **REAL** | `POST /api/auth/register/student` & `/driver` with Zod validation. Checks email domain against university domain rules. |
| A2 | Email OTP Verification | **REAL** | `POST /api/auth/verify-otp`. 6-digit numeric OTP with 10-minute expiry and brute-force lockout (max 5 failed attempts). |
| A3 | Account Active Gating | **REAL** | Upon OTP verification, matched against `StudentMaster` and account transitioned to `ACTIVE`. All protected routes enforce `requireActiveAccount`. |
| A4 | Login | **REAL** | `POST /api/auth/login`. Returns signed JWT Access Token (15m) and Refresh Token (7d in HTTP-only cookie). |
| A5 | Passenger Dashboard | **PARTIAL** | Reads user name from `localStorage`. Stat tiles (Green points, Carbon saved, Trust score) and upcoming rides are static mock values. |

### B. Driver Verification Journey
| Step | Journey Stage | Status | Implementation Details |
| :--- | :--- | :--- | :--- |
| B1 | Upgrade Intent | **REAL** | Active passenger dashboard presents "Become a Driver" banner routing to `/driver/student-id`. |
| B2 | Student ID Verification | **REAL** | `POST /api/driver/verification/student-id` + `/confirm`. Checks enrollment against StudentMaster directory. |
| B3 | Driving License (DL) | **REAL** | `POST /api/driver/verification/license` + `/confirm`. Collects license number and front/back photos. |
| B4 | Registration Certificate (RC) | **REAL** | `POST /api/driver/verification/rc` + `/confirm`. Collects vehicle details, plate, fuel type, and seat capacity. |
| B5 | Verification Submission | **REAL** | `POST /api/driver/verification/submit`. Creates `DriverProfile` and `Vehicle` in `pending` or `manual_review` state. |
| B6 | Admin Approval | **REAL** | `GET /api/driver/verification/admin/pending` & `POST /api/driver/verification/admin/review`. Admin verifies documents and approves. |
| B7 | Driver Dashboard | **PARTIAL** | Operational routes (`/driver/today`, `/driver/manage`, `/driver/offer`) are real, but top-level `/driver/dashboard` displays mock earnings & trips. |

### C. Ride Hosting Journey
| Step | Journey Stage | Status | Implementation Details |
| :--- | :--- | :--- | :--- |
| C1 | Driver Access Guard | **REAL** | `requireVerifiedDriver` middleware blocks unverified drivers or unapproved vehicles from publishing rides. |
| C2 | Create Ride Offer | **REAL** | `POST /api/rides` via `driver._app.offer.tsx`. Validates route, coordinates, vehicle, seats, and schedule. |
| C3 | Manage Ride Offer | **REAL** | `GET /api/rides/my` via `driver._app.manage.tsx`. Driver can edit seats or pricing before departure. |
| C4 | Cancel Ride | **REAL** | `PATCH /api/rides/:id/cancel` via `driver._app.manage.tsx`. Restores booking status and notifies passengers. |
| C5 | Start Ride | **REAL** | `PATCH /api/rides/:rideId/start` via `driver._app.manage.tsx`. Gated by 30-min pre-departure window; sets status to `ongoing`. |
| C6 | Complete Ride | **REAL** | `PATCH /api/rides/:rideId/complete` via `driver._app.manage.tsx`. Calculates CO2 savings, awards Green Points, clears tracking. |

### D. Passenger Ride Journey
| Step | Journey Stage | Status | Implementation Details |
| :--- | :--- | :--- | :--- |
| D1 | Search Rides | **REAL** | `GET /api/rides` via `student._app.find.tsx`. Geospatial search with radius and datetime filters. |
| D2 | AI Match Scoring | **REAL** | Backend calculates match score (0-100%) in `rideMatching.ts` factoring detour distance, schedule proximity, and tags. |
| D3 | Request Ride | **REAL** | `POST /api/rides/:rideId/requests` via `BookingWorkspace.tsx`. Creates request with status `pending`. |
| D4 | Driver Decision | **REAL** | Driver accepts via `PATCH /api/ride-requests/:id/accept` (atomic transaction increments booked seats, creates `Booking`). |
| D5 | Booking Confirmed | **REAL** | Booking document created with status `confirmed`. Passenger notified. |
| D6 | Boarding OTP | **REAL** | `POST /api/bookings/:id/boarding-credential` generates 15-minute HMAC-SHA256 OTP. |
| D7 | Boarding Verification | **REAL** | Driver inputs passenger OTP in `driver._app.manage.tsx`. `POST /api/bookings/:id/verify-boarding` verifies and marks boarded. |
| D8 | Live Tracking | **REAL** | `student._app.track.$id.tsx` polls `GET /api/rides/:id/location` every 4s to track driver position. |
| D9 | Rate & Review | **REAL** | Post-ride modal calls `POST /api/bookings/:bookingId/rating` to submit 1-5 stars, tags, and comments. |
| D10 | Sustainability Ledger | **REAL (API) / MOCK (UI)** | Backend saves `GreenPoints` and `CarbonSaving` records; frontend dashboard pages (`student.green`, `student.carbon`) use static data. |

### E. Safety & Emergency SOS Journey
| Step | Journey Stage | Status | Implementation Details |
| :--- | :--- | :--- | :--- |
| E1 | Trigger SOS | **REAL** | `POST /api/rides/:rideId/sos` via `student._app.sos.tsx` or `driver._app.today.tsx`. Gated to active ride participants. |
| E2 | Incident Logging | **REAL** | Atomic `SOS` document created with location, battery level, accuracy, and emergency type. |
| E3 | Secondary Notifications | **REAL** | Dispatches email alert to campus security and creates internal notifications; failures in secondary channels do not abort SOS. |
| E4 | Admin Monitoring | **REAL** | `GET /api/sos/active` in `admin._app.sos.tsx` displays active alerts with real-time countdowns and live maps. |
| E5 | Acknowledge & Resolve | **REAL** | Admin calls `PATCH /api/sos/:id/acknowledge` and `PATCH /api/sos/:id/resolve` with incident resolution audit notes. |

---

## 4. Frontend Route Classification

| Route Path | Route File | Classification | Data Source |
| :--- | :--- | :--- | :--- |
| `/` | `index.tsx` | REAL | Public landing page |
| `/login` | `login.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/login` |
| `/register` | `register.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/register/student` |
| `/student/login` | `student.login.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/login` |
| `/student/register` | `student.register.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/register/student` |
| `/student/otp` | `student.otp.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/verify-otp` |
| `/student/id-upload` | `student.id-upload.tsx` | REAL + BACKEND CONNECTED | `POST /api/verification/upload-id` |
| `/student/dashboard` | `student._app.dashboard.tsx` | **PARTIALLY CONNECTED** | Reads user name from storage; metrics/charts are **MOCK** |
| `/student/find` | `student._app.find.tsx` | REAL + BACKEND CONNECTED | `GET /api/rides` |
| `/student/ride/$id` | `student._app.ride.$id.tsx` | REAL + BACKEND CONNECTED | `GET /api/rides/:id` |
| `/student/bookings` | `student._app.bookings.tsx` | REAL + BACKEND CONNECTED | `GET /api/bookings/my`, `POST /api/rides/:id/requests` |
| `/student/track/$id` | `student._app.track.$id.tsx` | REAL + BACKEND CONNECTED | `GET /api/rides/:id/location` (Live GPS); static ride fallback |
| `/student/sos` | `student._app.sos.tsx` | REAL + BACKEND CONNECTED | `POST /api/rides/:rideId/sos` |
| `/student/leaderboard` | `student._app.leaderboard.tsx` | **MOCK** | Hardcoded `LEADERS` array and synthetic `Math.sin()` scores |
| `/student/community` | `student._app.community.tsx` | **MOCK** | Hardcoded static community cards & sample chats |
| `/student/events` | `student._app.events.tsx` | **MOCK** | Hardcoded campus event cards (`EVENTS` array) |
| `/student/messages` | `student._app.messages.tsx` | **MOCK** | Hardcoded chat threads & static messages (`THREADS`, `INITIAL`) |
| `/student/notifications`| `student._app.notifications.tsx` | **MOCK** | Hardcoded `SEED` notification items |
| `/student/green` | `student._app.green.tsx` | **MOCK** | Hardcoded weekly/monthly charts and static badges |
| `/student/carbon` | `student._app.carbon.tsx` | **MOCK** | Hardcoded CO2 accounting tiles and monthly graphs |
| `/student/profile` | `student._app.profile.tsx` | **MOCK** | Hardcoded user profile (`Ananya Iyer`), badges, and certs |
| `/driver/login` | `driver.login.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/login` |
| `/driver/register` | `driver.register.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/register/driver` |
| `/driver/otp` | `driver.otp.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/verify-otp` |
| `/driver/student-id` | `driver.student-id.tsx` | REAL + BACKEND CONNECTED | `POST /api/driver/verification/student-id` |
| `/driver/license` | `driver.license.tsx` | REAL + BACKEND CONNECTED | `POST /api/driver/verification/license` |
| `/driver/vehicle` | `driver.vehicle.tsx` | REAL + BACKEND CONNECTED | `POST /api/driver/verification/rc` |
| `/driver/review` | `driver.review.tsx` | REAL + BACKEND CONNECTED | `POST /api/driver/verification/submit` |
| `/driver/pending` | `driver.pending.tsx` | REAL + BACKEND CONNECTED | `GET /api/driver/verification/status` |
| `/driver/dashboard` | `driver._app.dashboard.tsx` | **MOCK** | Hardcoded earnings, trips, and route timeline |
| `/driver/offer` | `driver._app.offer.tsx` | REAL + BACKEND CONNECTED | `POST /api/rides` |
| `/driver/manage` | `driver._app.manage.tsx` | REAL + BACKEND CONNECTED | `GET /api/rides/my`, start, complete, cancel, OTP verify |
| `/driver/today` | `driver._app.today.tsx` | REAL + BACKEND CONNECTED | `PATCH /api/rides/:id/location` (GPS); SOS trigger |
| `/driver/requests` | `driver._app.requests.tsx` | REAL + BACKEND CONNECTED | `GET /api/ride-requests/incoming`, accept/reject |
| `/driver/messages` | `driver._app.messages.tsx` | **MOCK** | Hardcoded passenger chat preview |
| `/admin/login` | `admin.login.tsx` | REAL + BACKEND CONNECTED | `POST /api/auth/login` |
| `/admin/students` | `admin._app.students.tsx` | REAL + BACKEND CONNECTED | `GET /api/verification/pending`, approve/reject |
| `/admin/drivers` | `admin._app.drivers.tsx` | REAL + BACKEND CONNECTED | `GET /api/driver/verification/admin/pending` |
| `/admin/sos` | `admin._app.sos.tsx` | REAL + BACKEND CONNECTED | `GET /api/sos/active`, acknowledge, resolve |
| `/admin/analytics` | `admin._app.analytics.tsx` | **MOCK** | Synthetic sine/cosine curves, hardcoded route lists |
| `/admin/heatmap` | `admin._app.heatmap.tsx` | **MOCK** | Synthetic mathematical matrix (`generateGrid` + Math.sin) |

---

## 5. Mock Data Inventory & Severity Analysis

| Screen / Component | File Path | Mock Elements | Backend API Ready? | Severity | Remediation Required |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Driver Today Active Ride Fetch** | `driver._app.today.tsx` | In line 67, expects array from `/rides/my`, but API returns `{ rides: [...] }`, making `activeRide` evaluate to `null` | **YES** (`GET /api/rides/my`) | **HIGH (DEFECT)** | Update line 68 to extract `myRides?.rides || myRides` |
| **Student Dashboard** | `student._app.dashboard.tsx` | Stat tiles (1,284 pts, 42.8kg CO2, 96 trust), upcoming ride card, weekly charts | **YES** (`/api/auth/me`, `/green-points/my`, `/bookings/my`) | **HIGH** | Wire dashboard to fetch user profile & booking summary |
| **Driver Dashboard** | `driver._app.dashboard.tsx` | ₹2,340 earnings, 4 trips, Tesla Model 3 card, chart widgets | **YES** (`/rides/my`, `/auth/me`) | **HIGH** | Wire dashboard to fetch driver rides & stats |
| **Student Track Page SOS Button** | `student._app.track.$id.tsx` | SOS button triggers local `toast.error` instead of invoking `triggerRideSOS()` | **YES** (`POST /api/rides/:id/sos`) | **HIGH** | Connect button to `triggerRideSOS(id, ...)` |
| **In-Ride Messages** | `student._app.messages.tsx` & `driver._app.messages.tsx` | Hardcoded threads (`THREADS`), mock messages (`INITIAL`), simulated typing indicator | **NO** (Requires Phase 6C Socket.io) | **HIGH** | Implement Phase 6C backend chat service & socket gateway |
| **Leaderboard** | `student._app.leaderboard.tsx` | Hardcoded `LEADERS` array, scores computed with `Math.sin()` | **NO** (Requires Phase 8 API) | **MEDIUM** | Implement Phase 8 leaderboard aggregation endpoint |
| **Green Dashboard & Carbon Accounting** | `student._app.green.tsx` & `student._app.carbon.tsx` | Hardcoded `WEEKLY`, `MONTHLY`, `SPLIT` data and static achievement badges | **YES** (`GET /green-points/my`, `/carbon-savings/my`) | **MEDIUM** | Wire charts to consume existing Phase 3D ledger APIs |
| **Notifications Center** | `student._app.notifications.tsx` & `driver._app.notifications.tsx` | Hardcoded `SEED` notification list | **PARTIAL** (Model exists, no general list API) | **MEDIUM** | Expose `GET /api/notifications` and wire frontend |
| **Admin Analytics & Heatmap** | `admin._app.analytics.tsx` & `admin._app.heatmap.tsx` | Hardcoded mathematical grid generation and static route lists | **NO** (Requires Phase 9 API) | **LOW** | Implement Phase 9 campus ESG and density aggregations |
| **Community & Events** | `student._app.community.tsx` & `student._app.events.tsx` | Static announcements, hackathon cards (`EVENTS`) | **NO** (Models exist, no controllers) | **LOW** | Implement CRUD controllers and wire screens |

---

## 6. Complete Backend Module Inventory

| Module Name | Implementation Status | Route File | Controller / Service | Primary Model |
| :--- | :--- | :--- | :--- | :--- |
| **Auth** | FULLY IMPLEMENTED | `routes/auth.routes.ts` | `auth.controller.ts` / `auth.service.ts` | `user.model.ts` |
| **User** | FULLY IMPLEMENTED | (Embedded in auth/verification) | `auth.service.ts` | `user.model.ts` |
| **StudentMaster** | FULLY IMPLEMENTED | `routes/studentMaster.routes.ts` | `studentMaster.controller.ts` / `csvImport.service.ts` | `studentMaster.model.ts` |
| **DriverProfile** | FULLY IMPLEMENTED | `routes/driverVerification.routes.ts`| `driverVerification.controller.ts` | `driverProfile.model.ts` |
| **DriverVerification**| FULLY IMPLEMENTED | `routes/driverVerification.routes.ts`| `driverVerification.service.ts` | `driverProfile.model.ts`, `vehicle.model.ts` |
| **Vehicle** | FULLY IMPLEMENTED | `routes/driverVerification.routes.ts`, `ride.routes.ts` | `driverVerification.service.ts` | `vehicle.model.ts` |
| **Ride** | FULLY IMPLEMENTED | `routes/ride.routes.ts` | `ride.controller.ts` / `ride.service.ts` | `ride.model.ts` |
| **Matching / Discovery**| FULLY IMPLEMENTED | `routes/ride.routes.ts` | `rideMatching.ts` / `ride.service.ts` | `ride.model.ts` |
| **RideRequest** | FULLY IMPLEMENTED | `routes/rideBooking.routes.ts` | `rideBooking.service.ts` | `rideRequest.model.ts` |
| **Booking** | FULLY IMPLEMENTED | `routes/rideBooking.routes.ts` | `rideBooking.service.ts` | `booking.model.ts` |
| **RideExecution** | FULLY IMPLEMENTED | `routes/rideExecution.routes.ts` | `rideExecution.service.ts` | `ride.model.ts`, `booking.model.ts` |
| **Rating** | FULLY IMPLEMENTED | `routes/rideExecution.routes.ts` | `rideExecution.service.ts` | `ratingReview.model.ts` |
| **GreenPoints** | FULLY IMPLEMENTED | `routes/rideExecution.routes.ts` | `rideExecution.service.ts` | `greenPoints.model.ts` |
| **CarbonSaving** | FULLY IMPLEMENTED | `routes/rideExecution.routes.ts` | `rideExecution.service.ts` | `carbonSaving.model.ts` |
| **SOS** | FULLY IMPLEMENTED | `routes/sos.routes.ts` | `sos.controller.ts` / `sos.service.ts` | `sos.model.ts` |
| **Tracking** | FULLY IMPLEMENTED | `routes/rideTracking.routes.ts` | `rideTracking.controller.ts` / `rideTracking.service.ts` | `ride.model.ts` |
| **Chat** | MODEL ONLY | None | None | `chat.model.ts` |
| **Notifications** | PARTIAL | `routes/rideBooking.routes.ts` (partial) | Dispatched internally | `notification.model.ts` |
| **Achievements** | MODEL ONLY | None | None | `achievement.model.ts` |
| **Community** | MODEL ONLY | None | None | `community.model.ts` |
| **Campus Events** | MODEL ONLY | None | None | `campusEvent.model.ts` |
| **Admin** | FULLY IMPLEMENTED (Verification/SOS) | `routes/verification.routes.ts`, `driverVerification.routes.ts`, `sos.routes.ts` | Controllers exist | `user.model.ts`, `driverProfile.model.ts`, `sos.model.ts` |
| **Analytics** | FRONTEND ONLY MOCK | None | None | None |

---

## 7. Grouped API Inventory

### Authentication & Student Master (`/api/auth`, `/api/student-master`)
- `POST /api/auth/register/student` | Public | Registers passenger student with university email verification
- `POST /api/auth/register/driver` | Public | Registers driver applicant account
- `POST /api/auth/login` | Public | Authenticates credentials, verifies active status, issues JWT tokens
- `POST /api/auth/logout` | Authenticated | Clears refresh token cookie and invalidates session
- `POST /api/auth/verify-otp` | Public | Validates 6-digit OTP and activates account
- `POST /api/auth/resend-otp` | Public | Re-dispatches OTP with cooldown and rate-limit protection
- `POST /api/auth/forgot-password` | Public | Generates password reset OTP
- `POST /api/auth/reset-password` | Public | Sets new password with verified OTP
- `POST /api/auth/refresh-token` | Public | Issues refreshed access token from HTTP-only cookie
- `GET /api/auth/me` | Authenticated | Returns current authenticated user profile
- `POST /api/student-master/import` | Admin / Internal | Imports attendance records from CSV/PDF into StudentMaster
- `GET /api/student-master` | Admin / Internal | Searches enrolled campus students

### Driver Verification (`/api/driver/verification`, `/api/verification`)
- `POST /api/verification/upload-id` | Student | Uploads student ID card for OCR matching
- `GET /api/verification/pending` | Admin | Lists pending student ID verifications
- `POST /api/verification/approve/:userId` | Admin | Approves student identity
- `POST /api/verification/reject/:userId` | Admin | Rejects student identity with reason
- `POST /api/driver/verification/student-id` | Authenticated | Uploads student ID for driver upgrade
- `POST /api/driver/verification/student-id/confirm` | Authenticated | Confirms student identity details
- `POST /api/driver/verification/license` | Authenticated | Uploads driver license photos
- `POST /api/driver/verification/license/confirm` | Authenticated | Confirms driver license data
- `POST /api/driver/verification/rc` | Authenticated | Uploads vehicle RC photo
- `POST /api/driver/verification/rc/confirm` | Authenticated | Confirms vehicle specifications
- `POST /api/driver/verification/submit` | Authenticated | Submits verification packet for review
- `GET /api/driver/verification/status` | Authenticated | Retrieves driver verification status
- `GET /api/driver/verification/details` | Authenticated | Retrieves driver verification documents
- `GET /api/driver/verification/admin/pending` | Admin | Lists pending driver applications
- `POST /api/driver/verification/admin/review` | Admin | Approves or rejects driver verification

### Ride Management & Discovery (`/api/rides`)
- `POST /api/rides` | Verified Driver | Publishes new ride offer
- `GET /api/rides` | Authenticated | Searches available rides with geospatial matching
- `GET /api/rides/my` | Verified Driver | Retrieves all rides hosted by current driver
- `GET /api/rides/vehicles` | Verified Driver | Retrieves driver's approved vehicles
- `GET /api/rides/my/:id` | Verified Driver | Retrieves details of driver's own ride
- `GET /api/rides/:id` | Authenticated | Retrieves public ride details (PII-projected)
- `PATCH /api/rides/:id` | Verified Driver Owner | Updates seats, price, or time of scheduled ride
- `PATCH /api/rides/:id/cancel` | Verified Driver Owner | Cancels scheduled ride and restores seats

### Booking Engine & Requests (`/api/rides/:id/requests`, `/api/ride-requests`, `/api/bookings`)
- `POST /api/rides/:rideId/requests` | Passenger | Requests seat reservation on a ride
- `GET /api/rides/:rideId/requests` | Driver Owner | Lists incoming requests for a ride
- `GET /api/ride-requests/my` | Passenger | Lists passenger's own ride requests
- `GET /api/ride-requests/incoming` | Driver | Lists incoming requests across all driver's rides
- `PATCH /api/ride-requests/:id/accept` | Driver Owner | Accepts request in atomic transaction (reserves seat)
- `PATCH /api/ride-requests/:id/reject` | Driver Owner | Rejects pending ride request
- `PATCH /api/ride-requests/:id/cancel` | Passenger | Cancels pending ride request
- `GET /api/bookings/my` | Passenger | Lists confirmed passenger bookings

### Ride Execution, Boarding & Rewards (`/api/bookings`, `/api/rides`, `/api/green-points`, `/api/carbon-savings`)
- `POST /api/bookings/:id/boarding-credential` | Booked Passenger | Generates time-limited HMAC boarding OTP
- `POST /api/bookings/:id/verify-boarding` | Verified Driver Owner | Verifies passenger OTP and marks boarded
- `PATCH /api/rides/:rideId/start` | Verified Driver Owner | Starts scheduled ride (gated by time window)
- `PATCH /api/rides/:rideId/complete` | Verified Driver Owner | Completes ride, calculates CO2, awards Green Points
- `PATCH /api/bookings/:bookingId/cancel` | Booked Passenger | Cancels confirmed booking (>=15 min cutoff)
- `POST /api/bookings/:bookingId/rating` | Boarded Passenger | Submits 1-5 star review and aggregates driver rating
- `GET /api/green-points/my` | Authenticated | Retrieves user's sustainability points ledger
- `GET /api/carbon-savings/my` | Authenticated | Retrieves user's CO2 savings summary

### Safety & Emergency SOS (`/api/rides/:id/sos`, `/api/sos`)
- `POST /api/rides/:rideId/sos` | Booked Passenger / Driver | Triggers emergency SOS on active ride
- `GET /api/sos/active` | Admin | Lists active/unresolved SOS incidents with pagination
- `GET /api/sos/:id` | Admin / Incident Triggerer | Retrieves full incident record and audit log
- `PATCH /api/sos/:id/acknowledge` | Admin | Acknowledges incident and notes response dispatch
- `PATCH /api/sos/:id/resolve` | Admin | Resolves incident with resolution summary notes

### Live GPS Tracking (`/api/rides/:id/location`)
- `PATCH /api/rides/:rideId/location` | Verified Driver Owner | Publishes throttled GPS coordinates (3s minimum interval)
- `GET /api/rides/:rideId/location` | Booked Passenger / Driver / Admin | Polls current driver location and staleness status

---

## 8. Database Model Inventory

| Model Name | File Path | Status | Key Fields & Relationships |
| :--- | :--- | :--- | :--- |
| **User** | `models/user.model.ts` | **ACTIVELY USED** | `fullName`, `email`, `role`, `accountStatus`, `isVerified`, `greenPoints`, `carbonSavedKg` |
| **StudentMaster** | `models/studentMaster.model.ts` | **ACTIVELY USED** | University roster anchor: `studentId`, `fullName`, `collegeName`, `department`, `isActive` |
| **StudentProfile** | `models/studentProfile.model.ts` | **UNUSED / MODEL ONLY** | Originally planned for extended student details; active flow uses fields directly on `User` |
| **DriverProfile** | `models/driverProfile.model.ts` | **ACTIVELY USED** | `userId`, `verificationStatus`, `licenseNumber`, `rating`, `totalRides`, `trustScore` |
| **Vehicle** | `models/vehicle.model.ts` | **ACTIVELY USED** | `userId`, `driverProfileId`, `registrationNumber`, `seatCapacity`, `verificationStatus` |
| **Ride** | `models/ride.model.ts` | **ACTIVELY USED** | `driverId`, `vehicleId`, `source`, `destination`, `departureTime`, `availableSeats`, `rideStatus`, `currentLocation` |
| **RideRequest** | `models/rideRequest.model.ts` | **ACTIVELY USED** | `rideId`, `passengerId`, `seatsRequested`, `requestStatus`, `pickupLocation` |
| **Booking** | `models/booking.model.ts` | **ACTIVELY USED** | `rideId`, `passengerId`, `driverId`, `seatsBooked`, `bookingStatus`, `otpVerified` |
| **SOS** | `models/sos.model.ts` | **ACTIVELY USED** | `userId`, `rideId`, `actorRole`, `emergencyStatus`, `currentLocation`, `acknowledgedAt`, `resolvedAt` |
| **RatingReview** | `models/ratingReview.model.ts` | **ACTIVELY USED** | `rideId`, `bookingId`, `passengerId`, `driverProfileId`, `rating`, `comment`, `tags` |
| **GreenPoints** | `models/greenPoints.model.ts` | **ACTIVELY USED** | `userId`, `rideId`, `points`, `balance`, `reason` |
| **CarbonSaving** | `models/carbonSaving.model.ts` | **ACTIVELY USED** | `userId`, `rideId`, `co2SavedKg`, `distanceKm`, `baselineVehicleType` |
| **Notification** | `models/notification.model.ts` | **PARTIALLY USED** | Created internally by SOS & verification services; lacks dedicated user query routes |
| **Chat** | `models/chat.model.ts` | **UNUSED / MODEL ONLY** | `rideId`, `senderId`, `message`, `messageType`, `readBy`; Phase 6C target |
| **Achievement** | `models/achievement.model.ts` | **UNUSED / MODEL ONLY** | `title`, `description`, `badgeIcon`, `criteria`, `pointsReward`; Phase 8 target |
| **Community** | `models/community.model.ts` | **UNUSED / MODEL ONLY** | `name`, `route`, `membersCount`, `rules`; Phase 8 target |
| **CampusEvent** | `models/campusEvent.model.ts` | **UNUSED / MODEL ONLY** | `title`, `date`, `venue`, `organizer`; Phase 8 target |

---

## 9. Security Architecture & Tested Guarantees

1. **Strict Role-Based Access Control (RBAC)**:
   - `authenticate` middleware parses and validates the signed JWT access token.
   - `requireActiveAccount` ensures suspended or pending users are rejected with `403 Forbidden`.
   - `requireVerifiedDriver` ensures only drivers with `verificationStatus === 'verified'` can create rides, start rides, or publish live GPS.
2. **Server Identity Authority**:
   - The server strictly binds `req.user._id` from the decoded token.
   - Client injection attempts for `driverId`, `passengerId`, `userId`, `rideStatus`, or `bookingStatus` are rejected or stripped.
3. **IDOR (Insecure Direct Object Reference) Protection**:
   - Drivers cannot start, cancel, or publish location updates for rides owned by other drivers.
   - Passengers cannot generate boarding credentials or cancel bookings belonging to other passengers.
   - Non-passengers cannot track rides they do not have a confirmed booking for.
4. **Concurrency & Atomic Seat Allocation**:
   - MongoDB ACID sessions (`session.startTransaction()`) wrap ride request acceptance, booking creation, and seat decrementing.
   - Eliminates race conditions and prevents negative seats or overselling under concurrent requests.
5. **HMAC-SHA256 Boarding OTP**:
   - Boarding OTPs are generated on-demand using a keyed HMAC over `bookingId`, `rideId`, and 15-minute time windows.
   - Raw OTP codes are never stored in plaintext in the database.
6. **Live GPS Privacy & Projection Safety**:
   - Public discovery routes (`GET /api/rides` and `GET /api/rides/:id`) explicitly project away driver phone numbers, student IDs, `currentLocation`, and tracking timestamps (`.select('-currentLocation -locationCapturedAt -locationUpdatedAt')`).
   - Terminal state privacy: When a ride reaches `completed` or `cancelled`, live location coordinates are cleared to `null` and `trackingActive` is set to `false`.
7. **Velocity & Jump Protection**:
   - Speed ceiling enforced at **180 km/h** (`TRACKING_CONFIG.MAX_REASONABLE_TRACKING_SPEED_KMH`).
   - Samples exceeding 180 km/h with high accuracy ($\le 200\text{m}$) are rejected as impossible jumps.
   - Samples with degraded accuracy ($> 5000\text{m}$) are rejected outright.

---

## 10. Test Suite Inventory

All tests run via an ephemeral local MongoDB replica set initialized dynamically through `with-test-replica.mjs`.

| Suite Command | Test Script | Scope & Assertions | Isolation | Replica Set Required? | Latest Observed Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `npm run test:onboarding` | `test-smart-onboarding-suite.ts` | 21 checks: registration, OTP verification, lockout, active gating | Test DB | No | **21 PASSED, 0 FAILED** |
| `npm run test:phase2` | `test-phase2-database.ts` | 13 checks: schema validations, references, indexes | Test DB | No | **13 PASSED, 0 FAILED** |
| `npm run test:phase3a` | `test-phase3a-rides.ts` + `security.ts` | 52 checks: ride CRUD, driver validation, vehicle checks, IDOR | Test DB | No | **52 PASSED, 0 FAILED** |
| `npm run test:phase3b` | `test-phase3b-discovery.ts` | 30 checks: 2dsphere queries, radius limits, filters, scoring | Test DB | No | **30 PASSED, 0 FAILED** |
| `npm run test:phase3c` | `test-phase3c-bookings.ts` | 29 checks: atomic booking concurrency, seat allocation, duplicate blocks | Ephemeral DB | **YES** (Transactions) | **29 PASSED, 0 FAILED** |
| `npm run test:phase3d` | `test-phase3d-execution.ts` | 30 checks: OTP boarding, ride completion, rewards, ratings | Ephemeral DB | **YES** (Transactions) | **30 PASSED, 0 FAILED** |
| `npm run test:phase3d:rollback` | `test-phase3d-notification-rollback.ts` | Verification of MongoDB transaction rollback when secondary channels fail | Ephemeral DB | **YES** (Transactions) | **ALL CHECKS PASSED** |
| `npm run test:phase6a` | `test-phase6a-sos.ts` | 46 checks: SOS triggers, role gating, window restrictions, secondary channel isolation, admin workflows | Ephemeral DB | **YES** (Transactions) | **46 PASSED, 0 FAILED** |
| `npm run test:phase6b` | `test-phase6b-tracking.ts` | 47 checks: verified owner updates, passenger tracking read, 3s throttle, 45s stale flag, clock skew, out-of-order rejection, terminal privacy | Ephemeral DB | **YES** (Transactions) | **47 PASSED, 0 FAILED** |

---

## 11. Phase 6B Reality Check

- **Verified Owner Publishing**: `IMPLEMENTED` (`PATCH /api/rides/:rideId/location`, owner driver only).
- **Passenger Authorization**: `IMPLEMENTED` (`GET /api/rides/:rideId/location`, confirmed/ongoing passenger booking only).
- **Server Throttle**: `IMPLEMENTED` (`LIVE_LOCATION_MIN_UPDATE_INTERVAL_MS = 3000ms`, returns `429 Too Many Requests`).
- **Stale Detection**: `IMPLEMENTED` (`LIVE_LOCATION_STALE_AFTER_MS = 45000ms`, returns `isStale: true`).
- **Out-of-Order Protection**: `IMPLEMENTED` (Newer timestamps cannot be overwritten by older delayed GPS packets).
- **Terminal Privacy**: `IMPLEMENTED` (Coordinates wiped to `null` on `completed` or `cancelled`).
- **GPS Quality Handling**: `IMPLEMENTED` (Accuracy $\le 5000\text{m}$ required; velocity jump check active when accuracy $\le 200\text{m}$).
- **Browser Watch Cleanup**: `IMPLEMENTED` (`navigator.geolocation.clearWatch` on component unmount in `driver._app.today.tsx`).
- **Passenger Polling Cleanup**: `IMPLEMENTED` (`clearInterval` on component unmount or ride termination in `student._app.track.$id.tsx`).
- **TRUE GEOGRAPHIC MAP**: **NOT IMPLEMENTED** (`SmartRouteMap.tsx` and `LiveMap.tsx` are schematic SVG curves; geographic map tiles with coordinates projected to real roads are deferred).
- **BACKGROUND MOBILE GPS**: **NOT IMPLEMENTED** (Runs only in active browser foreground tabs; native background location services are not implemented).
- **WEBSOCKET GPS PUSH**: **NOT IMPLEMENTED** (HTTP polling every 4000ms is used; WebSocket streaming for GPS is not implemented).

---

## 12. Deployment Readiness Audit

| Area | Status | Audit Findings & Recommendations |
| :--- | :--- | :--- |
| **Backend Environment Validation** | **NEEDS CONFIGURATION** | `config/env.ts` validates core variables (`PORT`, `MONGO_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`). Missing from Zod schema: `BOARDING_OTP_SECRET`, `CLOUDINARY_*`. Must add to Zod to prevent runtime surprises. |
| **BOARDING_OTP_SECRET** | **NEEDS CONFIGURATION** | Uses fallback `'test-boarding-otp-secret-key-32chars-min'` if absent. In production, must be explicitly set and enforced without fallback. |
| **MongoDB Atlas Compatibility** | **READY** | Backend relies on MongoDB ACID transactions. Atlas clusters provide replica sets out of the box. Compatible with `mongodb+srv://`. |
| **SMTP / Email Configuration** | **READY** | `EmailService` has simulated console logging fallback when SMTP credentials are not configured, preventing crash loops. |
| **CORS Configuration** | **READY** | Dynamic origin check matches `CLIENT_URL` and `http://localhost:*`. |
| **Frontend API Base URL** | **READY** | Centralized via `API_BASE_URL` in `GreenRidemainV1/src/lib/ride-api.ts`. Evaluates `import.meta.env.VITE_API_URL` with production fallback to `/api` and development fallback to `http://localhost:5000/api`. Zero hardcoded `localhost:5000` URLs in production frontend code. |
| **File Uploads / Cloudinary** | **NEEDS CONFIGURATION** | `CloudinaryService` falls back to local disk (`http://localhost:5000/uploads/...`) if Cloudinary credentials are missing. Production requires valid Cloudinary credentials. |
| **Production Rate Limiting** | **READY** | `express-rate-limit` active on auth endpoints (20 req / 15 min in production; bypassed in development). In-memory rate limiting active on tracking updates. |

---

## 13. Prioritized Backlog

### P0 — Foundation Fixes Before Phase 6C [RESOLVED & VERIFIED]
1. ✅ **Fix Driver Today Active Ride Parsing Defect**: Resolved in `GreenRidemainV1/src/lib/ride-api.ts` (`getDriverRides`) and `driver._app.today.tsx`. Safely handles both object envelope `{ rides: [...], total }` and raw array responses. Correctly detects active/ongoing hosted ride, binds live GPS sharing and driver SOS to the real active ride with no mock fallback. Verified with targeted test suite (`test-p0-fixes.ts`, 5/5 pass).
2. ✅ **Centralize Frontend API Base URL**: Resolved across all frontend routes (`admin._app.students.tsx`, `admin._app.drivers.tsx`, `student.register.tsx`, `student.otp.tsx`, `student.login.tsx`, `student.id-upload.tsx`, `login.tsx`, `register.tsx`, `driver.vehicle.tsx`, `driver.student-id.tsx`, `driver.review.tsx`, `driver.register.tsx`, `driver.pending.tsx`, `driver.otp.tsx`, `driver.login.tsx`, `driver.license.tsx`, `admin.login.tsx`, `boarding.ts`). Zero hardcoded `localhost:5000` references remain in production frontend code.
3. ✅ **Wire Track Page SOS Button**: Connected in `student._app.track.$id.tsx` via `triggerEmergencySOS` in `@/lib/api/sos`. Verifies authentication token, captures optional GPS snapshot non-blockingly, prevents duplicate submissions, handles in-flight disabled button state, displays active emergency dispatch banner with incident reference code, and integrates with Phase 6A backend.

### P1 — Core Product Functionality
1. **Phase 6C — In-Ride Live Chat (Socket.io)**: Implement WebSocket gateway, room management per ride (`ride:<rideId>`), passenger/driver authorization, and ephemeral message cleanup upon ride completion.
2. **Connect Passenger & Driver Dashboards**: Replace static numbers on `student._app.dashboard.tsx` and `driver._app.dashboard.tsx` with live data from `/api/auth/me`, `/api/rides/my`, `/api/bookings/my`, and `/api/green-points/my`.
3. **Interactive Multi-Device Browser QA**: Perform manual two-device validation (driver publishing GPS on mobile/browser + passenger tracking on separate device).

### P2 — Important Product Completion
1. **Phase 8 — Campus Leaderboard & Achievements**: Backend leaderboard aggregation endpoint (`GET /api/leaderboard`), milestone engine, and wiring `student._app.leaderboard.tsx`.
2. **Notification Center**: Backend `GET /api/notifications` route and connecting notification bells in navigation headers.
3. **True Geographic Map**: Integrate Leaflet or Mapbox GL with OpenStreetMap road routing into `SmartRouteMap.tsx`.

### P3 — Polish & Long-Term Enhancements
1. **Phase 9 — Admin Ride Analytics & Heatmaps**: MongoDB aggregation pipelines for campus mobility demand, peak commute hours, and official ESG sustainability export.
2. **Campus Events & Route Communities**: Backend controllers for `CampusEvent` and `Community`.
3. **Production Deployment Hardening**: Full production environment configuration on Cloud / Atlas.
