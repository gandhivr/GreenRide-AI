# 🌿 Green Campus Ride — Unified Project Workflow

> **Merged from all 11 workflow files:** CompletProjectWorkflow, CompletWorkflow, AiWorkflow, BOOKINGWORKFLOW, offerRideWorkflow, FINDRIDEWORKFLOW, RideWorkflow, PostRideWorkfloww, GreenSystemWorkflow, SafteyWorkflow, AdminControl

---

## Master Flow Diagram

```mermaid
flowchart TD
    START(["🚀 START"]) --> LANDING["Open GreenRide AI Website / Landing Page"]
    LANDING --> AUTH["Login / Register"]
    AUTH --> VERIFY["Student Verification Process"]

    %% ── Verification Branch ──
    VERIFY --> EMAIL{"Email OTP Verified?"}
    VERIFY --> STUID{"Student ID Uploaded?"}
    EMAIL -->|YES| ADMIN_CHECK
    STUID -->|YES| ADMIN_CHECK
    EMAIL -->|NO| VERIFY
    STUID -->|NO| VERIFY
    ADMIN_CHECK{"Admin Verification — Student Approved?"}
    ADMIN_CHECK -->|YES| LOGIN_OK["✅ Login Successful"]
    ADMIN_CHECK -->|NO| PENDING["⏳ Verification Pending"]
    PENDING -.->|Retry| ADMIN_CHECK

    LOGIN_OK --> DASHBOARD["🏠 User Dashboard"]

    %% ── Dashboard Branches ──
    DASHBOARD --> OFFER["🚗 Offer Ride"]
    DASHBOARD --> FIND["🔍 Find Ride"]
    DASHBOARD --> VIEW_DASH["📊 View Dashboard"]

    %% ═══════════════════════════════════════════
    %% PHASE 2 — OFFER RIDE (from offerRideWorkflow)
    %% ═══════════════════════════════════════════
    OFFER --> VEH["Add Vehicle Details"]
    VEH --> START_LOC["Select Start Location"]
    START_LOC --> DEST_LOC["Select Destination"]
    DEST_LOC --> SEL_ROUTE["Select Route"]
    SEL_ROUTE --> SEATS["Set Available Seats"]
    SEATS --> PICKUP_PTS["Set Pickup Points"]
    PICKUP_PTS --> DEP_TIME["Set Departure Time"]
    DEP_TIME --> REPEAT["Repeat Schedule (Optional)"]
    REPEAT --> PUBLISH["📢 Publish Ride"]
    PUBLISH --> AVAIL["Ride Available For Students"]

    %% ═══════════════════════════════════════════
    %% PHASE 3 — FIND RIDE (from FINDRIDEWORKFLOW)
    %% ═══════════════════════════════════════════
    FIND --> ENTER_PICKUP["Enter Pickup Location"]
    ENTER_PICKUP --> ENTER_DEST["Enter Destination"]
    ENTER_DEST --> SEL_DATETIME["Select Date & Time"]
    SEL_DATETIME --> SEARCH["🔎 Search Ride"]
    SEARCH --> BACKEND_MATCH["Backend Finds Matching Drivers"]

    %% ═══════════════════════════════════════════
    %% PHASE 4 — AI ENGINE (from AiWorkflow)
    %% ═══════════════════════════════════════════
    BACKEND_MATCH --> AI_ROUTE["🤖 AI Smart Route Matching"]
    AI_ROUTE --> AI_PICKUP["AI Pickup Suggestion"]
    AI_PICKUP --> AI_SCORE["AI Match Score"]
    AI_SCORE --> AI_DEMAND["AI Demand Prediction"]
    AI_DEMAND --> AI_FRAUD["🛡️ AI Fraud Detection"]
    AI_FRAUD --> BEST_RIDE["Return Best Ride / Display Matching Drivers"]

    %% ═══════════════════════════════════════════
    %% PHASE 5 — BOOKING (from BOOKINGWORKFLOW)
    %% ═══════════════════════════════════════════
    BEST_RIDE --> SELECT_RIDE["Passenger Selects Ride"]
    SELECT_RIDE --> SEND_REQ["Send Ride Request"]
    SEND_REQ --> REQ_TO_DRIVER["Request Sent To Matching Drivers"]
    REQ_TO_DRIVER --> DRIVER_ACCEPT{"Driver Accepts?"}
    DRIVER_ACCEPT -->|YES| CONFIRMED["✅ Ride Confirmed"]
    DRIVER_ACCEPT -->|NO| NEXT_DRIVER["Send Request To Next Matching Driver"]
    NEXT_DRIVER --> REQ_TO_DRIVER
    CONFIRMED --> NOTIFY_PAX["🔔 Notify Passenger"]

    %% ═══════════════════════════════════════════
    %% PHASE 6 — ACTIVE RIDE (from RideWorkflow)
    %% ═══════════════════════════════════════════
    NOTIFY_PAX --> LIVE_CHAT["💬 Live Chat Enabled"]
    LIVE_CHAT --> LIVE_TRACK["📍 Live Location Tracking Starts"]
    LIVE_TRACK --> DRIVER_ARRIVES["Driver Reaches Pickup Point"]
    DRIVER_ARRIVES --> PAX_BOARDS["Passenger Boards Ride"]
    PAX_BOARDS --> RIDE_START["🟢 Ride Started"]

    %% ── Safety Branch (from SafteyWorkflow) ──
    RIDE_START --> EMERGENCY{"🚨 Emergency?"}
    EMERGENCY -->|YES| SOS["Press SOS"]
    SOS --> SOS_LOC["Send Live Location"]
    SOS_LOC --> SOS_CONTACT["Notify Emergency Contact"]
    SOS_CONTACT --> SOS_ADMIN["Notify College Admin"]
    SOS_ADMIN --> SOS_REPORT["Store SOS Report"]
    EMERGENCY -->|NO| RIDE_END

    RIDE_START --> RIDE_END["🏁 Ride Completed"]

    %% ═══════════════════════════════════════════
    %% PHASE 7 — POST RIDE (from PostRideWorkfloww)
    %% ═══════════════════════════════════════════
    RIDE_END --> RATE_DRIVER["⭐ Rate Driver"]
    RATE_DRIVER --> RATE_PAX["⭐ Rate Passenger"]
    RATE_PAX --> TRUST_SCORE["🔒 Update Trust Score"]

    %% ═══════════════════════════════════════════
    %% PHASE 8 — GREEN SYSTEM (from GreenSystemWorkflow)
    %% ═══════════════════════════════════════════
    RIDE_END --> CALC_DIST["Calculate Distance"]
    CALC_DIST --> CALC_FUEL["Calculate Fuel Saved"]
    CALC_FUEL --> CALC_CO2["Calculate CO₂ Saved"]
    CALC_CO2 --> CARBON_DASH["🌍 Update Carbon Dashboard"]
    CARBON_DASH --> LEADERBOARD["🏆 Update Leaderboard"]
    LEADERBOARD --> ACHIEVEMENTS["🎖️ Unlock Achievements"]

    %% ── Convergence ──
    TRUST_SCORE --> GREEN_PTS["🟢 Award Green Points"]
    ACHIEVEMENTS --> GREEN_PTS
    GREEN_PTS --> LEADERBOARD_UP["📊 Leaderboard Updated"]
    LEADERBOARD_UP --> HISTORY["📁 Ride History Stored"]
    HISTORY --> END_NODE(["🔚 END"])

    %% ═══════════════════════════════════════════
    %% ADMIN PANEL (from AdminControl — Parallel)
    %% ═══════════════════════════════════════════
    ADMIN_LOGIN(["👤 Admin Login"]) --> ADMIN_DASH["Admin Dashboard"]
    ADMIN_DASH --> VERIFY_STUDENTS["Verify Students"]
    ADMIN_DASH --> VERIFY_VEHICLES["Verify Vehicles"]
    ADMIN_DASH --> RIDE_ANALYTICS["View Ride Analytics"]
    ADMIN_DASH --> VIEW_SOS["View SOS Reports"]
    ADMIN_DASH --> MANAGE_USERS["Manage Users"]
    ADMIN_DASH --> ANNOUNCEMENTS["Publish Announcements"]

    %% ── Dashboard view links back ──
    VIEW_DASH --> CARBON_DASH
    VIEW_DASH --> LEADERBOARD
    VIEW_DASH --> HISTORY
```

