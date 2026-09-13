# Graph Report - GreenRide-AI  (2026-09-13)

## Corpus Check
- 356 files · ~649,212 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2308 nodes · 5689 edges · 122 communities (99 shown, 19 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 62 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e75acd93`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- routeTree.gen.ts
- cn
- test-phase2-database.ts
- mongoose
- react
- dependencies
- driver._app.history.tsx
- FileRoutesByPath
- @tanstack/react-router
- auth.middleware.ts
- GreenRidemainV1/package.json
- sidebar.tsx
- driver._app.today.tsx
- test-smart-onboarding-suite.ts
- auth.routes.ts
- pdfImport.service.ts
- user.model.ts
- app.ts
- backend/package.json
- badge.tsx
- parts.tsx
- student._app.track.$id.tsx
- toggle-group.tsx
- Phase 3B — Passenger discovery and deterministic matching
- BookingQueue.tsx
- Landing.tsx
- command.tsx
- dependencies
- ride.model.ts
- 🌿 GreenRide AI - Backend API Documentation (Phase 1)
- chart.tsx
- student._app.notifications.tsx
- lucide-react
- components.json
- compilerOptions
- devDependencies
- greenride-roles.ts
- __root.tsx
- OcrService
- compilerOptions
- ride.validation.ts
- Phase 3C implementation report
- carousel.tsx
- GreenRidemainV1/src/server.ts
- sos.service.ts
- sos.validation.ts
- Phase 3A implementation report
- form.tsx
- RideService
- GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY
- runAllTests
- devDependencies
- scripts
- RoleLayout.tsx
- Skill Creation Process
- Phase-by-Phase Breakdown
- 🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform
- studentProfile.model.ts
- package_skill.py
- driver._app.manage.tsx
- Web Performance Audit
- achievement.model.ts
- RideExecutionService
- GreenPointReason
- ApiError
- pagination.tsx
- init_skill.py
- test-p0-fixes.ts
- student._app.carbon.tsx
- 2. Architecture & Key Systems Built
- admin._app.analytics.tsx
- VerificationLifecycleStatus
- breadcrumb.tsx
- .updateDriverLocation
- app.notifications.tsx
- AISearchOverlay.tsx
- student._app.green.tsx
- overrides
- BookingStatusTimeline.tsx
- admin._app.dashboard.tsx
- drawer.tsx
- view-users.ts
- navigation-menu.tsx
- admin._app.carbon.tsx
- app.tsx
- index.tsx
- runAllTests
- admin.tsx
- admin.index.tsx
- driver.tsx
- driver.index.tsx
- student.tsx
- student.index.tsx
- RegisterPage
- scripts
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
- driver._app.green.tsx
- run
- Routes
- with-test-replica.mjs
- rules/graphify.md
- workflows/graphify.md
- RideJourneyTimeline.tsx
- radio-group.tsx
- scroll-area.tsx
- RideTimeline.tsx
- OtpPage
- DropZone

## God Nodes (most connected - your core abstractions)
1. `cn()` - 262 edges
2. `lucide-react` - 121 edges
3. `react` - 103 edges
4. `@tanstack/react-router` - 98 edges
5. `FileRoutesByPath` - 86 edges
6. `Button` - 78 edges
7. `ApiError` - 74 edges
8. `framer-motion` - 65 edges
9. `Badge()` - 60 edges
10. `mongoose` - 59 edges

## Surprising Connections (you probably didn't know these)
- `NavSection()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/app/AppLayout.tsx → GreenRidemainV1/src/lib/utils.ts
- `GlowOrb()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/premium/GlassCard.tsx → GreenRidemainV1/src/lib/utils.ts
- `BookingQueue()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/BookingQueue.tsx → GreenRidemainV1/src/lib/utils.ts
- `act()` --calls--> `apiRequest()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/BookingWorkspace.tsx → GreenRidemainV1/src/lib/ride-api.ts
- `RideJourneyTimeline()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/RideJourneyTimeline.tsx → GreenRidemainV1/src/lib/utils.ts

## Import Cycles
- None detected.

## Communities (122 total, 19 thin omitted)

### Community 0 - "routeTree.gen.ts"
Cohesion: 0.02
Nodes (104): AdminAppAnalyticsRoute, AdminAppAnnouncementsRoute, AdminAppCarbonRoute, AdminAppDashboardRoute, AdminAppDriversRoute, AdminAppHeatmapRoute, AdminAppReportsRoute, AdminAppRoute (+96 more)

### Community 1 - "cn"
Cohesion: 0.05
Nodes (62): BottomActionSheet(), NavSection(), Avatar, AvatarFallback, AvatarImage, Calendar(), CalendarDayButton(), Card (+54 more)

### Community 2 - "test-phase2-database.ts"
Cohesion: 0.07
Nodes (47): connectDB(), colors, format, levels, logger, transports, DriverStatus, OFFLINE (+39 more)

### Community 3 - "mongoose"
Cohesion: 0.08
Nodes (20): divA, divB, divC, divD, divE, INotification, Notification, notificationSchema (+12 more)

### Community 4 - "react"
Cohesion: 0.08
Nodes (37): AuthShell(), StepShell(), SocialAuth(), Button, Checkbox, Input, Label, labelVariants (+29 more)

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (54): dependencies, class-variance-authority, clsx, cmdk, date-fns, embla-carousel-react, framer-motion, @hookform/resolvers (+46 more)

### Community 6 - "driver._app.history.tsx"
Cohesion: 0.05
Nodes (38): RequestItem, VehicleCard(), VehicleItem, Props, RideReplay(), fadeIn, fadeUp, scaleIn (+30 more)

### Community 7 - "FileRoutesByPath"
Cohesion: 0.04
Nodes (45): Route, Route, Route, Route, Route, Route, Route, Route (+37 more)

### Community 8 - "@tanstack/react-router"
Cohesion: 0.09
Nodes (18): InfoCard(), SectionPage(), Textarea, ANN, STATUS_STYLE, DROPS, generateGrid(), HeatmapPage() (+10 more)

### Community 9 - "auth.middleware.ts"
Cohesion: 0.17
Nodes (19): RideController, RideTrackingController, SosController, VerificationController, authenticate, AuthenticatedRequest, requireVerifiedDriver, authorizeRoles() (+11 more)

### Community 10 - "GreenRidemainV1/package.json"
Cohesion: 0.04
Nodes (47): @types/node, typescript, zod, name, private, sideEffects, type, HoverCardContent (+39 more)

### Community 11 - "sidebar.tsx"
Cohesion: 0.07
Nodes (33): Separator, Sidebar, SidebarContent, SidebarContext, SidebarContextProps, SidebarFooter, SidebarGroup, SidebarGroupAction (+25 more)

### Community 12 - "driver._app.today.tsx"
Cohesion: 0.08
Nodes (30): CARBON, CarbonSavedChart(), COLORS, EARNINGS, EarningsAreaChart(), MIX, PASSENGERS, PassengersLineChart() (+22 more)

### Community 13 - "test-smart-onboarding-suite.ts"
Cohesion: 0.09
Nodes (23): env, envSchema, IUser, apply, active, blocked, run(), suspended (+15 more)

### Community 14 - "auth.routes.ts"
Cohesion: 0.23
Nodes (11): AuthController, authRateLimiter, router, forgotPasswordSchema, loginSchema, registerDriverSchema, registerStudentSchema, resendOtpSchema (+3 more)

### Community 15 - "pdfImport.service.ts"
Cohesion: 0.07
Nodes (25): dumpPdfMaster(), inspect(), pdf, inspectPdfRaw(), pdf, require, require, ALL_LJ_STUDENTS (+17 more)

### Community 16 - "user.model.ts"
Cohesion: 0.08
Nodes (57): DEMO_EMAILS, app, BOARDING_CONFIG, SUSTAINABILITY_CONFIG, TRACKING_CONFIG, Booking, bookingSchema, BookingStatus (+49 more)

### Community 17 - "app.ts"
Cohesion: 0.14
Nodes (14): DriverVerificationController, StudentMasterController, errorHandler(), storage, upload, uploadDir, authRoutes, multiDocUpload (+6 more)

### Community 18 - "backend/package.json"
Cohesion: 0.07
Nodes (26): author, description, @types/node, typescript, zod, keywords, license, main (+18 more)

### Community 19 - "badge.tsx"
Cohesion: 0.06
Nodes (41): VerificationItem, VerificationList(), CURVE, DemandPrediction(), HEAT, ALERTS, FraudAlert(), POINTS (+33 more)

### Community 20 - "parts.tsx"
Cohesion: 0.07
Nodes (20): Bars(), PageHeader(), Sparkline(), StatCard(), Progress, LEADERS, pending, Route (+12 more)

### Community 21 - "student._app.track.$id.tsx"
Cohesion: 0.09
Nodes (25): shimmer, SkeletonMap(), RequestSeatPanel(), submit(), SmartRouteMap(), ToasterProps, acknowledgeSOSIncident(), getActiveSOSIncidents() (+17 more)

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
Cohesion: 0.10
Nodes (18): Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut() (+10 more)

### Community 27 - "dependencies"
Cohesion: 0.10
Nodes (20): dependencies, bcrypt, cloudinary, cookie-parser, cors, csv-parser, dotenv, express (+12 more)

### Community 28 - "ride.model.ts"
Cohesion: 0.05
Nodes (43): CampusEvent, campusEventSchema, geoPointSchema, ICampusEvent, locationSchema, Chat, chatSchema, geoPointSchema (+35 more)

### Community 29 - "🌿 GreenRide AI - Backend API Documentation (Phase 1)"
Cohesion: 0.07
Nodes (29): 1. Student Registration, 1. Tech Stack & Dependencies, 2. Driver Registration, 2. Project Architecture & Folder Structure, 3. Environment Configuration (`.env`), 3. User Login, 4. Database Schema (MongoDB / Mongoose), 4. Verify OTP (+21 more)

### Community 30 - "chart.tsx"
Cohesion: 0.23
Nodes (10): ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartTooltipContent, getPayloadConfigFromPayload(), THEMES (+2 more)

### Community 31 - "student._app.notifications.tsx"
Cohesion: 0.11
Nodes (10): EmptyMessages(), EmptyNotifications(), ICONS, Notif, NType, Route, SEED, Tone (+2 more)

### Community 32 - "lucide-react"
Cohesion: 0.12
Nodes (20): buildSvg(), escapeXml(), GreenCertificate(), LiveMap(), Props, Props, Props, CONFIG (+12 more)

### Community 33 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 34 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+10 more)

### Community 35 - "devDependencies"
Cohesion: 0.11
Nodes (18): devDependencies, eslint, eslint-config-prettier, @eslint/js, eslint-plugin-prettier, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals (+10 more)

### Community 36 - "greenride-roles.ts"
Cohesion: 0.14
Nodes (15): QuickActions(), ICONS, RoleSelect(), ADMIN_ACCOUNT, ADMIN_INSIGHTS, ADMIN_MAIN, DRIVER_ACCOUNT, DRIVER_INSIGHTS (+7 more)

### Community 37 - "__root.tsx"
Cohesion: 0.12
Nodes (12): LovableErrorOptions, LovableEvents, reportLovableError(), Window, getRouter(), ErrorComponent(), Route, FileRoutesById (+4 more)

### Community 38 - "OcrService"
Cohesion: 0.16
Nodes (4): CloudinaryService, OcrService, VerificationService, cloudinary

### Community 39 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, declaration, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir (+8 more)

### Community 40 - "ride.validation.ts"
Cohesion: 0.07
Nodes (25): MusicPreference, ANY, CLASSICAL, INDIE, NO_MUSIC, POP, ROCK, RideType (+17 more)

### Community 41 - "Phase 3C implementation report"
Cohesion: 0.10
Nodes (19): 10. API routes, 11. Frontend changes, 12. Notification behavior, 13. Files changed, 14. Test results, 15. Concurrency test results, 16. Regression results, 17. Remaining limitations (+11 more)

### Community 42 - "carousel.tsx"
Cohesion: 0.17
Nodes (14): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+6 more)

