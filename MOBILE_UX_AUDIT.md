> **Historical document — not current.** It describes an earlier state of the project and contains claims that are no longer accurate. For the current state see docs/release/HANDOVER.md.

# GREENRIDE-AI — MOBILE UX AUDIT & BASELINE (PHASE 0)
**Date:** October 4, 2026  
**Auditor:** Senior Mobile Product Designer & Ride-Sharing UX Architect  
**Codebase:** `gandhivr/GreenRide-AI` (`GreenRidemainV1` frontend + `backend`)

---

## 1. Executive Summary & Baseline Metrics

The GreenRide-AI frontend is a TanStack Start (Vite + React 19 + TanStack Router) application backed by an Express/MongoDB/Socket.io backend with real MongoDB replica transactions, Geoapify road routing, and live tracking.

While the backend and algorithms (corridor matching, dynamic fare calculation, SOS security, OTP boarding) are robust, the frontend was originally designed around desktop dashboard layouts:
- Navigation relied entirely on a desktop sidebar (or a hidden hamburger drawer with 10+ vertical links), requiring 2-3 extra clicks to access core features.
- Passenger "Find Ride" and "Active Ride Tracking" were rendered inside desktop card containers with fixed heights (e.g. `h-[420px]`), surrounded by padding, forcing extensive vertical scrolling to access driver info, chat, and emergency SOS buttons.
- The passenger live tracking map lacked automatic smooth camera follow, driver marker interpolation, and a mobile-native bottom sheet.
- Finding and requesting a ride required **8 distinct taps** across multiple scrolling sections.

---

## 2. Router & Component Architecture: Live vs. Legacy/Demo

### Live Routes (Mounted & Active)
- **Root Shell:** `GreenRidemainV1/src/routes/__root.tsx` (Provides HTML head, fonts, query client, and error boundary)
- **Role Shells:** 
  - `student._app.tsx` → `RoleLayout.tsx` (role="student")
  - `driver._app.tsx` → `RoleLayout.tsx` (role="driver")
  - `admin._app.tsx` → `RoleLayout.tsx` (role="admin")
- **Authentication & Onboarding:**
  - `/login`, `/register`, `/forgot-password`
  - `/student/login`, `/student/register`, `/student/otp`, `/student/id-upload`, `/student/pending`
  - `/driver/login`, `/driver/register`, `/driver/otp`, `/driver/student-id`, `/driver/license`, `/driver/vehicle`, `/driver/review`, `/driver/pending`
  - `/admin/login`
- **Core Passenger Workflow:**
  - `/student/dashboard` (`student._app.dashboard.tsx`): Overview of bookings, quick commute shortcuts, rewards summary.
  - `/student/find` (`student._app.find.tsx`): Ride search with pickup/destination autocomplete, date/time picker, results listing, ride detail drawer.
  - `/student/bookings` (`student._app.bookings.tsx`): Active and upcoming bookings with status badges and actions.
  - `/student/track/$id` (`student._app.track.$id.tsx`): Live tracking map with Geoapify road route, driver marker, ETA, SOS, and Chat.
  - `/student/sos` (`student._app.sos.tsx`): Campus emergency dispatch trigger with real incident generation.
  - `/student/green` (`student._app.green.tsx`): Green points balance, carbon offset metrics, tree planting counter.
  - `/student/leaderboard` (`student._app.leaderboard.tsx`): Weekly, monthly, and all-time campus rankings.
  - `/student/profile` (`student._app.profile.tsx`): Verified badge, university ID, emergency contacts.
- **Core Driver Workflow:**
  - `/driver/dashboard` (`driver._app.dashboard.tsx`): Daily overview, verification status, active ride shortcut.
  - `/driver/offer` (`driver._app.offer.tsx`): Ride creation with route waypoints, seats, fare, corridor match score preview.
  - `/driver/today` (`driver._app.today.tsx`): Today's active ride workspace: passenger list, boarding OTP verification, location sharing toggle, chat, SOS, ride completion.
  - `/driver/requests` (`driver._app.requests.tsx`): Incoming booking requests with Accept / Reject.
  - `/driver/manage` (`driver._app.manage.tsx`): Active ride management workspace.
  - `/driver/profile` (`driver._app.profile.tsx`): Driver vehicle info, license status, ratings.