---

## Phase-by-Phase Breakdown

### Phase 1 — Onboarding & Authentication
| Step | Details | Source Workflow |
|------|---------|----------------|
| Landing Page | User opens the GreenRide AI website | CompletProjectWorkflow, CompletWorkflow |
| Login / Register | Email + password or social login | CompletProjectWorkflow, CompletWorkflow |
| Email OTP Verification | OTP sent to student email for verification | CompletWorkflow |
| Student ID Upload | Student uploads college ID card | CompletWorkflow |
| Admin Verification | Admin reviews and approves the student | CompletWorkflow, AdminControl |
| Verification Pending | If not approved, student waits | CompletWorkflow |
| Login Successful → Dashboard | On approval, student accesses the dashboard | CompletProjectWorkflow, CompletWorkflow |

---

### Phase 2 — Offer Ride (Driver Flow)
| Step | Details | Source Workflow |
|------|---------|----------------|
| Add Vehicle Details | Driver adds vehicle info (type, plate, color) | offerRideWorkflow |
| Select Start Location | Pin or search start point on map | offerRideWorkflow |
| Select Destination | Pin or search end point on map | offerRideWorkflow |
| Select Route | Choose preferred route | offerRideWorkflow |
| Available Seats | Set how many passengers can join | offerRideWorkflow |
| Pickup Points | Define where passengers can be picked up | offerRideWorkflow |
| Departure Time | Set when the ride leaves | offerRideWorkflow |
| Repeat Schedule (Optional) | Set recurring rides (e.g., daily commute) | offerRideWorkflow |
| Publish Ride | Ride goes live and is visible to students | offerRideWorkflow |

