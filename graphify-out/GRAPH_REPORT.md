# Graph Report - GreenRide-AI_mobile_Improved_Map_version  (2026-11-06)

## Corpus Check
- 467 files · ~1,338,956 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3122 nodes · 8149 edges · 188 communities (145 shown, 27 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 70 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `964ec047`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- routeTree.gen.ts
- cn
- RideStatus
- mongoose
- react
- dependencies
- admin._app.heatmap.tsx
- FileRoutesByPath
- IRide
- app.ts
- GreenRidemainV1/package.json
- sidebar.tsx
- Category F: Safety, Testing & Real-World Feasibility
- rideBooking.service.ts
- auth.routes.ts
- pdfImport.service.ts
- rideExecution.service.ts
- sendResponse
- backend/package.json
- lucide-react
- @tanstack/react-router
- RideExecutionService
- toggle-group.tsx
- Phase 3B — Passenger discovery and deterministic matching
- .createRide
- Landing.tsx
- command.tsx
- dependencies
- ride.model.ts
- 🌿 GreenRide AI - Backend API Documentation (Phase 1)
- ride-api.ts
- menubar.tsx
- GeoMap.tsx
- components.json
- compilerOptions
- devDependencies
- greenride-roles.ts
- lovable-error-reporting.ts
- OcrService
- compilerOptions
- api/boarding.ts
- Phase 3C implementation report
- carousel.tsx
- GreenRidemainV1/src/server.ts
- AdminService
- IUser
- Phase 3A implementation report
- form.tsx
- apiRequest
- Phase 4: Matching and Location Quality (VERIFIED & LOCKED) — September 28, 2026
- Implementation_Max.md
- devDependencies
- scripts
- RideChat.tsx
- Skill Creation Process
- Phase-by-Phase Breakdown
- 🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform
- studentProfile.model.ts
- package_skill.py
- student._app.history.tsx
- Web Performance Audit
- AchievementCategory
- AccountStatus
- LocationProvider
- geo.service.ts
- RideBookingService
- init_skill.py
- test-p0-fixes.ts
- .searchRides
- 2. Architecture & Key Systems Built
- GREENRIDE.AI — UNATTENDED QA ISSUES LOG
- RoleLayout
- DriverCharts.tsx
- driver.otp.tsx
- 📱 3. Screen-by-Screen Walkthrough (How Every Page Works)
- geo.ts
- savedRoute.service.ts
- findMatchingPreset
- BookingStatusTimeline.tsx
- Skeletons.tsx
- GREENRIDE.AI — UNATTENDED FULL FUNCTIONALITY QA SESSION
- view-users.ts
- AISearchOverlay.tsx
- connectDB
- pdf-parse
- index.tsx
- runAllTests
- admin.tsx
- admin.index.tsx
- driver.tsx
- driver.index.tsx
- student.tsx
- student.index.tsx
- NotificationCategory
- runAllTests
- GreenRide AI — Frontend Audit & Polish Summary
- Autonomous Execution & Decision Protocol
- Project Brain Skill
- Ralph Loop (Self-Healing Loop)
- Welcome to your Lovable project
- Code Quality & Verification Standards
- GSD Workflow Skill
- Output Patterns
- Workflow Patterns
- file.md
- init-local-replica.mjs
- admin.routes.ts
- GREENRIDE.AI — FINAL MANUAL QA & SELF-HEALING REPORT
- Routes
- with-test-replica.mjs
- rules/graphify.md
- workflows/graphify.md
- GREENRIDE.AI — E2E BROWSER QA REPORT
- UserRole
- GREENRIDE.AI — BUG FIX LOG
- RideJourneyTimeline.tsx
- OtpPage
- GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES
- master-e2e-suite.ts
- run-all-tests.ts
- GreenRide_AI_Project_Documentation.md
- token-efficiency.md
- E2E_TEST_TRANSCRIPT.md
- express
- GREENRIDE-AI — MOBILE UX AUDIT & BASELINE (PHASE 0)
- navigation-menu.tsx
- LiveRideMap.tsx
- studentMaster.model.ts
- logger.ts
- GREENRIDE-AI — MOBILE-FIRST UX TRANSFORMATION & LIVE RIDE MAP REPORT
- MfaService
- ride.routes.ts
- 3. SYSTEM DESIGN & UML MODELING
- chart.tsx
- Phase 6 Verification Report: Notifications and Product UX (2026-09-28)
- Phase 5 Verification Report: Safety and Campus Operations (2026-09-28)
- ExampleInstrumentedTest.java
- GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY
- Recovery verification — September 23, 2026
- 1. INTRODUCTION
- ApiError
- GREENRIDE.AI — FULL SYSTEM QA & VERIFICATION REPORT
- DeliveryStatus
- 2. Test Execution Breakdown
- Phase 3: Daily Commute Features (VERIFIED & LOCKED) — September 27, 2026
- sonner.tsx
- populate-all-267-lj-students.ts
- location-search.ts
- MessageType
- verification.service.ts
- RegisterPage
- NumberedCanvas
- 3.8 Data Dictionary (MongoDB Collections)
- 4. SYSTEM IMPLEMENTATION & SECURITY ARCHITECTURE
- Full Maximum MVP Audit & Master Continuation — September 30, 2026
- 2. REQUIREMENT DETERMINATION & ANALYSIS
- 5. SOFTWARE TESTING & QUALITY ASSURANCE
- 6. USER OPERATIONAL MANUAL & SYSTEM WALKTHROUGH
- “GreenRide AI”
- gradlew
- capture-phase8-qa.ts
- com.getcapacitor.BridgeActivity
- 7. DEPLOYMENT ARCHITECTURE, DEVOPS & MAINTENANCE
- ljStudents.data.ts
- community.model.ts
- overrides
- scroll-area.tsx
- RoleLayout.tsx
- drawer.tsx
- router.tsx
- radio-group.tsx
- Route

## God Nodes (most connected - your core abstractions)
1. `cn()` - 265 edges
2. `ApiError` - 138 edges
3. `lucide-react` - 130 edges
4. `react` - 122 edges
5. `@tanstack/react-router` - 102 edges
6. `mongoose` - 94 edges
7. `FileRoutesByPath` - 87 edges
8. `Button` - 84 edges
9. `User` - 70 edges
10. `UserRole` - 68 edges

## Surprising Connections (you probably didn't know these)
- `pollTracking()` --calls--> `getRideTracking()`  [EXTRACTED]
  GreenRidemainV1/src/components/driver/LiveDriverToday.tsx → GreenRidemainV1/src/lib/api/tracking.ts
- `handleSOS()` --calls--> `triggerRideSOS()`  [EXTRACTED]
  GreenRidemainV1/src/components/driver/LiveDriverToday.tsx → GreenRidemainV1/src/lib/api/sos.ts
- `RideJourneyTimeline()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/RideJourneyTimeline.tsx → GreenRidemainV1/src/lib/utils.ts
- `RoleSelect()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/role/RoleSelect.tsx → GreenRidemainV1/src/lib/utils.ts
- `BookingStatusTimeline()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/student/BookingStatusTimeline.tsx → GreenRidemainV1/src/lib/utils.ts

## Import Cycles
- None detected.

## Communities (188 total, 27 thin omitted)

### Community 0 - "routeTree.gen.ts"
Cohesion: 0.02
Nodes (107): AdminAppAnalyticsRoute, AdminAppAnnouncementsRoute, AdminAppCarbonRoute, AdminAppDashboardRoute, AdminAppDriversRoute, AdminAppHeatmapRoute, AdminAppReportsRoute, AdminAppRoute (+99 more)

### Community 1 - "cn"
Cohesion: 0.04
Nodes (72): NavSection(), GlowOrb(), BookingQueue(), BottomActionSheet(), RideStatusTimeline(), RideTimeline(), TimelineStep, NavSection() (+64 more)

### Community 2 - "RideStatus"
Cohesion: 0.11
Nodes (19): TRACKING_CONFIG, RideStatus, ACTIVE, CANCELLED, COMPLETED, DRIVER_ARRIVED, DRIVER_EN_ROUTE, EXPIRED (+11 more)

### Community 3 - "mongoose"
Cohesion: 0.08
Nodes (27): DEMO_EMAILS, app, Notification, notificationSchema, ActorRole, emergencyContactInfoSchema, EmergencyStatus, ACKNOWLEDGED (+19 more)

### Community 4 - "react"
Cohesion: 0.07
Nodes (38): AuthShell(), StepShell(), Passenger, SocialAuth(), Button, Checkbox, Input, Label (+30 more)

### Community 5 - "dependencies"
Cohesion: 0.03
Nodes (65): dependencies, @capacitor/android, @capacitor/app, @capacitor/camera, @capacitor/cli, @capacitor/core, @capacitor/geolocation, @capacitor/haptics (+57 more)

### Community 6 - "admin._app.heatmap.tsx"
Cohesion: 0.33
Nodes (6): DROPS, generateGrid(), HeatmapPage(), Layer, PICKUPS, Slot

### Community 7 - "FileRoutesByPath"
Cohesion: 0.03
Nodes (73): Route, Route, Route, Route, Route, Route, Route, Route (+65 more)

### Community 8 - "IRide"
Cohesion: 0.18
Nodes (4): IRide, runPhase3AQA(), calculateHaversineDistanceKm(), UpdateRideInput

### Community 9 - "app.ts"
Cohesion: 0.10
Nodes (24): getRideMessages, DocumentController, DriverVerificationController, RideTrackingController, StudentMasterController, VerificationController, authenticate, requireVerifiedDriver (+16 more)

### Community 10 - "GreenRidemainV1/package.json"
Cohesion: 0.03
Nodes (57): config, socket.io-client, @types/node, typescript, zod, name, private, sideEffects (+49 more)

### Community 11 - "sidebar.tsx"
Cohesion: 0.07
Nodes (33): Separator, Sidebar, SidebarContent, SidebarContext, SidebarContextProps, SidebarFooter, SidebarGroup, SidebarGroupAction (+25 more)

### Community 12 - "Category F: Safety, Testing & Real-World Feasibility"
Cohesion: 0.04
Nodes (47): 1. Executive Summary & Project Overview, 2. Complete Technology Stack: What We Used and WHY, 3.1 What Does Socket.io Do and Why Is It Essential?, 3.2 HMAC-SHA256 Cryptographic Boarding Verification, 3.3 Atomic Concurrency Control (Race Condition Prevention), 3.4 GIS Mapping & Marker Linear Interpolation (LERP), 3.5 Eco-Ledger Carbon Accounting Mathematics, 3. Deep-Dive into Advanced Engineering Modules (+39 more)

### Community 13 - "rideBooking.service.ts"
Cohesion: 0.19
Nodes (13): checkTransactionSupport(), env, envSchema, assert(), createDriverWithRide(), createPassenger(), runPhase6ConcurrencyAudit(), io (+5 more)

### Community 14 - "auth.routes.ts"
Cohesion: 0.21
Nodes (12): AuthController, authRateLimiter, authRoutes, router, forgotPasswordSchema, loginSchema, registerDriverSchema, registerStudentSchema (+4 more)

### Community 15 - "pdfImport.service.ts"
Cohesion: 0.21
Nodes (8): dumpPdfMaster(), ALL_LJ_STUDENTS, CsvImportService, ImportSummary, pdf, PdfImportService, require, csv-parser

### Community 16 - "rideExecution.service.ts"
Cohesion: 0.10
Nodes (36): BOARDING_CONFIG, Booking, bookingSchema, BookingStatus, CANCELLED, COMPLETED, CONFIRMED, NO_SHOW (+28 more)

### Community 17 - "sendResponse"
Cohesion: 0.09
Nodes (29): addScheduleException, cancelRecurringTemplate, createRecurringTemplate, createRideAlert, createSavedRoute, deleteRideAlert, deleteSavedRoute, getMyCommuteProfile (+21 more)

### Community 18 - "backend/package.json"
Cohesion: 0.07
Nodes (29): author, description, socket.io-client, @types/node, typescript, zod, keywords, license (+21 more)

### Community 19 - "lucide-react"
Cohesion: 0.04
Nodes (51): AdminStatTile(), AIMatchScore(), REASONS, CURVE, DemandPrediction(), HEAT, ALERTS, FraudAlert() (+43 more)

### Community 20 - "@tanstack/react-router"
Cohesion: 0.04
Nodes (67): VerificationItem, VerificationList(), AppLayout(), Bars(), PageHeader(), Sparkline(), StatCard(), EarningsAreaChart (+59 more)

### Community 21 - "RideExecutionService"
Cohesion: 0.11
Nodes (18): validateBoardingConfig(), IBooking, assert(), runAdversarialAudit(), assert(), runBlockerVerification(), assert(), runGapClosureAudit() (+10 more)

### Community 22 - "toggle-group.tsx"
Cohesion: 0.18
Nodes (12): Alert, AlertDescription, AlertTitle, alertVariants, ToggleGroup, ToggleGroupContext, ToggleGroupItem, Toggle (+4 more)

### Community 23 - "Phase 3B — Passenger discovery and deterministic matching"
Cohesion: 0.10
Nodes (19): 10. Frontend changes, 11. Index changes, 12. Security protections, 13. Phase 3B files changed, 14. Validation, 15. Performance notes, 16. Known limitations, 17. Deferred to Phase 3C/later (+11 more)

### Community 24 - ".createRide"
Cohesion: 0.15
Nodes (10): run(), request(), run(), driver(), http(), user(), run(), request() (+2 more)

### Community 25 - "Landing.tsx"
Cohesion: 0.11
Nodes (4): AccordionContent, AccordionItem, AccordionTrigger, @radix-ui/react-accordion

### Community 26 - "command.tsx"
Cohesion: 0.10
Nodes (18): Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut() (+10 more)

### Community 27 - "dependencies"
Cohesion: 0.07
Nodes (30): dependencies, bcrypt, cloudinary, cookie-parser, cors, csv-parser, dotenv, express (+22 more)

### Community 28 - "ride.model.ts"
Cohesion: 0.05
Nodes (51): CampusEvent, campusEventSchema, geoPointSchema, ICampusEvent, locationSchema, Chat, chatSchema, geoPointSchema (+43 more)

### Community 29 - "🌿 GreenRide AI - Backend API Documentation (Phase 1)"
Cohesion: 0.07
Nodes (29): 1. Student Registration, 1. Tech Stack & Dependencies, 2. Driver Registration, 2. Project Architecture & Folder Structure, 3. Environment Configuration (`.env`), 3. User Login, 4. Database Schema (MongoDB / Mongoose), 4. Verify OTP (+21 more)

### Community 30 - "ride-api.ts"
Cohesion: 0.08
Nodes (46): SOCKET_URL, PassengerManifest(), RideEditor(), LocationSearchInput(), LocationSearchInputProps, SelectedLocationData, BookingView, Notice (+38 more)

### Community 31 - "menubar.tsx"
Cohesion: 0.11
Nodes (12): Menubar, MenubarCheckboxItem, MenubarContent, MenubarItem, MenubarLabel, MenubarRadioItem, MenubarSeparator, MenubarShortcut() (+4 more)

### Community 32 - "GeoMap.tsx"
Cohesion: 0.16
Nodes (12): LocationMapPicker(), LocationMapPickerProps, createDriverMarkerIcon(), createDropoffMarkerIcon(), createPassengerMarkerIcon(), createPickupMarkerIcon(), GeoMap(), GeoMapProps (+4 more)

### Community 33 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 34 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+10 more)

### Community 35 - "devDependencies"
Cohesion: 0.07
Nodes (28): devDependencies, eslint, eslint-config-prettier, @eslint/js, eslint-plugin-prettier, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals (+20 more)

### Community 36 - "greenride-roles.ts"
Cohesion: 0.14
Nodes (14): ICONS, RoleSelect(), ADMIN_ACCOUNT, ADMIN_INSIGHTS, ADMIN_MAIN, DRIVER_ACCOUNT, DRIVER_INSIGHTS, DRIVER_MAIN (+6 more)

### Community 37 - "lovable-error-reporting.ts"
Cohesion: 0.33
Nodes (5): LovableErrorOptions, LovableEvents, reportLovableError(), Window, ErrorComponent()

### Community 39 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, declaration, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir (+8 more)

### Community 40 - "api/boarding.ts"
Cohesion: 0.14
Nodes (28): LiveDriverToday(), handleCompleteRide(), handleSOS(), handleStartRide(), load(), pollTracking(), startSharing(), verify() (+20 more)

### Community 41 - "Phase 3C implementation report"
Cohesion: 0.10
Nodes (19): 10. API routes, 11. Frontend changes, 12. Notification behavior, 13. Files changed, 14. Test results, 15. Concurrency test results, 16. Regression results, 17. Remaining limitations (+11 more)

### Community 42 - "carousel.tsx"
Cohesion: 0.17
Nodes (14): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+6 more)

### Community 43 - "GreenRidemainV1/src/server.ts"
Cohesion: 0.23
Nodes (9): consumeLastCapturedError(), renderErrorPage(), fetch(), getServerEntry(), isH3SwallowedErrorBody(), normalizeCatastrophicSsrResponse(), ServerEntry, errorMiddleware (+1 more)

### Community 44 - "AdminService"
Cohesion: 0.07
Nodes (29): AnnouncementAudience, ALL, DRIVERS, STUDENTS, AnnouncementStatus, ARCHIVED, DRAFT, PUBLISHED (+21 more)

### Community 45 - "IUser"
Cohesion: 0.09
Nodes (24): IUser, active, blocked, run(), suspended, unverified, runSecurityAudit(), runOnboardingTestSuite() (+16 more)

### Community 46 - "Phase 3A implementation report"
Cohesion: 0.11
Nodes (17): 10. Files changed, 11. Phase 3A test results, 12. Regression and build results, 13. Known limitations, 14. Deferred to Phase 3B, 15. Before vs after, 1. Existing functionality discovered, 2. Problems found (+9 more)

### Community 47 - "form.tsx"
Cohesion: 0.10
Nodes (20): Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator(), FormControl (+12 more)

### Community 48 - "apiRequest"
Cohesion: 0.05
Nodes (57): LiveMap(), RegularCommuteSection(), RouteStop, RouteTimeline(), SeatOccupancy(), LiveMap(), Props, BookingWorkspace() (+49 more)

### Community 49 - "Phase 4: Matching and Location Quality (VERIFIED & LOCKED) — September 28, 2026"
Cohesion: 0.22
Nodes (9): 1. Hard Eligibility Filters (Pre-Scoring), 2. Time Matching & Asia/Kolkata Calendar, 3. Spatial Usefulness & Input Boundaries, 4. Explainable Ranking, 5. Bounded No-Match Guidance (Suggestions), 6. Action-Time Revalidation, 7. Live Location Truthfulness & Integrity, Automated Test Evidence (+1 more)

### Community 50 - "Implementation_Max.md"
Cohesion: 0.13
Nodes (14): Compact Progress Checklist, Final Maximum MVP Audit Prompt, GreenRide.AI — Maximum MVP Implementation Prompts, How to Use This File, Master Execution Prompt, Phase 1 Prompt — Core Reliability and Security, Phase 2 Prompt — Complete Ride Journey, Phase 3 Prompt — Daily Commute Features (+6 more)

### Community 51 - "devDependencies"
Cohesion: 0.40
Nodes (5): devDependencies, nodemon, socket.io-client, ts-node, tsx

### Community 52 - "scripts"
Cohesion: 0.06
Nodes (32): scripts, build, clear:users, dev, graph:3d, lint, migrate:active-passengers, seed:students (+24 more)

### Community 53 - "RideChat.tsx"
Cohesion: 0.13
Nodes (8): EmptyMessages(), EmptyNotifications(), ChatMessage, RideChatProps, RideThread, SOCKET_URL, BackendNotification, NotificationsPage()

### Community 54 - "Skill Creation Process"
Cohesion: 0.07
Nodes (27): About Skills, Anatomy of a Skill, Assets (`assets/`), Body, Bundled Resources (optional), Concise is Key, Core Principles, Frontmatter (+19 more)

### Community 55 - "Phase-by-Phase Breakdown"
Cohesion: 0.08
Nodes (23): Complete Concepts Covered, 🌿 Green Campus Ride — Unified Project Workflow, Master Flow Diagram, Next Steps — Project Planning Recommendations, Phase 10 — Data & History, Phase 1 — Onboarding & Authentication, Phase 2 — Offer Ride (Driver Flow), Phase 3 — Find Ride (Passenger Flow) (+15 more)

### Community 56 - "🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform"
Cohesion: 0.11
Nodes (18): 1. Prerequisites, 1. 🪪 Smart Student Verification & Multi-Angle OCR Engine, 2. Backend Setup, 2. 📚 LJ University Ground-Truth Master Attendance Ingestion, 3. 🛡️ Admin Audit & Verification Dashboard (`/admin/students`), 3. Frontend Setup, 4. 📧 Automated Gmail SMTP Email Dispatcher, 5. 🧹 Draft Registration Auto-Cleanup & Dev Rate Limiter (+10 more)

### Community 57 - "studentProfile.model.ts"
Cohesion: 0.20
Nodes (9): emergencyContactSchema, IEmergencyContact, IStudentProfile, StudentProfile, studentProfileSchema, StudentVerificationStatus, PENDING, REJECTED (+1 more)

### Community 58 - "package_skill.py"
Cohesion: 0.31
Nodes (7): main(), package_skill(), Skill Packager - Creates a distributable .skill file of a skill folder Usage:…, Package a skill folder into a .skill file. Args: skill_path: Path to the skill…, Basic validation of a skill, Quick validation script for skills - minimal version, validate_skill()

### Community 59 - "student._app.history.tsx"
Cohesion: 0.15
Nodes (15): CommuteProfile, DAY_LABELS, Props, RideReplay(), DialogContent, DialogDescription, DialogFooter(), DialogHeader() (+7 more)

### Community 60 - "Web Performance Audit"
Cohesion: 0.11
Nodes (17): Compression & Minification, Detect Framework & Bundler, FIRST: Verify MCP Tools Available, Key Guidelines, Output Format, Phase 1: Performance Trace, Phase 2: Core Web Vitals Analysis, Phase 3: Network Analysis (+9 more)

### Community 61 - "AchievementCategory"
Cohesion: 0.40
Nodes (5): AchievementCategory, COMMUNITY_CHAMPION, ECO_WARRIOR, FREQUENT_RIDER, TOP_DRIVER

### Community 62 - "AccountStatus"
Cohesion: 0.13
Nodes (17): Announcement, announcementSchema, AuditLog, auditLogSchema, SupportCase, supportCaseSchema, AccountStatus, ACTIVE (+9 more)

### Community 63 - "LocationProvider"
Cohesion: 0.20
Nodes (6): calculateDistanceKm(), LocalAhmedabadProvider, LocationProvider, NominatimProvider, PhotonProvider, searchLocations()

### Community 64 - "geo.service.ts"
Cohesion: 0.22
Nodes (8): LOCAL_AHMEDABAD_PRESETS, localSearch(), runAllTests(), CacheItem, geoService, NormalizedGeoLocation, NormalizedReverseGeo, NormalizedRoute

### Community 65 - "RideBookingService"
Cohesion: 0.25
Nodes (4): assert(), runTests(), RideBookingService, getIO()

### Community 66 - "init_skill.py"
Cohesion: 0.32
Nodes (7): init_skill(), main(), # TODO: Add actual script logic here, Convert hyphenated skill name to Title Case for display., Initialize a new skill directory with template SKILL.md. Args: skill_name: Name…, Skill Initializer - Creates a new skill from template Usage: init_skill.py…, title_case_skill_name()

### Community 67 - "test-p0-fixes.ts"
Cohesion: 0.14
Nodes (11): active1, active2, active3, DriverRide, extracted1, extracted2, extracted3, MyRidesResponse (+3 more)

### Community 68 - ".searchRides"
Cohesion: 0.18
Nodes (5): runCorridorMatchingAudit(), main(), request(), distanceExpression(), SearchRideQuery

### Community 69 - "2. Architecture & Key Systems Built"
Cohesion: 0.12
Nodes (15): 1. Executive Summary, 2. Architecture & Key Systems Built, 3. End-to-End Authentication & Route Guarding Audit, 4. Verification & Audit Test Results, 5. Summary of Deliverables, A. Ground-Truth Master Attendance Ingestion System, A. Required Backend User Schema Fields, B. Multi-Orientation & Mirroring OCR Engine (+7 more)

### Community 70 - "GREENRIDE.AI — UNATTENDED QA ISSUES LOG"
Cohesion: 0.22
Nodes (8): GREENRIDE.AI — UNATTENDED QA ISSUES LOG, Issue #001 — Console 401 Error Loop on Expired Token, Issue #002 — Navbar Links & Sign In Hidden on Mobile Viewports, Issue #003 — Tracking Interval Execution Without Token Guard, Issue Registry, Recovery run continued September 21, 2026 — verification in progress, September 23 findings, Verification Summary

### Community 71 - "RoleLayout"
Cohesion: 0.29
Nodes (4): RoleLayout(), Route, Route, Route

### Community 72 - "DriverCharts.tsx"
Cohesion: 0.09
Nodes (14): CARBON, CarbonSavedChart(), CARPOOL_STATS, COLORS, MIX, PASSENGERS, PassengersLineChart(), RideMixDonut() (+6 more)

### Community 73 - "driver.otp.tsx"
Cohesion: 0.26
Nodes (9): CONFIG, FeedbackKind, StatusFeedback(), InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot, STEPS (+1 more)

### Community 74 - "📱 3. Screen-by-Screen Walkthrough (How Every Page Works)"
Cohesion: 0.12
Nodes (15): 🌟 1. The Big Picture (What is GreenRide AI in Plain English?), 👥 2. Who Uses This Website? (The 3 Users), 📱 3. Screen-by-Screen Walkthrough (How Every Page Works), 💡 4. The "Tech Magic" Explained in Everyday Analogies, 🎬 5. How to Demo This Website in 2 Minutes (Presentation Script), 🚗 GreenRide AI — Easy Website Guide (Beginner Friendly), Screen 1: The Public Landing Page (Home), Screen 2: Sign-Up & College ID Verification (+7 more)

### Community 75 - "geo.ts"
Cohesion: 0.22
Nodes (7): GeoLocationResult, GeoReverseResult, reverseCache, routeCache, searchCache, searchGeoLocations(), GeoapifyProvider

### Community 76 - "savedRoute.service.ts"
Cohesion: 0.23
Nodes (7): ISavedRoute, ISavedRouteLocation, SavedRoute, savedRouteLocationSchema, savedRouteSchema, MAX_SAVED_ROUTES_PER_USER, SavedRouteService

### Community 77 - "findMatchingPreset"
Cohesion: 0.53
Nodes (6): submit(), validate(), findMatchingPreset(), FindRide(), search(), submit()

### Community 78 - "BookingStatusTimeline.tsx"
Cohesion: 0.40
Nodes (4): BookingStatus, BookingStatusTimeline(), Step, STEPS

### Community 80 - "GREENRIDE.AI — UNATTENDED FULL FUNCTIONALITY QA SESSION"
Cohesion: 0.29
Nodes (6): 🧪 Complete Automated Regression Results, 🎯 Core Functionality Audit Matrix, 🏆 Final Verdict, GREENRIDE.AI — UNATTENDED FULL FUNCTIONALITY QA SESSION, 📊 High-Level Metrics & Verification Summary, 📌 Remaining Limitations & External Blockers

### Community 83 - "connectDB"
Cohesion: 0.08
Nodes (32): testFlow(), updateGpsRides(), connectDB(), Achievement, achievementSchema, IAchievement, DriverStatus, OFFLINE (+24 more)

### Community 84 - "pdf-parse"
Cohesion: 0.19
Nodes (10): inspect(), pdf, inspectPdfRaw(), pdf, require, require, pdf, require (+2 more)

### Community 86 - "runAllTests"
Cohesion: 0.33
Nodes (5): runAllTests(), apiRequest(), createUser(), createVerifiedDriver(), test()

### Community 94 - "NotificationCategory"
Cohesion: 0.11
Nodes (18): NotificationCategory, COMMUTE, RIDE, SAFETY, SUPPORT, SYSTEM, VERIFICATION, NotificationChannel (+10 more)

### Community 95 - "runAllTests"
Cohesion: 0.33
Nodes (5): runAllTests(), apiRequest(), createUser(), createVerifiedDriver(), test()

### Community 96 - "GreenRide AI — Frontend Audit & Polish Summary"
Cohesion: 0.33
Nodes (5): 1. What was improved in this pass, 2. Legacy / duplicate code identified (kept, not deleted, to preserve routing), 3. What is still missing (frontend), 4. What should be implemented in the backend (Lovable Cloud), GreenRide AI — Frontend Audit & Polish Summary

### Community 97 - "Autonomous Execution & Decision Protocol"
Cohesion: 0.40
Nodes (4): 1. Full Technical Autonomy, 2. Token & Credit Efficiency Rules, 3. Git & Project Maintenance, Autonomous Execution & Decision Protocol

### Community 98 - "Project Brain Skill"
Cohesion: 0.40
Nodes (4): Core Objectives, Project Brain Skill, The Brain Directory Structure, Workflow Instructions

### Community 99 - "Ralph Loop (Self-Healing Loop)"
Cohesion: 0.40
Nodes (4): Loop Algorithm, Overview, Protocol Guidelines, Ralph Loop (Self-Healing Loop)

### Community 101 - "Welcome to your Lovable project"
Cohesion: 0.40
Nodes (4): Build with Lovable, Built with, Development, Welcome to your Lovable project

### Community 102 - "Code Quality & Verification Standards"
Cohesion: 0.50
Nodes (3): 1. Zero-Regression Verification, 2. Code Quality & Standards, Code Quality & Verification Standards

### Community 103 - "GSD Workflow Skill"
Cohesion: 0.50
Nodes (3): Execution Steps, GSD Workflow Skill, Overview

### Community 104 - "Output Patterns"
Cohesion: 0.50
Nodes (3): Examples Pattern, Output Patterns, Template Pattern

### Community 105 - "Workflow Patterns"
Cohesion: 0.50
Nodes (3): Conditional Workflows, Sequential Workflows, Workflow Patterns

### Community 106 - "file.md"
Cohesion: 0.50
Nodes (3): CORS Configuration, Database Connection String (MongoDB Atlas or Local MongoDB), JWT Configuration

### Community 108 - "admin.routes.ts"
Cohesion: 0.11
Nodes (19): EmergencyType, SOS_CONFIG, AdminController, getAdminAnalytics, SosController, authorize(), requireAdminRole(), AdminRole (+11 more)

### Community 109 - "GREENRIDE.AI — FINAL MANUAL QA & SELF-HEALING REPORT"
Cohesion: 0.33
Nodes (5): 🎯 Feature Journey Audit Matrix, 🧪 Final Automated Regression Results, 🏆 Final QA Verdict, GREENRIDE.AI — FINAL MANUAL QA & SELF-HEALING REPORT, 📊 Summary Metrics

### Community 115 - "GREENRIDE.AI — E2E BROWSER QA REPORT"
Cohesion: 0.33
Nodes (5): 1. Scenario Execution Evidence, 2. Real Mobile Multi-Role E2E Journey (375 × 812 Viewport), 3. Mobile Responsive Viewport Audit Matrix, 4. Final Verdict, GREENRIDE.AI — E2E BROWSER QA REPORT

### Community 116 - "UserRole"
Cohesion: 0.09
Nodes (42): SUSTAINABILITY_CONFIG, DriverProfile, driverProfileSchema, VerificationLifecycleStatus, DETAILS_CONFIRMATION, DOCUMENT_VERIFICATION_FAILED, LICENSE_EXPIRED, MANUAL_REVIEW (+34 more)

### Community 117 - "GREENRIDE.AI — BUG FIX LOG"
Cohesion: 0.50
Nodes (3): BUG-001: Intermediate Stop Route Matching Exclusion, BUG-002: Student Dashboard Blank Content Area, GREENRIDE.AI — BUG FIX LOG

### Community 118 - "RideJourneyTimeline.tsx"
Cohesion: 0.50
Nodes (3): JourneyStage, RideJourneyTimeline(), STAGES

### Community 121 - "GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES"
Cohesion: 0.50
Nodes (3): 1. Scope Boundaries (By Design for Local MVP), 2. Production Deployment Considerations, GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES

### Community 124 - "GreenRide_AI_Project_Documentation.md"
Cohesion: 0.15
Nodes (12): 10. BIBLIOGRAPHY & ACADEMIC REFERENCES, 8. PROPOSED ENHANCEMENTS, 9. CONCLUSION, A, CERTIFICATE, L.J. INSTITUTE OF COMPUTER APPLICATIONS, LIST OF FIGURES, ON (+4 more)

### Community 128 - "express"
Cohesion: 0.23
Nodes (11): getAchievements, getLeaderboard, AuthenticatedRequest, validateMagicBytes(), router, catchAsync(), verifyAccessToken(), verifyMfaSessionToken() (+3 more)

### Community 129 - "GREENRIDE-AI — MOBILE UX AUDIT & BASELINE (PHASE 0)"
Cohesion: 0.15
Nodes (12): 1. Executive Summary & Baseline Metrics, 2. Router & Component Architecture: Live vs. Legacy/Demo, 3. Journey Tap Counts & Page Transitions (Baseline Before vs Target After), 4. Ride State Machine & Role Permissions, 5. Map Implementation Inventory & Root-Cause of Incomplete Live Map, 6. Baseline Breakpoint Screenshots (Captured), 7. Feature-Preservation Checklist, Existing Components: (+4 more)

### Community 130 - "navigation-menu.tsx"
Cohesion: 0.25
Nodes (8): NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport, @radix-ui/react-navigation-menu

### Community 131 - "LiveRideMap.tsx"
Cohesion: 0.28
Nodes (11): calculateBearing(), calculateShortestAngle(), createDropoffIcon(), createPassengerIcon(), createPickupIcon(), createVehicleIcon(), haversineMeters(), LiveRideMap() (+3 more)

### Community 132 - "studentMaster.model.ts"
Cohesion: 0.15
Nodes (4): StudentMaster, studentMasterSchema, sharp, tesseract.js

### Community 133 - "logger.ts"
Cohesion: 0.07
Nodes (35): colors, format, levels, logger, transports, DriverStudentVerificationStatus, STUDENT_MANUAL_REVIEW, STUDENT_PENDING (+27 more)

### Community 134 - "GREENRIDE-AI — MOBILE-FIRST UX TRANSFORMATION & LIVE RIDE MAP REPORT"
Cohesion: 0.17
Nodes (11): 1. Journey & Tap Count Comparison, 2. Flagship Live Ride Map Improvements, 3. Responsive Breakpoint QA Matrix, 4. Feature Preservation Audit Checklist, 5. Verification & Test Suite Summary, 6. Files Modified & Created, Created Files, Deleted Files (+3 more)

### Community 135 - "MfaService"
Cohesion: 0.36
Nodes (5): base32Decode(), base32Encode(), generateTOTP(), hashRecoveryCode(), MfaService

### Community 136 - "ride.routes.ts"
Cohesion: 0.24
Nodes (7): GeoController, RideController, validate(), router, geoReverseSchema, geoRouteSchema, geoSearchSchema

### Community 137 - "3. SYSTEM DESIGN & UML MODELING"
Cohesion: 0.18
Nodes (11): 3.1 Use Case Diagram (Draw.io Native Tab 1), 3.2.1 DFD Level 0: Context Diagram (Draw.io Native Tab 2), 3.2.2 DFD Level 1: Process Decomposition (Draw.io Native Tab 2), 3.2.3 DFD Level 2: 3-Click Booking & Boarding OTP Decomposition (Draw.io Native Tab 2), 3.2 Data Flow Diagrams (DFD), 3.3 Entity-Relationship (ER) Diagram in Chen's Notation (Draw.io Native Tab 3), 3.4 UML Class Diagram (Draw.io Native Tab 8), 3.5 Multi-User Swimlane Activity Diagram (Draw.io Native Tab 7) (+3 more)

### Community 138 - "chart.tsx"
Cohesion: 0.25
Nodes (9): ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartTooltipContent, getPayloadConfigFromPayload(), THEMES (+1 more)

### Community 139 - "Phase 6 Verification Report: Notifications and Product UX (2026-09-28)"
Cohesion: 0.22
Nodes (9): 1. Durable Notification Outbox Pipeline, 2. Deduplication Engine, 3. Anti-Leak Redaction Rule (Data Privacy), 4. User Notification Preferences Enforcement, 5. Actionable Notifications & Unread Counts, 6. User Settings & Tamper Resistance, 7. Instant Session Revocation (`tokenVersion`), Automated Test Evidence (+1 more)

### Community 140 - "Phase 5 Verification Report: Safety and Campus Operations (2026-09-28)"
Cohesion: 0.22
Nodes (9): 1. Granular Administrator Roles (RBAC Matrix), 2. Multi-Factor Authentication (RFC 6238 TOTP + Single-Use Recovery Codes), 3. Immediate Session Revocation & Account Controls, 4. Strictly Immutable Audit Logging, 5. Support Cases & Ticketing, 6. Campus Announcements with Audience Targeting, 7. Operational SOS State Machine, Automated Test Evidence (+1 more)

### Community 141 - "ExampleInstrumentedTest.java"
Cohesion: 0.33
Nodes (5): androidx.test.ext.junit.runners.AndroidJUnit4, ExampleInstrumentedTest, ExampleUnitTest, org.junit.runner.RunWith, org.junit.Test

### Community 142 - "GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY"
Cohesion: 0.25
Nodes (8): 1. Executive Summary, 2. Canonical Phase Map & Final Implementation Status, 3. Key System Features & Technical Architecture, 4. Final Verdict, Geographic Leaflet Map Integration (Phase 6B), GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY, Real Backend Ledgers & Analytics (Phases 3D, 8, 9), Real-Time Socket.io Chat (Phase 6C)

### Community 143 - "Recovery verification — September 23, 2026"
Cohesion: 0.25
Nodes (8): Automated evidence, Browser evidence, Build Evidence, Changes in this continuation, Phase 1: Core Reliability & Security (VERIFIED & LOCKED), Phase 1 & Phase 2 Verification & Locking — September 27, 2026, Phase 2: Complete Ride Journey (VERIFIED & LOCKED), Recovery verification — September 23, 2026

### Community 144 - "1. INTRODUCTION"
Cohesion: 0.22
Nodes (9): 1.1 Existing System, 1.2 Need for the New System, 1.3 Objectives of the Project, 1.4 Problem Definition & Mathematical Formulation, 1.5 Core Architectural Components, 1.6 Project Profile, 1.7 Assumptions and Constraints, 1.8 Advantages and Limitations (+1 more)

### Community 145 - "ApiError"
Cohesion: 0.13
Nodes (13): deleteNotification, getMyNotifications, markAllNotificationsAsRead, markNotificationAsRead, processOutbox, INotification, router, fail() (+5 more)

### Community 146 - "GREENRIDE.AI — FULL SYSTEM QA & VERIFICATION REPORT"
Cohesion: 0.29
Nodes (4): 1. Executive Summary, 3. Automated Test Suite Inventory (276 Assertions), 4. Final System Verification Status, GREENRIDE.AI — FULL SYSTEM QA & VERIFICATION REPORT

### Community 147 - "DeliveryStatus"
Cohesion: 0.33
Nodes (6): DeliveryStatus, DELIVERED, FAILED, PENDING, SENT, TERMINAL_FAILURE

### Community 148 - "2. Test Execution Breakdown"
Cohesion: 0.33
Nodes (6): 2. Test Execution Breakdown, Phase 1: Authentication & Onboarding, Phase 2 / 2B: Verification Lifecycle, Phase 3: Core Ride Engine, Phase 6: Safety, GPS & Realtime Interaction, Phase 7 - 9: Rewards, Analytics & Administration

### Community 149 - "Phase 3: Daily Commute Features (VERIFIED & LOCKED) — September 27, 2026"
Cohesion: 0.33
Nodes (6): 1. Saved Commute Routes, 2. Recurring Ride Commute Templates, 3. Passenger Availability Alerts, 4. Arrival Coordination ("I Have Arrived"), Automated Test Evidence, Phase 3: Daily Commute Features (VERIFIED & LOCKED) — September 27, 2026

### Community 151 - "populate-all-267-lj-students.ts"
Cohesion: 0.29
Nodes (5): divA, divB, divC, divD, divE

### Community 152 - "location-search.ts"
Cohesion: 0.19
Nodes (14): AHMEDABAD_LOCATIONS, AhmedabadLocation, calculateHaversineDistanceMeters(), findMatchingAhmedabadLocation(), getNearestAhmedabadLocation(), searchAhmedabadLocations(), snapOrFormatGpsLocation(), LocationPreset (+6 more)

### Community 153 - "MessageType"
Cohesion: 0.29
Nodes (7): MessageType, FILE, IMAGE, LOCATION, SYSTEM, TEXT, VOICE

### Community 154 - "verification.service.ts"
Cohesion: 0.20
Nodes (9): IStudentMaster, CloudinaryService, CandidateResult, ExtractedLicenseOcrResult, ExtractedOcrResult, ExtractedRCOcrResult, VerificationResult, VerificationService (+1 more)

### Community 157 - "3.8 Data Dictionary (MongoDB Collections)"
Cohesion: 0.29
Nodes (7): 3.8 Data Dictionary (MongoDB Collections), Collection 1: users, Collection 2: rides, Collection 3: bookings, Collection 4: telemetry_logs, Collection 5: sos_incidents, Collection 6: eco_ledger

### Community 158 - "4. SYSTEM IMPLEMENTATION & SECURITY ARCHITECTURE"
Cohesion: 0.29
Nodes (7): 4.1 Software Engineering Standards & Concurrency Control, 4.2 REST API Specification & Endpoint Architecture, 4.3 Real-Time WebSocket Telemetry Protocol, 4.4 Cryptographic Security & Mathematical Formulations, 4.5 STRIDE Threat Modeling, 4.6 User Interface Screenshots & Operational Walkthrough, 4. SYSTEM IMPLEMENTATION & SECURITY ARCHITECTURE

### Community 159 - "Full Maximum MVP Audit & Master Continuation — September 30, 2026"
Cohesion: 0.40
Nodes (5): Automated Test Evidence Across All 29 Suites, Build Evidence, Full Maximum MVP Audit & Master Continuation — September 30, 2026, Pull & Remote Code Sync, System Status Verdict

### Community 160 - "2. REQUIREMENT DETERMINATION & ANALYSIS"
Cohesion: 0.50
Nodes (4): 2.1 Functional Requirements, 2.2 Targeted User Archetypes, 2.3 Hardware & Software Requirements, 2. REQUIREMENT DETERMINATION & ANALYSIS

### Community 161 - "5. SOFTWARE TESTING & QUALITY ASSURANCE"
Cohesion: 0.50
Nodes (4): 5.1 Testing Strategy, 5.2 System Test Execution Matrix, 5.3 Stress & Load Testing Performance, 5. SOFTWARE TESTING & QUALITY ASSURANCE

### Community 162 - "6. USER OPERATIONAL MANUAL & SYSTEM WALKTHROUGH"
Cohesion: 0.50
Nodes (4): 6.1 Student Passenger Manual, 6.2 Student Driver (Captain) Manual, 6.3 Campus Administrator & Security Manual, 6. USER OPERATIONAL MANUAL & SYSTEM WALKTHROUGH

### Community 163 - "“GreenRide AI”"
Cohesion: 0.50
Nodes (4): “GreenRide AI”, INTEGRATED MASTER OF COMPUTER APPLICATIONS, PROJECT BY:, SUBMITTED TO:

### Community 164 - "gradlew"
Cohesion: 0.83
Nodes (3): gradlew script, die(), warn()

### Community 167 - "7. DEPLOYMENT ARCHITECTURE, DEVOPS & MAINTENANCE"
Cohesion: 0.67
Nodes (3): 7.1 Containerization with Docker, 7.2 Configuration & Disaster Recovery, 7. DEPLOYMENT ARCHITECTURE, DEVOPS & MAINTENANCE

### Community 168 - "ljStudents.data.ts"
Cohesion: 0.22
Nodes (8): demoCustom, divA, divB, divC, divD, divE, LJStudentRecord, rawCombined

### Community 169 - "community.model.ts"
Cohesion: 0.33
Nodes (5): announcementSchema, Community, communitySchema, IAnnouncement, ICommunity

### Community 180 - "overrides"
Cohesion: 0.50
Nodes (4): overrides, brace-expansion, minimatch, tar

### Community 181 - "scroll-area.tsx"
Cohesion: 0.50
Nodes (3): ScrollArea, ScrollBar, @radix-ui/react-scroll-area

### Community 182 - "RoleLayout.tsx"
Cohesion: 0.31
Nodes (7): AuthenticatedLayout(), BOTTOM_NAV_DESTINATIONS, Member, MemberContext, SidebarContent(), signOut(), useConfig()

### Community 183 - "drawer.tsx"
Cohesion: 0.22
Nodes (7): DrawerContent, DrawerDescription, DrawerFooter(), DrawerHeader(), DrawerOverlay, DrawerTitle, vaul

### Community 184 - "router.tsx"
Cohesion: 0.33
Nodes (5): getRouter(), Register, routeTree, startInstance, @tanstack/react-query

### Community 185 - "radio-group.tsx"
Cohesion: 0.50
Nodes (3): RadioGroup, RadioGroupItem, @radix-ui/react-radio-group

## Knowledge Gaps
- **1232 isolated node(s):** `config`, `$schema`, `style`, `rsc`, `tsx` (+1227 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1491 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `navigation-menu.tsx`, `react`, `chart.tsx`, `GreenRidemainV1/package.json`, `sidebar.tsx`, `lucide-react`, `@tanstack/react-router`, `toggle-group.tsx`, `Landing.tsx`, `command.tsx`, `RegisterPage`, `ride-api.ts`, `menubar.tsx`, `greenride-roles.ts`, `carousel.tsx`, `form.tsx`, `apiRequest`, `scroll-area.tsx`, `RoleLayout.tsx`, `drawer.tsx`, `radio-group.tsx`, `student._app.history.tsx`, `driver.otp.tsx`, `BookingStatusTimeline.tsx`, `RideJourneyTimeline.tsx`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `lucide-react` to `cn`, `navigation-menu.tsx`, `LiveRideMap.tsx`, `react`, `admin._app.heatmap.tsx`, `GreenRidemainV1/package.json`, `sidebar.tsx`, `@tanstack/react-router`, `Landing.tsx`, `command.tsx`, `ride-api.ts`, `menubar.tsx`, `GeoMap.tsx`, `greenride-roles.ts`, `carousel.tsx`, `form.tsx`, `apiRequest`, `RideChat.tsx`, `RoleLayout.tsx`, `radio-group.tsx`, `student._app.history.tsx`, `driver.otp.tsx`, `BookingStatusTimeline.tsx`, `AISearchOverlay.tsx`, `RideJourneyTimeline.tsx`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Why does `react` connect `react` to `cn`, `navigation-menu.tsx`, `LiveRideMap.tsx`, `admin._app.heatmap.tsx`, `GreenRidemainV1/package.json`, `chart.tsx`, `sidebar.tsx`, `lucide-react`, `@tanstack/react-router`, `toggle-group.tsx`, `Landing.tsx`, `command.tsx`, `ride-api.ts`, `menubar.tsx`, `GeoMap.tsx`, `carousel.tsx`, `form.tsx`, `apiRequest`, `RideChat.tsx`, `RoleLayout.tsx`, `drawer.tsx`, `scroll-area.tsx`, `radio-group.tsx`, `__root.tsx`, `student._app.history.tsx`, `driver.otp.tsx`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **What connects `config`, `$schema`, `style` to the rest of the system?**
  _1232 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `routeTree.gen.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.018518518518518517 - nodes in this community are weakly interconnected._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.038241493526046375 - nodes in this community are weakly interconnected._
- **Should `RideStatus` be split into smaller, more focused modules?**
  _Cohesion score 0.11462450592885376 - nodes in this community are weakly interconnected._