- **Admin Workflow:**
  - `/admin/dashboard`: Metrics summary.
  - `/admin/sos`: Real-time emergency incidents panel with resolve actions.
  - `/admin/drivers`: Driver verification queue (ID, DL, RC review).
  - `/admin/students`: Student verification queue.
  - `/admin/analytics`: University commute heatmaps and sustainability trends.

### Legacy / Parallel Demo Routes (Identified)
- `app.find.tsx`, `app.offer.tsx`, `app.index.tsx`, `app.bookings.tsx`, etc.: Generic pre-role layout routes. The actual authenticated application operates strictly under `/student/*`, `/driver/*`, and `/admin/*`. We preserve them without breaking changes, while directing all mobile improvements directly to the live role routes.

---

## 3. Journey Tap Counts & Page Transitions (Baseline Before vs Target After)

| Journey Step | Before (Audited) | Target After (Transformation) | Key Reductions & Consolidation |
|---|---|---|---|
| **Passenger Find + Request** | **8 taps**, 2 page transitions | **3–4 taps**, 0 page transitions | "Where to?" primary field, auto-GPS pickup, bottom-sheet results with sticky Request CTA. |
| **Driver Accept Request** | **3 taps**, 2 page transitions | **1 tap**, in-place update | Instant Accept/Reject directly from Today workspace cards without navigating away. |
| **Passenger Boarding** | **3 taps**, hunting through bookings | **1 tap**, persistent active ride card | Persistent "Your Ride" context showing large OTP directly on dashboard/home. |
| **Driver Boarding Verification & Start** | **5 taps** (open manage → tab → enter OTP → verify → start) | **2 taps** (enter OTP → Start Ride) | Consolidated Driver Active Ride Workspace. |
| **Passenger Reaching Live Map** | **4 taps** (nav drawer → bookings → select ride → track) | **1 tap** (Sticky Active Ride banner/sheet) | Map-first persistent screen immediately on active ride. |
| **Driver Ride Completion** | **4 taps** with delayed status | **2 taps** (Complete Ride → Confirm modal) | Protected 2-tap confirmation with immediate reward summary. |

---

## 4. Ride State Machine & Role Permissions

The backend defines strict state transitions:
1. `draft` / `published`: Driver offers ride with scheduled departure, corridor, seats.
2. `requested`: Passenger requests seats. Booking status is `pending`. Seats are reserved in pending pool.
3. `accepted` / `confirmed`: Driver accepts request. Booking status is `confirmed`. Capacity deducted. Boarding OTP generated (6-digit alphanumeric).
4. `boarding`: Driver arrives at pickup. Passenger presents Boarding OTP. Driver verifies OTP via `/rides/:id/verify-boarding`.
5. `in_progress` (started): Driver starts ride via `/rides/:id/start`. Driver location sharing starts broadcasting GPS via `/rides/:id/location` or Socket.io.
6. `completed`: Driver marks ride completed via `/rides/:id/complete`. Green points and carbon savings calculated and credited to all participants.
7. `cancelled`: Either party cancels. If passenger cancels, seats restored to available pool. If driver cancels, all passengers notified.

**Role Separation:**
- `Student`: Cannot offer rides or approve driver documents.
- `Driver`: Must have approved Student ID, Driver License, and Vehicle RC.
- `Admin`: Access to SOS dispatch, document approvals, analytics.

---

## 5. Map Implementation Inventory & Root-Cause of Incomplete Live Map

### Existing Components:
- `GeoMap.tsx`: Leaflet container rendering markers, polylines, and popups.
- `SmartRouteMap.tsx`: Interactive route preview with draggable markers and Leaflet polyline.
- `LivePassengerTracking.tsx` & `student._app.track.$id.tsx`:
  - Polling `/api/rides/:id/tracking` every 4000ms.
  - Quota-protected Geoapify routing via `getRoadRoute(curLat, curLng, dLat, dLng)` every 30s or >200m movement.
  - Socket.io chat room (`ride:<rideId>`).