---

### Phase 3 — Find Ride (Passenger Flow)
| Step | Details | Source Workflow |
|------|---------|----------------|
| Enter Pickup Location | Passenger enters where they want to be picked up | FINDRIDEWORKFLOW |
| Enter Destination | Passenger enters where they want to go | FINDRIDEWORKFLOW |
| Select Date & Time | Choose when they need the ride | FINDRIDEWORKFLOW |
| Search Ride | System searches for matching published rides | FINDRIDEWORKFLOW, CompletProjectWorkflow |
| Backend Matching | Server-side query to find compatible drivers | FINDRIDEWORKFLOW |

---

### Phase 4 — AI Engine
| Step | Details | Source Workflow |
|------|---------|----------------|
| AI Smart Route Matching | Compares passenger route with driver routes | AiWorkflow, FINDRIDEWORKFLOW, CompletProjectWorkflow |
| AI Pickup Suggestion | Suggests optimal pickup points along the route | AiWorkflow |
| AI Match Score | Generates a compatibility score (route overlap, timing, trust) | AiWorkflow, FINDRIDEWORKFLOW, CompletProjectWorkflow |
| AI Demand Prediction | Predicts ride demand for the area/time slot | AiWorkflow |
| AI Fraud Detection | Flags suspicious or fraudulent ride patterns | AiWorkflow |
| Return Best Ride | Presents the best-matched ride(s) to the passenger | AiWorkflow, FINDRIDEWORKFLOW |

---

### Phase 5 — Booking & Confirmation
| Step | Details | Source Workflow |
|------|---------|----------------|
| Passenger Selects Ride | Passenger picks a ride from the matching list | BOOKINGWORKFLOW |
| Send Ride Request | Request is sent to the driver | BOOKINGWORKFLOW, CompletProjectWorkflow |
| Request Sent To Matching Drivers | If first driver doesn't respond, goes to next | BOOKINGWORKFLOW |
| Driver Accepts? | Driver either accepts or declines | BOOKINGWORKFLOW, CompletProjectWorkflow |
| → YES: Ride Confirmed | Ride is locked in | BOOKINGWORKFLOW, CompletProjectWorkflow |
| → NO: Next Driver | Request cascades to the next best match | BOOKINGWORKFLOW |
| Notify Passenger | Passenger receives confirmation notification | BOOKINGWORKFLOW |

---