### Community 43 - "GreenRidemainV1/src/server.ts"
Cohesion: 0.23
Nodes (9): consumeLastCapturedError(), renderErrorPage(), fetch(), getServerEntry(), isH3SwallowedErrorBody(), normalizeCatastrophicSsrResponse(), ServerEntry, errorMiddleware (+1 more)

### Community 44 - "sos.service.ts"
Cohesion: 0.10
Nodes (22): NotificationPriority, HIGH, LOW, MEDIUM, URGENT, ActorRole, emergencyContactInfoSchema, EmergencyStatus (+14 more)

### Community 45 - "sos.validation.ts"
Cohesion: 0.25
Nodes (7): EmergencyType, SOS_CONFIG, ActiveIncidentsQueryInput, activeIncidentsQuerySchema, ResolveSOSInput, resolveSOSSchema, triggerSOSSchema

### Community 46 - "Phase 3A implementation report"
Cohesion: 0.11
Nodes (17): 10. Files changed, 11. Phase 3A test results, 12. Regression and build results, 13. Known limitations, 14. Deferred to Phase 3B, 15. Before vs after, 1. Existing functionality discovered, 2. Problems found (+9 more)

### Community 47 - "form.tsx"
Cohesion: 0.19
Nodes (12): FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext, FormItemContextValue, FormLabel (+4 more)

