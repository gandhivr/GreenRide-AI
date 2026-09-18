# GREENRIDE.AI — BUG FIX LOG

This document records all defects identified during the Master Visible Manual QA & Self-Healing Test Loop, including root causes, files changed, and verification evidence.

---

## BUG-001: Intermediate Stop Route Matching Exclusion

- **Bug ID**: `BUG-001`
- **Priority**: `P0` (Core Workflow Defect)
- **Route**: `/student/find` & `/api/rides`
- **Role**: Passenger / Student & Driver
- **Description**: When a driver created a ride from *LJ Campus Main Gate* to *Pakwan Cross Roads* or *Gota / Vasant Nagar Township*, a passenger searching for an intermediate stop along that route (such as *Iscon Cross Roads*) received `"No suitable rides found"`.
- **Steps to Reproduce**:
  1. Login as Driver (`driver@greenride.ai`).
  2. Publish ride: Source = `LJ Campus Main Gate`, Destination = `Pakwan Cross Roads`.
  3. Login as Student (`student@greenride.ai`).
  4. Search ride: Source = `LJ Campus Main Gate`, Destination = `Iscon Cross Roads`.
- **Expected Result**: Driver's ride should be listed as a match because Iscon Cross Roads is an intermediate stop along the route.
- **Actual Result**: `0 rides found`.
- **Root Cause**: 
  1. `RideEditor` did not auto-infer intermediate stops along the route upon creation.
  2. `searchRides` and `matchRides` filtering in [`backend/src/services/ride.service.ts`](file:///d:/Green_Campus_Ride/backend/src/services/ride.service.ts#L340) strictly matched `destination.address` / `destination.location` against the ride's final endpoint only, ignoring `intermediateStops`.
- **Files Changed**:
  - [`backend/src/services/ride.service.ts`](file:///d:/Green_Campus_Ride/backend/src/services/ride.service.ts#L79-L115)
  - [`GreenRidemainV1/src/lib/location-presets.ts`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/lib/location-presets.ts#L9-L65)
  - [`GreenRidemainV1/src/components/driver/RideEditor.tsx`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/components/driver/RideEditor.tsx#L70-L85)
  - [`GreenRidemainV1/src/routes/student._app.find.tsx`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/routes/student._app.find.tsx#L55-L75)
- **Fix Applied**:
  1. Implemented route corridor auto-inference (`autoInferStops`) in `createRide` to automatically attach intermediate preset stops (`Iscon Cross Roads`, `Pakwan Cross Roads`, etc.) to the ride document.
  2. Enhanced `searchRides` and `matchRides` queries to evaluate both endpoints and `intermediateStops`.
  3. Implemented reverse-geocoding area name resolution (`Gota / Vasant Nagar Township`).
- **Automated Regression**: Verified with `scratch/test-driver-student-flow.ts` and `npm run test:phase3b`.
- **Manual Browser Retest**: Passenger searching for `LJ Campus Main Gate` → `Iscon Cross Roads` returns **100% matched ride**.
- **Final Status**: 🟢 **FIXED & VERIFIED**

---

## BUG-002: Student Dashboard Blank Content Area

- **Bug ID**: `BUG-002`
- **Priority**: `P1` (UI / Layout Defect)
- **Route**: `/student/dashboard`
- **Role**: Student / Passenger
- **Description**: The "Campus Driver Upgrade" panel contained a ~200px empty white space in the middle of the card due to height stretching.
- **Steps to Reproduce**:
  1. Login as Student (`student@greenride.ai`).
  2. Open `/student/dashboard`.
- **Expected Result**: A compact, content-filled panel displaying useful commute information.
- **Actual Result**: Large blank white area between text and button.
- **Root Cause**: The card had `h-full flex flex-col justify-between` matching the Weather Card height without sufficient inner content.
- **Files Changed**:
  - [`GreenRidemainV1/src/routes/student._app.dashboard.tsx`](file:///d:/Green_Campus_Ride/GreenRidemainV1/src/routes/student._app.dashboard.tsx#L106-L135)
- **Fix Applied**: Redesigned panel into **Popular Campus Commute Routes** featuring 1-click preset search shortcuts (`LJ Main Gate → Iscon Cross Roads`, `LJ Canteen → Pakwan Cross Roads`, `LJ Main Gate → Satellite`).
- **Automated Regression**: Captured in Playwright scenario `02-student-dashboard.png`.
- **Manual Browser Retest**: Verified seamless layout without blank white areas.
- **Final Status**: 🟢 **FIXED & VERIFIED**