### Phase 6 — Active Ride
| Step | Details | Source Workflow |
|------|---------|----------------|
| Live Chat Enabled | In-app chat between driver and passenger | RideWorkflow, CompletProjectWorkflow |
| Live Location Tracking | Real-time GPS tracking of the ride | RideWorkflow, CompletProjectWorkflow |
| Driver Reaches Pickup | Driver arrives at the agreed pickup point | RideWorkflow |
| Passenger Boards Ride | Passenger gets in, ride is about to start | RideWorkflow |
| Ride Started | Trip officially begins | RideWorkflow, CompletProjectWorkflow |
| **Emergency? → SOS** | If emergency, press SOS button | SafteyWorkflow |
| Send Live Location | Live GPS is shared with emergency contacts | SafteyWorkflow |
| Notify Emergency Contact | Personal emergency contact is alerted | SafteyWorkflow |
| Notify College Admin | College administration is notified | SafteyWorkflow |
| Store SOS Report | Incident report is logged in the system | SafteyWorkflow |
| Ride Completed | Trip ends when destination is reached | RideWorkflow, CompletProjectWorkflow |

---

### Phase 7 — Post Ride & Ratings
| Step | Details | Source Workflow |
|------|---------|----------------|
| Rate Driver | Passenger rates the driver (stars + optional comment) | PostRideWorkfloww, CompletProjectWorkflow |
| Rate Passenger | Driver rates the passenger | PostRideWorkfloww |
| Update Trust Score | Mutual ratings update each user's trust score | PostRideWorkfloww |
| Award Green Points | Both users earn green/eco points for carpooling | PostRideWorkfloww, CompletProjectWorkflow |

---

### Phase 8 — Green & Sustainability System
| Step | Details | Source Workflow |
|------|---------|----------------|
| Calculate Distance | Total distance of the shared ride | GreenSystemWorkflow |
| Calculate Fuel Saved | Estimated fuel saved vs solo driving | GreenSystemWorkflow |
| Calculate CO₂ Saved | Carbon emission reduction calculated | GreenSystemWorkflow |
| Update Carbon Dashboard | Personal and campus-wide carbon stats updated | GreenSystemWorkflow, CompletProjectWorkflow |
| Update Leaderboard | Campus leaderboard ranks eco-friendly users | GreenSystemWorkflow, CompletProjectWorkflow |
| Unlock Achievements | Badges & milestones (e.g., "100 rides shared") | GreenSystemWorkflow |

---

### Phase 9 — Admin Panel (Parallel System)
| Step | Details | Source Workflow |
|------|---------|----------------|
| Admin Login | Separate admin authentication | AdminControl |
| Admin Dashboard | Central control panel | AdminControl |
| Verify Students | Approve/reject student registrations | AdminControl, CompletWorkflow |
| Verify Vehicles | Approve/reject driver vehicle details | AdminControl |
| View Ride Analytics | Monitor ride statistics and trends | AdminControl |
| View SOS Reports | Review emergency incident reports | AdminControl, SafteyWorkflow |
| Manage Users | Ban, warn, or manage user accounts | AdminControl |
| Publish Announcements | Send campus-wide announcements | AdminControl |

---

### Phase 10 — Data & History
| Step | Details | Source Workflow |
|------|---------|----------------|
| Ride History Stored | Complete record of all rides saved per user | CompletProjectWorkflow |
| Leaderboard Updated | Rankings refreshed after every ride | CompletProjectWorkflow, GreenSystemWorkflow |

---

## Complete Concepts Covered

> [!IMPORTANT]
> All concepts from every workflow file are included in this unified flow:

