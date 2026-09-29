# Graph Report - GreenRide-AI  (2026-09-29)

## Corpus Check
- 425 files · ~818,334 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2742 nodes · 7239 edges · 157 communities (126 shown, 26 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 66 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0985466b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- routeTree.gen.ts
- cn
- VerificationLifecycleStatus
- mongoose
- react
- dependencies
- driver._app.history.tsx
- FileRoutesByPath
- @tanstack/react-router
- express
- GreenRidemainV1/package.json
- sidebar.tsx
- chart.tsx
- IUser
- auth.routes.ts
- pdfImport.service.ts
- rideExecution.service.ts
- sendResponse
- backend/package.json
- framer-motion
- parts.tsx
- apiRequest
- toggle-group.tsx
- Phase 3B — Passenger discovery and deterministic matching
- BookingQueue.tsx
- Landing.tsx
- command.tsx
- dependencies
- ride.model.ts
- 🌿 GreenRide AI - Backend API Documentation (Phase 1)
- RideChat.tsx
- generateAccessToken
- AchievementUnlock.tsx
- components.json
- compilerOptions
- devDependencies
- RoleLayout.tsx
- __root.tsx
- OcrService
- compilerOptions
- api/boarding.ts
- Phase 3C implementation report
- carousel.tsx
- GreenRidemainV1/src/server.ts
- CaseCategory
- logger.ts
- Phase 3A implementation report
- form.tsx
- RideExecutionService
- Phase 4: Matching and Location Quality (VERIFIED & LOCKED) — September 28, 2026
- Implementation_Max.md
- devDependencies
- scripts
- pdf-parse
- Skill Creation Process
- Phase-by-Phase Breakdown
- 🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform
- studentProfile.model.ts
- package_skill.py
- driver._app.manage.tsx
- Web Performance Audit
- AchievementCategory
- test-phase5-safety-admin.ts
- RideEditor
- dropdown-menu.tsx
- AuthService
- init_skill.py
- test-p0-fixes.ts
- RideService
- 2. Architecture & Key Systems Built
- GREENRIDE.AI — UNATTENDED QA ISSUES LOG
- MessageType
- DriverCharts.tsx
- run
- app.ts
- ride-api.ts
- savedRoute.service.ts
- run
- BookingStatusTimeline.tsx
- Skeletons.tsx
- GREENRIDE.AI — UNATTENDED FULL FUNCTIONALITY QA SESSION
- view-users.ts
- lucide-react
- community.model.ts
- app.tsx
- index.tsx
- runAllTests
- admin.tsx
- admin.index.tsx
- driver.tsx
- driver.index.tsx
- student.tsx
- student.index.tsx
- ApiError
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
- sos.validation.ts
- GREENRIDE.AI — FINAL MANUAL QA & SELF-HEALING REPORT
- Routes
- with-test-replica.mjs
- rules/graphify.md
- workflows/graphify.md
- GREENRIDE.AI — E2E BROWSER QA REPORT
- ride.validation.ts
- GREENRIDE.AI — BUG FIX LOG
- RideJourneyTimeline.tsx
- OtpPage
- GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES
- master-e2e-suite.ts
- run-all-tests.ts
- RideBookingService
- token-efficiency.md
- E2E_TEST_TRANSCRIPT.md
- verification.controller.ts
- AdminService
- navigation-menu.tsx
- User
- overrides
- user.model.ts
- EmailService
- MfaService
- WeeklySchedule.tsx
- CaseStatus
- breadcrumb.tsx
- Phase 6 Verification Report: Notifications and Product UX (2026-09-28)
- Phase 5 Verification Report: Safety and Campus Operations (2026-09-28)
- runBrowserE2E
- GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY
- Recovery verification — September 23, 2026
- AnnouncementAudience
- AnnouncementStatus
- GREENRIDE.AI — FULL SYSTEM QA & VERIFICATION REPORT
- DeliveryStatus
- 2. Test Execution Breakdown
- Phase 3: Daily Commute Features (VERIFIED & LOCKED) — September 27, 2026
- calendar.tsx
- avatar.tsx
- radio-group.tsx
- scroll-area.tsx
- RideTimeline.tsx
- RegisterPage
- RegisterStudent

## God Nodes (most connected - your core abstractions)
1. `cn()` - 262 edges
2. `ApiError` - 128 edges
3. `lucide-react` - 122 edges
4. `react` - 114 edges
5. `@tanstack/react-router` - 102 edges
6. `mongoose` - 88 edges
7. `FileRoutesByPath` - 87 edges
8. `Button` - 79 edges
9. `framer-motion` - 66 edges
10. `User` - 64 edges

## Surprising Connections (you probably didn't know these)
- `BookingQueue()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/BookingQueue.tsx → GreenRidemainV1/src/lib/utils.ts
- `act()` --calls--> `apiRequest()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/BookingWorkspace.tsx → GreenRidemainV1/src/lib/ride-api.ts
- `submit()` --calls--> `apiRequest()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/RequestSeatPanel.tsx → GreenRidemainV1/src/lib/ride-api.ts
- `RideJourneyTimeline()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/RideJourneyTimeline.tsx → GreenRidemainV1/src/lib/utils.ts
- `RideTimeline()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/RideTimeline.tsx → GreenRidemainV1/src/lib/utils.ts

## Import Cycles
- None detected.

## Communities (157 total, 26 thin omitted)

### Community 0 - "routeTree.gen.ts"
Cohesion: 0.02
Nodes (107): AdminAppAnalyticsRoute, AdminAppAnnouncementsRoute, AdminAppCarbonRoute, AdminAppDashboardRoute, AdminAppDriversRoute, AdminAppHeatmapRoute, AdminAppReportsRoute, AdminAppRoute (+99 more)

### Community 1 - "cn"
Cohesion: 0.04
Nodes (63): NavSection(), GlowOrb(), BottomActionSheet(), Props, InfoCard(), ButtonProps, Card, CardContent (+55 more)

### Community 2 - "VerificationLifecycleStatus"
Cohesion: 0.18
Nodes (11): VerificationLifecycleStatus, DETAILS_CONFIRMATION, DOCUMENT_VERIFICATION_FAILED, LICENSE_EXPIRED, MANUAL_REVIEW, OCR_PROCESSING, PENDING_DOCUMENTS, REJECTED (+3 more)

### Community 3 - "mongoose"
Cohesion: 0.08
Nodes (17): divA, divB, divC, divD, divE, IStudentMaster, StudentMaster, studentMasterSchema (+9 more)

### Community 4 - "react"
Cohesion: 0.07
Nodes (40): AuthShell(), StepShell(), Passenger, SocialAuth(), Button, Checkbox, Input, Label (+32 more)

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (57): dependencies, class-variance-authority, clsx, cmdk, date-fns, embla-carousel-react, framer-motion, @hookform/resolvers (+49 more)

### Community 6 - "driver._app.history.tsx"
Cohesion: 0.06
Nodes (37): WeatherCard(), EarningsAreaChart(), TripsBarChart(), RequestItem, VehicleCard(), VehicleItem, Props, RideReplay() (+29 more)

### Community 7 - "FileRoutesByPath"
Cohesion: 0.03
Nodes (61): Route, Route, Route, Route, Route, Route, Route, Route (+53 more)

### Community 8 - "@tanstack/react-router"
Cohesion: 0.06
Nodes (41): VerificationItem, VerificationList(), greeting(), SmartRecommendation(), CampusEvents(), Event, EVENTS, RideChat() (+33 more)

### Community 9 - "express"
Cohesion: 0.15
Nodes (21): AdminController, DriverVerificationController, RideController, RideTrackingController, SosController, authenticate, AuthenticatedRequest, authorize() (+13 more)

### Community 10 - "GreenRidemainV1/package.json"
Cohesion: 0.04
Nodes (50): socket.io-client, @types/node, typescript, zod, name, private, sideEffects, type (+42 more)

### Community 11 - "sidebar.tsx"
Cohesion: 0.06
Nodes (41): Separator, SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle (+33 more)

### Community 12 - "chart.tsx"
Cohesion: 0.25
Nodes (9): ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartTooltipContent, getPayloadConfigFromPayload(), THEMES (+1 more)

### Community 13 - "IUser"
Cohesion: 0.13
Nodes (13): EmergencyStatus, ACKNOWLEDGED, FALSE_ALARM, RESOLVED, RESOLVING, TRIGGERED, ISOS, IUser (+5 more)

### Community 14 - "auth.routes.ts"
Cohesion: 0.18
Nodes (13): AuthController, authRateLimiter, validate(), authRoutes, router, forgotPasswordSchema, loginSchema, registerDriverSchema (+5 more)

### Community 15 - "pdfImport.service.ts"
Cohesion: 0.12
Nodes (16): dumpPdfMaster(), ALL_LJ_STUDENTS, demoCustom, divA, divB, divC, divD, divE (+8 more)

### Community 16 - "rideExecution.service.ts"
Cohesion: 0.08
Nodes (39): BOARDING_CONFIG, checkTransactionSupport(), SUSTAINABILITY_CONFIG, CarbonSaving, carbonSavingSchema, ICarbonSaving, GreenPointReason, ACHIEVEMENT_UNLOCKED (+31 more)

### Community 17 - "sendResponse"
Cohesion: 0.10
Nodes (27): getAdminAnalytics, cancelRecurringTemplate, createRecurringTemplate, createRideAlert, createSavedRoute, deleteRideAlert, deleteSavedRoute, getMyRecurringTemplates (+19 more)

### Community 18 - "backend/package.json"
Cohesion: 0.07
Nodes (29): author, description, socket.io-client, @types/node, typescript, zod, keywords, license (+21 more)

### Community 19 - "framer-motion"
Cohesion: 0.06
Nodes (38): AdminStatTile(), AIMatchScore(), REASONS, CURVE, DemandPrediction(), HEAT, ALERTS, FraudAlert() (+30 more)

### Community 20 - "parts.tsx"
Cohesion: 0.07
Nodes (19): Bars(), PageHeader(), Sparkline(), StatCard(), Progress, ACTIVITY, LEADERS, NavItem (+11 more)

### Community 21 - "apiRequest"
Cohesion: 0.05
Nodes (53): LiveDriverToday(), load(), pollTracking(), share(), sos(), stop(), LiveMap(), PassengerManifest() (+45 more)

### Community 22 - "toggle-group.tsx"
Cohesion: 0.18
Nodes (12): Alert, AlertDescription, AlertTitle, alertVariants, ToggleGroup, ToggleGroupContext, ToggleGroupItem, Toggle (+4 more)

### Community 23 - "Phase 3B — Passenger discovery and deterministic matching"
Cohesion: 0.10
Nodes (19): 10. Frontend changes, 11. Index changes, 12. Security protections, 13. Phase 3B files changed, 14. Validation, 15. Performance notes, 16. Known limitations, 17. Deferred to Phase 3C/later (+11 more)

### Community 24 - "BookingQueue.tsx"
Cohesion: 0.33
Nodes (4): Attempt, BookingQueue(), DEFAULT_QUEUE, Phase

### Community 25 - "Landing.tsx"
Cohesion: 0.11
Nodes (4): AccordionContent, AccordionItem, AccordionTrigger, @radix-ui/react-accordion

### Community 26 - "command.tsx"
Cohesion: 0.17
Nodes (10): Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut() (+2 more)

### Community 27 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, bcrypt, cloudinary, cookie-parser, cors, csv-parser, dotenv, express (+14 more)

### Community 28 - "ride.model.ts"
Cohesion: 0.06
Nodes (46): CampusEvent, campusEventSchema, geoPointSchema, ICampusEvent, locationSchema, chatSchema, geoPointSchema, IChat (+38 more)

### Community 29 - "🌿 GreenRide AI - Backend API Documentation (Phase 1)"
Cohesion: 0.07
Nodes (29): 1. Student Registration, 1. Tech Stack & Dependencies, 2. Driver Registration, 2. Project Architecture & Folder Structure, 3. Environment Configuration (`.env`), 3. User Login, 4. Database Schema (MongoDB / Mongoose), 4. Verify OTP (+21 more)

### Community 30 - "RideChat.tsx"
Cohesion: 0.14
Nodes (7): EmptyMessages(), EmptyNotifications(), ChatMessage, RideThread, SOCKET_URL, BackendNotification, NotificationsPage()

### Community 31 - "generateAccessToken"
Cohesion: 0.15
Nodes (15): testFlow(), updateGpsRides(), connectDB(), Achievement, achievementSchema, IAchievement, seedTestAccounts(), runNotificationCenterTest() (+7 more)

### Community 33 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 34 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+10 more)

### Community 35 - "devDependencies"
Cohesion: 0.07
Nodes (26): devDependencies, eslint, eslint-config-prettier, @eslint/js, eslint-plugin-prettier, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals (+18 more)

### Community 36 - "RoleLayout.tsx"
Cohesion: 0.08
Nodes (25): AuthenticatedLayout(), Member, MemberContext, NavSection(), RoleLayout(), SidebarContent(), signOut(), useConfig() (+17 more)

### Community 37 - "__root.tsx"
Cohesion: 0.12
Nodes (12): LovableErrorOptions, LovableEvents, reportLovableError(), Window, getRouter(), ErrorComponent(), Route, FileRoutesById (+4 more)

### Community 38 - "OcrService"
Cohesion: 0.16
Nodes (4): CloudinaryService, OcrService, VerificationService, cloudinary

### Community 39 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, declaration, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir (+8 more)

### Community 40 - "api/boarding.ts"
Cohesion: 0.18
Nodes (24): verify(), BookingWorkspace(), act(), handleCancelPassengerBooking(), handleRatingSubmit(), handleShowOtp(), cancelBooking(), cancelRide() (+16 more)

### Community 41 - "Phase 3C implementation report"
Cohesion: 0.10
Nodes (19): 10. API routes, 11. Frontend changes, 12. Notification behavior, 13. Files changed, 14. Test results, 15. Concurrency test results, 16. Regression results, 17. Remaining limitations (+11 more)

### Community 42 - "carousel.tsx"
Cohesion: 0.17
Nodes (14): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+6 more)

### Community 43 - "GreenRidemainV1/src/server.ts"
Cohesion: 0.23
Nodes (9): consumeLastCapturedError(), renderErrorPage(), fetch(), getServerEntry(), isH3SwallowedErrorBody(), normalizeCatastrophicSsrResponse(), ServerEntry, errorMiddleware (+1 more)

### Community 44 - "CaseCategory"
Cohesion: 0.15
Nodes (13): CaseCategory, HARASSMENT, NO_SHOW, OTHER, PAYMENT_DISPUTE, TECHNICAL_ISSUE, UNSAFE_DRIVING, CasePriority (+5 more)

### Community 45 - "logger.ts"
Cohesion: 0.08
Nodes (28): app, env, envSchema, colors, format, levels, transports, AccountStatus (+20 more)

### Community 46 - "Phase 3A implementation report"
Cohesion: 0.11
Nodes (17): 10. Files changed, 11. Phase 3A test results, 12. Regression and build results, 13. Known limitations, 14. Deferred to Phase 3B, 15. Before vs after, 1. Existing functionality discovered, 2. Problems found (+9 more)

### Community 47 - "form.tsx"
Cohesion: 0.19
Nodes (12): FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext, FormItemContextValue, FormLabel (+4 more)

### Community 48 - "RideExecutionService"
Cohesion: 0.20
Nodes (8): validateBoardingConfig(), IBooking, runPhase2JourneyTest(), runPhase3DTests(), setupTestData(), runFinalVerificationSuite(), setupFixtures(), RideExecutionService

### Community 49 - "Phase 4: Matching and Location Quality (VERIFIED & LOCKED) — September 28, 2026"
Cohesion: 0.22
Nodes (9): 1. Hard Eligibility Filters (Pre-Scoring), 2. Time Matching & Asia/Kolkata Calendar, 3. Spatial Usefulness & Input Boundaries, 4. Explainable Ranking, 5. Bounded No-Match Guidance (Suggestions), 6. Action-Time Revalidation, 7. Live Location Truthfulness & Integrity, Automated Test Evidence (+1 more)

### Community 50 - "Implementation_Max.md"
Cohesion: 0.13
Nodes (14): Compact Progress Checklist, Final Maximum MVP Audit Prompt, GreenRide.AI — Maximum MVP Implementation Prompts, How to Use This File, Master Execution Prompt, Phase 1 Prompt — Core Reliability and Security, Phase 2 Prompt — Complete Ride Journey, Phase 3 Prompt — Daily Commute Features (+6 more)

### Community 51 - "devDependencies"
Cohesion: 0.15
Nodes (13): devDependencies, nodemon, socket.io-client, ts-node, tsx, @types/bcrypt, @types/cookie-parser, @types/cors (+5 more)

### Community 52 - "scripts"
Cohesion: 0.07
Nodes (30): scripts, build, clear:users, dev, graph:3d, lint, migrate:active-passengers, seed:students (+22 more)

### Community 53 - "pdf-parse"
Cohesion: 0.19
Nodes (10): inspect(), pdf, inspectPdfRaw(), pdf, require, require, pdf, require (+2 more)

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

### Community 59 - "driver._app.manage.tsx"
Cohesion: 0.15
Nodes (22): Notice, Page, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter(), AlertDialogHeader() (+14 more)

### Community 60 - "Web Performance Audit"
Cohesion: 0.11
Nodes (17): Compression & Minification, Detect Framework & Bundler, FIRST: Verify MCP Tools Available, Key Guidelines, Output Format, Phase 1: Performance Trace, Phase 2: Core Web Vitals Analysis, Phase 3: Network Analysis (+9 more)

### Community 61 - "AchievementCategory"
Cohesion: 0.40
Nodes (5): AchievementCategory, COMMUNITY_CHAMPION, ECO_WARRIOR, FREQUENT_RIDER, TOP_DRIVER

### Community 62 - "test-phase5-safety-admin.ts"
Cohesion: 0.18
Nodes (12): Announcement, announcementSchema, AuditLog, auditLogSchema, SupportCase, supportCaseSchema, fail(), pass() (+4 more)

### Community 63 - "RideEditor"
Cohesion: 0.30
Nodes (11): RideEditor(), submit(), validate(), findMatchingPreset(), getBrowserLocation(), getNearestLocationPreset(), LocationPreset, resolveLocationName() (+3 more)

### Community 64 - "dropdown-menu.tsx"
Cohesion: 0.18
Nodes (10): DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut(), DropdownMenuSubContent (+2 more)

### Community 65 - "AuthService"
Cohesion: 0.19
Nodes (6): run(), runSecurityAudit(), runOnboardingTestSuite(), canOfferRides(), isAccountActive(), AuthService

### Community 66 - "init_skill.py"
Cohesion: 0.32
Nodes (7): init_skill(), main(), # TODO: Add actual script logic here, Convert hyphenated skill name to Title Case for display., Initialize a new skill directory with template SKILL.md. Args: skill_name: Name…, Skill Initializer - Creates a new skill from template Usage: init_skill.py…, title_case_skill_name()

### Community 67 - "test-p0-fixes.ts"
Cohesion: 0.14
Nodes (11): active1, active2, active3, DriverRide, extracted1, extracted2, extracted3, MyRidesResponse (+3 more)

### Community 68 - "RideService"
Cohesion: 0.14
Nodes (9): IRide, runCorridorMatchingAudit(), runPhase3AQA(), main(), request(), resolveAddressName(), RideService, distanceExpression() (+1 more)

### Community 69 - "2. Architecture & Key Systems Built"
Cohesion: 0.12
Nodes (15): 1. Executive Summary, 2. Architecture & Key Systems Built, 3. End-to-End Authentication & Route Guarding Audit, 4. Verification & Audit Test Results, 5. Summary of Deliverables, A. Ground-Truth Master Attendance Ingestion System, A. Required Backend User Schema Fields, B. Multi-Orientation & Mirroring OCR Engine (+7 more)

### Community 70 - "GREENRIDE.AI — UNATTENDED QA ISSUES LOG"
Cohesion: 0.22
Nodes (8): GREENRIDE.AI — UNATTENDED QA ISSUES LOG, Issue #001 — Console 401 Error Loop on Expired Token, Issue #002 — Navbar Links & Sign In Hidden on Mobile Viewports, Issue #003 — Tracking Interval Execution Without Token Guard, Issue Registry, Recovery run continued September 21, 2026 — verification in progress, September 23 findings, Verification Summary

### Community 71 - "MessageType"
Cohesion: 0.29
Nodes (7): MessageType, FILE, IMAGE, LOCATION, SYSTEM, TEXT, VOICE

### Community 72 - "DriverCharts.tsx"
Cohesion: 0.10
Nodes (14): CARBON, CarbonSavedChart(), COLORS, EARNINGS, MIX, PASSENGERS, PassengersLineChart(), RideMixDonut() (+6 more)

### Community 73 - "run"
Cohesion: 0.32
Nodes (4): run(), request(), calculateHaversineDistanceKm(), RideTrackingService

### Community 74 - "app.ts"
Cohesion: 0.11
Nodes (17): getRideMessages, DocumentController, getAchievements, getLeaderboard, errorHandler(), router, router, router (+9 more)

### Community 75 - "ride-api.ts"
Cohesion: 0.16
Nodes (19): BookingView, RequestView, RequestSeatPanel(), submit(), LOCATION_PRESETS, campusDateTime(), DriverRide, MyRidesResponse (+11 more)

### Community 76 - "savedRoute.service.ts"
Cohesion: 0.23
Nodes (7): ISavedRoute, ISavedRouteLocation, SavedRoute, savedRouteLocationSchema, savedRouteSchema, MAX_SAVED_ROUTES_PER_USER, SavedRouteService

### Community 77 - "run"
Cohesion: 0.67
Nodes (4): run(), driver(), http(), user()

### Community 78 - "BookingStatusTimeline.tsx"
Cohesion: 0.40
Nodes (4): BookingStatus, BookingStatusTimeline(), Step, STEPS

### Community 80 - "GREENRIDE.AI — UNATTENDED FULL FUNCTIONALITY QA SESSION"
Cohesion: 0.29
Nodes (6): 🧪 Complete Automated Regression Results, 🎯 Core Functionality Audit Matrix, 🏆 Final Verdict, GREENRIDE.AI — UNATTENDED FULL FUNCTIONALITY QA SESSION, 📊 High-Level Metrics & Verification Summary, 📌 Remaining Limitations & External Blockers

### Community 82 - "lucide-react"
Cohesion: 0.14
Nodes (14): LINES, CONFIG, FeedbackKind, StatusFeedback(), InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot (+6 more)

### Community 83 - "community.model.ts"
Cohesion: 0.33
Nodes (5): announcementSchema, Community, communitySchema, IAnnouncement, ICommunity

### Community 86 - "runAllTests"
Cohesion: 0.33
Nodes (5): runAllTests(), apiRequest(), createUser(), createVerifiedDriver(), test()

### Community 94 - "ApiError"
Cohesion: 0.08
Nodes (30): deleteNotification, getMyNotifications, markAllNotificationsAsRead, markNotificationAsRead, processOutbox, INotification, NotificationCategory, COMMUTE (+22 more)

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

### Community 108 - "sos.validation.ts"
Cohesion: 0.22
Nodes (8): EmergencyType, SOS_CONFIG, ActiveIncidentsQueryInput, activeIncidentsQuerySchema, ResolveSOSInput, resolveSOSSchema, TriggerSOSInput, triggerSOSSchema

### Community 109 - "GREENRIDE.AI — FINAL MANUAL QA & SELF-HEALING REPORT"
Cohesion: 0.33
Nodes (5): 🎯 Feature Journey Audit Matrix, 🧪 Final Automated Regression Results, 🏆 Final QA Verdict, GREENRIDE.AI — FINAL MANUAL QA & SELF-HEALING REPORT, 📊 Summary Metrics

### Community 115 - "GREENRIDE.AI — E2E BROWSER QA REPORT"
Cohesion: 0.40
Nodes (4): 1. Scenario Execution Evidence, 2. Key UI Verification Highlights, 3. Verdict, GREENRIDE.AI — E2E BROWSER QA REPORT

### Community 116 - "ride.validation.ts"
Cohesion: 0.11
Nodes (16): MusicPreference, ANY, CLASSICAL, INDIE, NO_MUSIC, POP, ROCK, geoSearchFields (+8 more)

### Community 117 - "GREENRIDE.AI — BUG FIX LOG"
Cohesion: 0.50
Nodes (3): BUG-001: Intermediate Stop Route Matching Exclusion, BUG-002: Student Dashboard Blank Content Area, GREENRIDE.AI — BUG FIX LOG

### Community 118 - "RideJourneyTimeline.tsx"
Cohesion: 0.50
Nodes (3): JourneyStage, RideJourneyTimeline(), STAGES

### Community 121 - "GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES"
Cohesion: 0.50
Nodes (3): 1. Scope Boundaries (By Design for Local MVP), 2. Production Deployment Considerations, GREENRIDE.AI — REMAINING LIMITATIONS & SCOPE BOUNDARIES

### Community 124 - "RideBookingService"
Cohesion: 0.27
Nodes (3): assert(), runTests(), RideBookingService

### Community 128 - "verification.controller.ts"
Cohesion: 0.22
Nodes (10): StudentMasterController, VerificationController, authorizeRoles(), privateUploadDir, storage, upload, validateMagicBytes(), router (+2 more)

### Community 129 - "AdminService"
Cohesion: 0.27
Nodes (3): ICampusAnnouncement, IAuditLog, AdminService

### Community 130 - "navigation-menu.tsx"
Cohesion: 0.25
Nodes (8): NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport, @radix-ui/react-navigation-menu

### Community 131 - "User"
Cohesion: 0.08
Nodes (46): DEMO_EMAILS, logger, DriverProfile, driverProfileSchema, DriverStatus, OFFLINE, ON_TRIP, ONLINE (+38 more)

### Community 132 - "overrides"
Cohesion: 0.50
Nodes (4): overrides, brace-expansion, minimatch, tar

### Community 133 - "user.model.ts"
Cohesion: 0.09
Nodes (38): TRACKING_CONFIG, Booking, bookingSchema, BookingStatus, CANCELLED, COMPLETED, CONFIRMED, NO_SHOW (+30 more)

### Community 135 - "MfaService"
Cohesion: 0.36
Nodes (5): base32Decode(), base32Encode(), generateTOTP(), hashRecoveryCode(), MfaService

### Community 136 - "WeeklySchedule.tsx"
Cohesion: 0.29
Nodes (6): DAYS, DEFAULT_SCHEDULE, Slot, SlotKind, TONE, WeeklySchedule()

### Community 137 - "CaseStatus"
Cohesion: 0.40
Nodes (5): CaseStatus, DISMISSED, IN_PROGRESS, OPEN, RESOLVED

### Community 138 - "breadcrumb.tsx"
Cohesion: 0.22
Nodes (8): Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator(), @radix-ui/react-slot

### Community 139 - "Phase 6 Verification Report: Notifications and Product UX (2026-09-28)"
Cohesion: 0.22
Nodes (9): 1. Durable Notification Outbox Pipeline, 2. Deduplication Engine, 3. Anti-Leak Redaction Rule (Data Privacy), 4. User Notification Preferences Enforcement, 5. Actionable Notifications & Unread Counts, 6. User Settings & Tamper Resistance, 7. Instant Session Revocation (`tokenVersion`), Automated Test Evidence (+1 more)

### Community 140 - "Phase 5 Verification Report: Safety and Campus Operations (2026-09-28)"
Cohesion: 0.22
Nodes (9): 1. Granular Administrator Roles (RBAC Matrix), 2. Multi-Factor Authentication (RFC 6238 TOTP + Single-Use Recovery Codes), 3. Immediate Session Revocation & Account Controls, 4. Strictly Immutable Audit Logging, 5. Support Cases & Ticketing, 6. Campus Announcements with Audience Targeting, 7. Operational SOS State Machine, Automated Test Evidence (+1 more)

### Community 142 - "GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY"
Cohesion: 0.25
Nodes (8): 1. Executive Summary, 2. Canonical Phase Map & Final Implementation Status, 3. Key System Features & Technical Architecture, 4. Final Verdict, Geographic Leaflet Map Integration (Phase 6B), GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY, Real Backend Ledgers & Analytics (Phases 3D, 8, 9), Real-Time Socket.io Chat (Phase 6C)

### Community 143 - "Recovery verification — September 23, 2026"
Cohesion: 0.25
Nodes (8): Automated evidence, Browser evidence, Build Evidence, Changes in this continuation, Phase 1: Core Reliability & Security (VERIFIED & LOCKED), Phase 1 & Phase 2 Verification & Locking — September 27, 2026, Phase 2: Complete Ride Journey (VERIFIED & LOCKED), Recovery verification — September 23, 2026

### Community 144 - "AnnouncementAudience"
Cohesion: 0.50
Nodes (4): AnnouncementAudience, ALL, DRIVERS, STUDENTS

### Community 145 - "AnnouncementStatus"
Cohesion: 0.50
Nodes (4): AnnouncementStatus, ARCHIVED, DRAFT, PUBLISHED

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

### Community 150 - "calendar.tsx"
Cohesion: 0.67
Nodes (3): Calendar(), CalendarDayButton(), react-day-picker

### Community 151 - "avatar.tsx"
Cohesion: 0.40
Nodes (4): Avatar, AvatarFallback, AvatarImage, @radix-ui/react-avatar

### Community 152 - "radio-group.tsx"
Cohesion: 0.50
Nodes (3): RadioGroup, RadioGroupItem, @radix-ui/react-radio-group

### Community 153 - "scroll-area.tsx"
Cohesion: 0.50
Nodes (3): ScrollArea, ScrollBar, @radix-ui/react-scroll-area

## Knowledge Gaps
- **1059 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `css` (+1054 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1286 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `navigation-menu.tsx`, `react`, `driver._app.history.tsx`, `WeeklySchedule.tsx`, `@tanstack/react-router`, `breadcrumb.tsx`, `GreenRidemainV1/package.json`, `chart.tsx`, `sidebar.tsx`, `framer-motion`, `parts.tsx`, `toggle-group.tsx`, `calendar.tsx`, `BookingQueue.tsx`, `Landing.tsx`, `RideTimeline.tsx`, `avatar.tsx`, `command.tsx`, `radio-group.tsx`, `scroll-area.tsx`, `RegisterPage`, `RegisterStudent`, `RoleLayout.tsx`, `carousel.tsx`, `form.tsx`, `driver._app.manage.tsx`, `dropdown-menu.tsx`, `BookingStatusTimeline.tsx`, `lucide-react`, `RideJourneyTimeline.tsx`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `lucide-react` to `cn`, `navigation-menu.tsx`, `react`, `driver._app.history.tsx`, `@tanstack/react-router`, `WeeklySchedule.tsx`, `GreenRidemainV1/package.json`, `breadcrumb.tsx`, `sidebar.tsx`, `framer-motion`, `parts.tsx`, `apiRequest`, `calendar.tsx`, `BookingQueue.tsx`, `Landing.tsx`, `RideTimeline.tsx`, `command.tsx`, `radio-group.tsx`, `RideChat.tsx`, `AchievementUnlock.tsx`, `RoleLayout.tsx`, `carousel.tsx`, `driver._app.manage.tsx`, `dropdown-menu.tsx`, `ride-api.ts`, `BookingStatusTimeline.tsx`, `RideJourneyTimeline.tsx`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `GreenRidemainV1/package.json`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _1059 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `routeTree.gen.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.018518518518518517 - nodes in this community are weakly interconnected._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.04237867395762133 - nodes in this community are weakly interconnected._
- **Should `mongoose` be split into smaller, more focused modules?**
  _Cohesion score 0.0797872340425532 - nodes in this community are weakly interconnected._