### Community 48 - "RideService"
Cohesion: 0.16
Nodes (8): IRide, runPhase3AQA(), main(), request(), RideService, CreateRideInput, SearchRideQuery, UpdateRideInput

### Community 49 - "GREENRIDE.AI — CANONICAL MASTER PROJECT STATUS & FEATURE INVENTORY"
Cohesion: 0.06
Nodes (30): 10. Test Suite Inventory, 11. Phase 6B Reality Check, 12. Deployment Readiness Audit, 13. Prioritized Backlog, 1. Executive Summary, 2. Canonical Phase Map & Consolidation History, 3. End-to-End User Journey Audit, 4. Frontend Route Classification (+22 more)

### Community 50 - "runAllTests"
Cohesion: 0.33
Nodes (5): runAllTests(), apiRequest(), createUser(), createVerifiedDriver(), test()

### Community 51 - "devDependencies"
Cohesion: 0.17
Nodes (12): devDependencies, nodemon, ts-node, tsx, @types/bcrypt, @types/cookie-parser, @types/cors, @types/express (+4 more)

### Community 52 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, clear:users, dev, graph:3d, lint, migrate:active-passengers, seed:students (+13 more)

### Community 53 - "RoleLayout.tsx"
Cohesion: 0.12
Nodes (8): NavSection(), RoleLayout(), NavItem, RIDES, SIDEBAR_ACCOUNT, SIDEBAR_INSIGHTS, SIDEBAR_MAIN, Route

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
Cohesion: 0.06
Nodes (61): RideEditor(), submit(), validate(), BookingView, BookingWorkspace(), act(), handleCancelPassengerBooking(), handleRatingSubmit() (+53 more)