| Concept | Source Files |
|---------|-------------|
| Landing Page & Website Entry | CompletProjectWorkflow, CompletWorkflow |
| Registration & Login | CompletProjectWorkflow, CompletWorkflow |
| Email OTP Verification | CompletWorkflow |
| Student ID Upload | CompletWorkflow |
| Admin Student Approval | CompletWorkflow, AdminControl |
| Verification Pending State | CompletWorkflow |
| User Dashboard | CompletProjectWorkflow, CompletWorkflow |
| Offer Ride (Full Driver Flow) | offerRideWorkflow, CompletProjectWorkflow |
| Vehicle Details | offerRideWorkflow, AdminControl |
| Route Selection | offerRideWorkflow |
| Pickup Points | offerRideWorkflow |
| Repeat/Recurring Rides | offerRideWorkflow |
| Find Ride (Full Passenger Flow) | FINDRIDEWORKFLOW, CompletProjectWorkflow |
| Date & Time Selection | FINDRIDEWORKFLOW |
| AI Smart Route Matching | AiWorkflow, FINDRIDEWORKFLOW, CompletProjectWorkflow |
| AI Pickup Suggestion | AiWorkflow |
| AI Match Score | AiWorkflow, FINDRIDEWORKFLOW, CompletProjectWorkflow |
| AI Demand Prediction | AiWorkflow |
| AI Fraud Detection | AiWorkflow |
| Best Ride Selection | AiWorkflow |
| Booking & Request System | BOOKINGWORKFLOW, CompletProjectWorkflow |
| Driver Accept/Reject Cascade | BOOKINGWORKFLOW, CompletProjectWorkflow |
| Passenger Notification | BOOKINGWORKFLOW |
| Live Chat | RideWorkflow, CompletProjectWorkflow |
| Live Location Tracking | RideWorkflow, CompletProjectWorkflow |
| Driver Arrival at Pickup | RideWorkflow |
| Passenger Boarding | RideWorkflow |
| Ride Start & Completion | RideWorkflow, CompletProjectWorkflow |
| SOS Emergency System | SafteyWorkflow |
| Emergency Contact Notification | SafteyWorkflow |
| College Admin SOS Notification | SafteyWorkflow |
| SOS Report Storage | SafteyWorkflow |
| Driver Rating | PostRideWorkfloww, CompletProjectWorkflow |
| Passenger Rating | PostRideWorkfloww |
| Trust Score | PostRideWorkfloww |
| Green Points | PostRideWorkfloww, CompletProjectWorkflow |
| Distance Calculation | GreenSystemWorkflow |
| Fuel Saved Calculation | GreenSystemWorkflow |
| CO₂ Saved Calculation | GreenSystemWorkflow |
| Carbon Dashboard | GreenSystemWorkflow, CompletProjectWorkflow |
| Leaderboard | GreenSystemWorkflow, CompletProjectWorkflow |
| Achievements / Badges | GreenSystemWorkflow |
| Ride History | CompletProjectWorkflow |
| Admin Student Verification | AdminControl, CompletWorkflow |
| Admin Vehicle Verification | AdminControl |
| Admin Ride Analytics | AdminControl |
| Admin SOS Reports | AdminControl |
| Admin User Management | AdminControl |
| Admin Announcements | AdminControl |
| View Dashboard (User) | CompletWorkflow |

---

## Next Steps — Project Planning Recommendations

> [!TIP]
> Use this unified workflow to plan your development sprints.

### Sprint 1 — Foundation
- [ ] Landing page UI
- [ ] Login / Register system
- [ ] Email OTP verification
- [ ] Student ID upload
- [ ] Database schema design

### Sprint 2 — Admin & Verification
- [ ] Admin login & dashboard
- [ ] Student verification approval flow
- [ ] Vehicle verification
- [ ] User management panel

### Sprint 3 — Core Ride Features
- [ ] Offer Ride form (vehicle, route, seats, pickup, schedule)
- [ ] Find Ride search (pickup, destination, date/time)
- [ ] Backend ride matching logic

### Sprint 4 — AI Engine
- [ ] AI route matching algorithm
- [ ] AI pickup suggestion
- [ ] AI match score calculation
- [ ] AI demand prediction
- [ ] AI fraud detection

### Sprint 5 — Booking & Live Ride
- [ ] Ride request & driver accept/reject flow
- [ ] Driver cascade (next driver on rejection)
- [ ] Passenger notifications
- [ ] Live chat integration
- [ ] Live location tracking (GPS)
- [ ] Ride start → completion flow

### Sprint 6 — Safety
- [ ] SOS emergency button
- [ ] Live location sharing on SOS
- [ ] Emergency contact notification
- [ ] College admin SOS notification
- [ ] SOS report logging

### Sprint 7 — Post Ride & Green System
- [ ] Driver & passenger mutual rating
- [ ] Trust score system
- [ ] Green points calculation & awarding
- [ ] Distance / fuel / CO₂ calculations
- [ ] Carbon dashboard
- [ ] Leaderboard
- [ ] Achievements & badges

### Sprint 8 — Analytics & Polish
- [ ] Admin ride analytics dashboard
- [ ] Admin announcements system
- [ ] Ride history (per user)
- [ ] View Dashboard page (carbon stats, leaderboard, history)
- [ ] UI/UX polish & responsiveness