### Why the Passenger Live Map was Incomplete / Sub-optimal on Mobile:
1. **Layout Misalignment:** The map was trapped in a desktop card (`h-[420px]`) inside a standard scrollable document, rather than being the full-screen viewport foundation (`100dvh`).
2. **Missing Follow/Recenter Mode:** When the driver moved, the Leaflet viewport didn't maintain smooth bounding or follow mode. Users panning manually lost track of the vehicle without a "Recenter" control.
3. **No Smooth Interpolation:** Coordinates updated abruptly every 4s rather than gliding with `requestAnimationFrame`.
4. **Scattered Active Ride Context:** Passenger had to switch between track page, chat page, and bookings page. There was no single persistent bottom-sheet overlay housing ETA, driver card, OTP, Chat, and SOS together.
5. **No Passenger Distinct GPS:** Passenger's own location was not rendered distinct from the driver marker on the live tracking screen.

---

## 6. Baseline Breakpoint Screenshots (Captured)

| Breakpoint | Screenshot File | Mobile Defect Observed |
|---|---|---|
| **375×812 (Phone)** | `before_landing_375x812_179111848658.png` | Header actions crowded, hero CTA requires scroll |
| **375×812 (Phone)** | `before_student_dashboard_375x812_1791117923804.png` | No bottom navigation bar; sidebar hidden behind menu button |
| **375×812 (Phone)** | `before_student_find_375x812_1791117942944.png` | Form dominates viewport; search results below fold; map preview non-existent |
| **390×844 (iPhone 12/13/14)** | `before_find_390x844_1791117973790.png` | Huge vertical whitespace; non-sticky search CTA |
| **768×1024 (Tablet)** | `before_find_768x1024_1791117981207.png` | Layout stretched; form fields unnecessarily wide |
| **1440×900 (Desktop)** | `before_find_1440x900_1791117986755.png` | Desktop layout baseline intact |
| **375×812 (Driver Phone)** | `before_driver_dashboard_375x812_1791118075450.png` | Action cards stacked vertically; active ride not prominent |

---

## 7. Feature-Preservation Checklist

Every feature in the application is preserved and mapped to its enhanced responsive location:

| Feature Area | Existing Capability | New Mobile Location & Treatment | Status |
|---|---|---|---|
| **Auth & Verification** | OTP authentication, StudentMaster check | `/student/login`, `/student/otp` with touch-friendly numpad | Preserved |
| **Driver Upgrade** | ID, DL, RC upload & verification | `/driver/license`, `/driver/vehicle`, `/driver/review` | Preserved |
| **Admin Approvals** | Student/Driver document approval | `/admin/drivers`, `/admin/students` with mobile swipe/card view | Preserved |
| **Find Ride** | Geoapify autocomplete, campus presets, GPS pickup | Consolidated Map-First Find screen with bottom sheet | Enhanced |
| **Corridor Match** | Real corridor score, detour calculation | Prominently displayed on ride cards & detail sheet | Preserved |
| **Ride Booking** | Request with seat count, driver accept/reject | Bottom sheet request CTA; Today workspace accept/reject | Enhanced |
| **Boarding Verification** | 6-digit OTP, driver verify API | Persistent Boarding Card with countdown & large digits | Enhanced |
| **Live Map Tracking** | Leaflet + Geoapify road routing + driver GPS | Full-viewport Map-First tracking with smooth follow & ETA | Enhanced |
| **Realtime Chat** | Socket.io room isolation, rate limit, XSS | Bottom-sheet / overlay chat with sticky keyboard-safe bar | Enhanced |
| **Emergency SOS** | Real incident API, campus dispatch, duplicates | 1-tap sticky emergency SOS floating action | Enhanced |
| **Ride Completion** | Complete ride API, double-completion check | Driver Today workspace 2-tap confirmation | Enhanced |
| **Green Points & CO2** | Exact formulas (2.40 kg baseline, occupant ratio) | Rewards tab + Completion summary modal | Preserved |
| **Leaderboard** | Weekly, monthly, all-time student rankings | Bottom nav Rewards / Leaderboard view | Preserved |
| **Notifications** | Notification center, unread badges | Header icon + drawer | Preserved |
| **Admin Analytics** | Heatmaps, KPI trends, audit logs | Responsive cards and scrollable charts | Preserved |

---
*Ready to begin Phase 1: Mobile Foundation & App Shell.*