### Community 60 - "Web Performance Audit"
Cohesion: 0.11
Nodes (17): Compression & Minification, Detect Framework & Bundler, FIRST: Verify MCP Tools Available, Key Guidelines, Output Format, Phase 1: Performance Trace, Phase 2: Core Web Vitals Analysis, Phase 3: Network Analysis (+9 more)

### Community 61 - "achievement.model.ts"
Cohesion: 0.22
Nodes (8): Achievement, AchievementCategory, COMMUNITY_CHAMPION, ECO_WARRIOR, FREQUENT_RIDER, TOP_DRIVER, achievementSchema, IAchievement

### Community 62 - "RideExecutionService"
Cohesion: 0.20
Nodes (7): validateBoardingConfig(), IBooking, runPhase3DTests(), setupTestData(), runFinalVerificationSuite(), setupFixtures(), RideExecutionService

### Community 63 - "GreenPointReason"
Cohesion: 0.40
Nodes (5): GreenPointReason, ACHIEVEMENT_UNLOCKED, REDEEMED_REWARD, REFERRAL, RIDE_COMPLETED

### Community 64 - "ApiError"
Cohesion: 0.32
Nodes (3): authorize(), RideBookingService, ApiError

### Community 65 - "pagination.tsx"
Cohesion: 0.20
Nodes (9): ButtonProps, Pagination(), PaginationContent, PaginationEllipsis(), PaginationItem, PaginationLink(), PaginationLinkProps, PaginationNext() (+1 more)

### Community 66 - "init_skill.py"
Cohesion: 0.32
Nodes (7): init_skill(), main(), # TODO: Add actual script logic here, Convert hyphenated skill name to Title Case for display., Initialize a new skill directory with template SKILL.md. Args: skill_name: Name…, Skill Initializer - Creates a new skill from template Usage: init_skill.py…, title_case_skill_name()

### Community 67 - "test-p0-fixes.ts"
Cohesion: 0.14
Nodes (11): active1, active2, active3, DriverRide, extracted1, extracted2, extracted3, MyRidesResponse (+3 more)

### Community 68 - "student._app.carbon.tsx"
Cohesion: 0.19
Nodes (9): AIMatchScore(), REASONS, PremiumAreaChart(), PremiumBarChart(), PremiumLineChart(), PremiumRadial(), MONTHLY, Route (+1 more)

### Community 69 - "2. Architecture & Key Systems Built"
Cohesion: 0.12
Nodes (15): 1. Executive Summary, 2. Architecture & Key Systems Built, 3. End-to-End Authentication & Route Guarding Audit, 4. Verification & Audit Test Results, 5. Summary of Deliverables, A. Ground-Truth Master Attendance Ingestion System, A. Required Backend User Schema Fields, B. Multi-Orientation & Mirroring OCR Engine (+7 more)

### Community 70 - "admin._app.analytics.tsx"
Cohesion: 0.17
Nodes (12): AnalyticsPage(), CARBON, GROWTH, PEAK, Range, rangeData(), RIDE_TREND_1Y, RIDE_TREND_30 (+4 more)

### Community 71 - "VerificationLifecycleStatus"
Cohesion: 0.18
Nodes (11): VerificationLifecycleStatus, DETAILS_CONFIRMATION, DOCUMENT_VERIFICATION_FAILED, LICENSE_EXPIRED, MANUAL_REVIEW, OCR_PROCESSING, PENDING_DOCUMENTS, REJECTED (+3 more)

### Community 72 - "breadcrumb.tsx"
Cohesion: 0.22
Nodes (8): Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator(), @radix-ui/react-slot

### Community 73 - ".updateDriverLocation"
Cohesion: 0.29
Nodes (4): calculateHaversineDistanceKm(), RideTrackingService, UpdateLocationInput, updateLocationSchema

### Community 74 - "app.notifications.tsx"
Cohesion: 0.40
Nodes (3): groups, Route, toneMap

### Community 76 - "student._app.green.tsx"
Cohesion: 0.21
Nodes (9): Achievement, AchievementGrid(), ACHIEVEMENTS, AchievementUnlockModal(), GROWTH, MONTHLY, Route, SPLIT (+1 more)

### Community 77 - "overrides"
Cohesion: 0.50
Nodes (4): overrides, brace-expansion, minimatch, tar

### Community 78 - "BookingStatusTimeline.tsx"
Cohesion: 0.40
Nodes (4): BookingStatus, BookingStatusTimeline(), Step, STEPS

### Community 79 - "admin._app.dashboard.tsx"
Cohesion: 0.25
Nodes (7): AdminStatTile(), AnimatedCounter(), PremiumDonut(), MIX, RIDE_TREND, Route, WEEKDAY

### Community 80 - "drawer.tsx"
Cohesion: 0.22
Nodes (7): DrawerContent, DrawerDescription, DrawerFooter(), DrawerHeader(), DrawerOverlay, DrawerTitle, vaul

### Community 82 - "navigation-menu.tsx"
Cohesion: 0.25
Nodes (8): NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport, @radix-ui/react-navigation-menu

### Community 83 - "admin._app.carbon.tsx"
Cohesion: 0.25
Nodes (7): avg, CO2, DATA, MONTHS, peak, Route, total

### Community 86 - "runAllTests"
Cohesion: 0.33
Nodes (5): runAllTests(), apiRequest(), createUser(), createVerifiedDriver(), test()

### Community 95 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, build:dev, dev, format, lint, preview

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

### Community 108 - "driver._app.green.tsx"
Cohesion: 0.33
Nodes (5): avg, CO2_DATA, peak, Route, total

### Community 109 - "run"
Cohesion: 0.67
Nodes (4): run(), driver(), http(), user()

### Community 115 - "RideJourneyTimeline.tsx"
Cohesion: 0.50
Nodes (3): JourneyStage, RideJourneyTimeline(), STAGES

### Community 116 - "radio-group.tsx"
Cohesion: 0.50
Nodes (3): RadioGroup, RadioGroupItem, @radix-ui/react-radio-group

### Community 117 - "scroll-area.tsx"
Cohesion: 0.50
Nodes (3): ScrollArea, ScrollBar, @radix-ui/react-scroll-area

## Knowledge Gaps
- **925 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `css` (+920 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1123 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `react`, `driver._app.history.tsx`, `@tanstack/react-router`, `GreenRidemainV1/package.json`, `sidebar.tsx`, `driver._app.today.tsx`, `badge.tsx`, `parts.tsx`, `toggle-group.tsx`, `BookingQueue.tsx`, `Landing.tsx`, `command.tsx`, `chart.tsx`, `lucide-react`, `greenride-roles.ts`, `carousel.tsx`, `form.tsx`, `RoleLayout.tsx`, `driver._app.manage.tsx`, `pagination.tsx`, `breadcrumb.tsx`, `BookingStatusTimeline.tsx`, `admin._app.dashboard.tsx`, `drawer.tsx`, `navigation-menu.tsx`, `RegisterPage`, `RideJourneyTimeline.tsx`, `radio-group.tsx`, `scroll-area.tsx`, `RideTimeline.tsx`, `DropZone`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `lucide-react` to `cn`, `react`, `driver._app.history.tsx`, `@tanstack/react-router`, `GreenRidemainV1/package.json`, `sidebar.tsx`, `driver._app.today.tsx`, `badge.tsx`, `parts.tsx`, `student._app.track.$id.tsx`, `BookingQueue.tsx`, `Landing.tsx`, `command.tsx`, `student._app.notifications.tsx`, `greenride-roles.ts`, `carousel.tsx`, `RoleLayout.tsx`, `driver._app.manage.tsx`, `pagination.tsx`, `student._app.carbon.tsx`, `admin._app.analytics.tsx`, `breadcrumb.tsx`, `app.notifications.tsx`, `AISearchOverlay.tsx`, `student._app.green.tsx`, `BookingStatusTimeline.tsx`, `admin._app.dashboard.tsx`, `navigation-menu.tsx`, `admin._app.carbon.tsx`, `driver._app.green.tsx`, `RideJourneyTimeline.tsx`, `radio-group.tsx`, `RideTimeline.tsx`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `GreenRidemainV1/package.json`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _925 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `routeTree.gen.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.01904761904761905 - nodes in this community are weakly interconnected._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.045168456127360236 - nodes in this community are weakly interconnected._
- **Should `test-phase2-database.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0703962703962704 - nodes in this community are weakly interconnected._