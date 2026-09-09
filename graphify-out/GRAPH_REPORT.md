# Graph Report - GreenRide-AI  (2026-09-09)

## Corpus Check
- 313 files · ~605,508 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1991 nodes · 4623 edges · 120 communities (97 shown, 21 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 60 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `134ea3cb`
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
- driverVerification.controller.ts
- GreenRidemainV1/package.json
- sidebar.tsx
- ApiError
- logger.ts
- test-smart-onboarding-suite.ts
- pdfImport.service.ts
- avatar.tsx
- user.model.ts
- backend/package.json
- driver._app.dashboard.tsx
- greenride-data.ts
- alert-dialog.tsx
- toggle-group.tsx
- GlassCard.tsx
- student._app.ride.$id.tsx
- Landing.tsx
- command.tsx
- dependencies
- ride.model.ts
- 🌿 GreenRide AI - Backend API Documentation (Phase 1)
- driver._app.analytics.tsx
- student._app.notifications.tsx
- framer-motion
- components.json
- compilerOptions
- devDependencies
- greenride-roles.ts
- __root.tsx
- OcrService
- compilerOptions
- student._app.green.tsx
- student._app.carbon.tsx
- carousel.tsx
- GreenRidemainV1/src/server.ts
- ride.validation.ts
- sos.model.ts
- driver._app.offer.tsx
- form.tsx
- RideService
- lucide-react
- admin._app.analytics.tsx
- devDependencies
- scripts
- admin._app.dashboard.tsx
- Skill Creation Process
- Phase-by-Phase Breakdown
- 🌿 GreenRide.AI — Smart Campus Electric Mobility & AI Verification Platform
- studentProfile.model.ts
- package_skill.py
- pdf-parse
- Web Performance Audit
- achievement.model.ts
- booking.model.ts
- greenPoints.model.ts
- breadcrumb.tsx
- menubar.tsx
- init_skill.py
- RideStatus
- admin._app.carbon.tsx
- 2. Architecture & Key Systems Built
- chat.model.ts
- MusicPreference
- scripts
- verification.service.ts
- student._app.leaderboard.tsx
- RequestStatus
- driver._app.green.tsx
- app.notifications.tsx
- inspect-pdf-raw.ts
- overrides
- dropdown-menu.tsx
- view-users.ts
- navigation-menu.tsx
- Skeletons.tsx
- app.tsx
- index.tsx
- RegisterPage
- admin.tsx
- admin.index.tsx
- driver.tsx
- driver.index.tsx
- student.tsx
- student.index.tsx
- admin._app.tsx
- eslint.config.js
- GreenRide AI — Frontend Audit & Polish Summary
- Autonomous Execution & Decision Protocol
- Project Brain Skill
- Ralph Loop (Self-Healing Loop)
- RideVisibility
- Welcome to your Lovable project
- Code Quality & Verification Standards
- GSD Workflow Skill
- Output Patterns
- Workflow Patterns
- file.md
- resizable.tsx
- scroll-area.tsx
- sonner
- Routes
- OtpPage
- rules/graphify.md
- workflows/graphify.md
- @radix-ui/react-aspect-ratio
- @radix-ui/react-collapsible
- DropZone
- RegisterStudent
- @lovable.dev/vite-tanstack-config

## God Nodes (most connected - your core abstractions)
1. `cn()` - 262 edges
2. `lucide-react` - 125 edges
3. `react` - 100 edges
4. `@tanstack/react-router` - 95 edges
5. `FileRoutesByPath` - 86 edges
6. `Button` - 78 edges
7. `framer-motion` - 70 edges
8. `Badge()` - 63 edges
9. `mongoose` - 45 edges
10. `SectionPage()` - 40 edges

## Surprising Connections (you probably didn't know these)
- `GlowOrb()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/premium/GlassCard.tsx → GreenRidemainV1/src/lib/utils.ts
- `RoleSelect()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/role/RoleSelect.tsx → GreenRidemainV1/src/lib/utils.ts
- `DriverDashboard()` --calls--> `stagger()`  [EXTRACTED]
  GreenRidemainV1/src/routes/driver._app.dashboard.tsx → GreenRidemainV1/src/components/student/motion.tsx
- `OfferRide()` --calls--> `stagger()`  [EXTRACTED]
  GreenRidemainV1/src/routes/driver._app.offer.tsx → GreenRidemainV1/src/components/student/motion.tsx
- `TodayPage()` --calls--> `stagger()`  [EXTRACTED]
  GreenRidemainV1/src/routes/driver._app.today.tsx → GreenRidemainV1/src/components/student/motion.tsx

## Import Cycles
- None detected.

## Communities (120 total, 21 thin omitted)

### Community 0 - "routeTree.gen.ts"
Cohesion: 0.02
Nodes (104): AdminAppAnalyticsRoute, AdminAppAnnouncementsRoute, AdminAppCarbonRoute, AdminAppDashboardRoute, AdminAppDriversRoute, AdminAppHeatmapRoute, AdminAppReportsRoute, AdminAppRoute (+96 more)

### Community 1 - "cn"
Cohesion: 0.05
Nodes (51): NavSection(), BottomActionSheet(), RideTimeline(), TimelineStep, NavSection(), InfoCard(), Card, CardContent (+43 more)

### Community 2 - "test-phase2-database.ts"
Cohesion: 0.06
Nodes (57): DEMO_EMAILS, connectDB(), DriverProfile, driverProfileSchema, DriverStatus, OFFLINE, ON_TRIP, ONLINE (+49 more)

### Community 3 - "mongoose"
Cohesion: 0.08
Nodes (17): divA, divB, divC, divD, divE, CarbonSaving, carbonSavingSchema, ICarbonSaving (+9 more)

### Community 4 - "react"
Cohesion: 0.08
Nodes (29): AuthShell(), StepShell(), SocialAuth(), Button, Checkbox, Input, Label, labelVariants (+21 more)

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (54): dependencies, class-variance-authority, clsx, cmdk, date-fns, embla-carousel-react, framer-motion, @hookform/resolvers (+46 more)

### Community 6 - "driver._app.history.tsx"
Cohesion: 0.07
Nodes (38): RequestCard(), RequestItem, VehicleCard(), VehicleItem, fadeIn, fadeUp, scaleIn, stagger() (+30 more)

### Community 7 - "FileRoutesByPath"
Cohesion: 0.04
Nodes (57): Route, Route, Route, Route, Route, Route, Route, Route (+49 more)

### Community 8 - "@tanstack/react-router"
Cohesion: 0.07
Nodes (30): VerificationItem, VerificationList(), CampusEvents(), Event, EVENTS, ANN, CHAT, RouteCommunity() (+22 more)

### Community 9 - "driverVerification.controller.ts"
Cohesion: 0.14
Nodes (23): DriverVerificationController, RideController, StudentMasterController, VerificationController, authenticate, AuthenticatedRequest, requireVerifiedDriver, authorizeRoles() (+15 more)

### Community 10 - "GreenRidemainV1/package.json"
Cohesion: 0.06
Nodes (33): @types/node, typescript, zod, name, private, sideEffects, type, clsx (+25 more)

### Community 11 - "sidebar.tsx"
Cohesion: 0.07
Nodes (31): Separator, Sidebar, SidebarContent, SidebarContext, SidebarContextProps, SidebarFooter, SidebarGroup, SidebarGroupAction (+23 more)

### Community 12 - "ApiError"
Cohesion: 0.13
Nodes (16): authorize(), IUser, active, blocked, run(), suspended, unverified, runSecurityAudit() (+8 more)

### Community 13 - "logger.ts"
Cohesion: 0.12
Nodes (19): app, env, envSchema, colors, format, levels, logger, transports (+11 more)

### Community 14 - "test-smart-onboarding-suite.ts"
Cohesion: 0.22
Nodes (12): AuthController, authRateLimiter, authRoutes, router, forgotPasswordSchema, loginSchema, registerDriverSchema, registerStudentSchema (+4 more)

### Community 15 - "pdfImport.service.ts"
Cohesion: 0.12
Nodes (15): dumpPdfMaster(), ALL_LJ_STUDENTS, demoCustom, divA, divB, divC, divD, divE (+7 more)

### Community 16 - "avatar.tsx"
Cohesion: 0.40
Nodes (4): Avatar, AvatarFallback, AvatarImage, @radix-ui/react-avatar

### Community 17 - "user.model.ts"
Cohesion: 0.08
Nodes (24): INotification, Notification, NotificationPriority, HIGH, LOW, MEDIUM, URGENT, notificationSchema (+16 more)

### Community 18 - "backend/package.json"
Cohesion: 0.08
Nodes (25): author, description, @types/node, typescript, zod, keywords, license, main (+17 more)

### Community 19 - "driver._app.dashboard.tsx"
Cohesion: 0.12
Nodes (16): LiveMap(), RouteStop, RouteTimeline(), SeatOccupancy(), DAYS, DEFAULT_SCHEDULE, Slot, SlotKind (+8 more)

### Community 20 - "greenride-data.ts"
Cohesion: 0.08
Nodes (15): Bars(), PageHeader(), Sparkline(), StatCard(), LEADERS, NavItem, SIDEBAR_ACCOUNT, SIDEBAR_INSIGHTS (+7 more)

### Community 21 - "alert-dialog.tsx"
Cohesion: 0.10
Nodes (21): AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter(), AlertDialogHeader(), AlertDialogOverlay, AlertDialogTitle (+13 more)

### Community 22 - "toggle-group.tsx"
Cohesion: 0.18
Nodes (12): Alert, AlertDescription, AlertTitle, alertVariants, ToggleGroup, ToggleGroupContext, ToggleGroupItem, Toggle (+4 more)

### Community 23 - "GlassCard.tsx"
Cohesion: 0.22
Nodes (9): ALERTS, FraudAlert(), POINTS, SmartPickup(), GlassCard(), GlowOrb(), buildSvg(), escapeXml() (+1 more)

### Community 24 - "student._app.ride.$id.tsx"
Cohesion: 0.11
Nodes (13): Attempt, BookingQueue(), DEFAULT_QUEUE, Phase, JourneyStage, RideJourneyTimeline(), STAGES, BookingStatus (+5 more)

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
Cohesion: 0.12
Nodes (18): CampusEvent, campusEventSchema, geoPointSchema, ICampusEvent, locationSchema, geoPointSchema, IGeoPoint, IIntermediateStop (+10 more)

### Community 29 - "🌿 GreenRide AI - Backend API Documentation (Phase 1)"
Cohesion: 0.07
Nodes (29): 1. Student Registration, 1. Tech Stack & Dependencies, 2. Driver Registration, 2. Project Architecture & Folder Structure, 3. Environment Configuration (`.env`), 3. User Login, 4. Database Schema (MongoDB / Mongoose), 4. Verify OTP (+21 more)

### Community 30 - "driver._app.analytics.tsx"
Cohesion: 0.07
Nodes (28): CARBON, CarbonSavedChart(), COLORS, EARNINGS, EarningsAreaChart(), MIX, PASSENGERS, PassengersLineChart() (+20 more)

### Community 31 - "student._app.notifications.tsx"
Cohesion: 0.08
Nodes (14): EmptyMessages(), EmptyNotifications(), INITIAL, Msg, Route, THREADS, ICONS, Notif (+6 more)

### Community 32 - "framer-motion"
Cohesion: 0.10
Nodes (18): LiveMap(), Props, AISearchOverlay(), LINES, Props, Props, SmartRouteMap(), CONFIG (+10 more)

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

### Community 39 - "compilerOptions"
Cohesion: 0.12
Nodes (16): compilerOptions, declaration, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir (+8 more)

### Community 40 - "student._app.green.tsx"
Cohesion: 0.21
Nodes (9): Achievement, AchievementGrid(), ACHIEVEMENTS, AchievementUnlockModal(), GROWTH, MONTHLY, Route, SPLIT (+1 more)

### Community 41 - "student._app.carbon.tsx"
Cohesion: 0.22
Nodes (7): PremiumBarChart(), PremiumDonut(), PremiumLineChart(), PremiumRadial(), MONTHLY, Route, WEEKLY

### Community 42 - "carousel.tsx"
Cohesion: 0.17
Nodes (14): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+6 more)

### Community 43 - "GreenRidemainV1/src/server.ts"
Cohesion: 0.23
Nodes (9): consumeLastCapturedError(), renderErrorPage(), fetch(), getServerEntry(), isH3SwallowedErrorBody(), normalizeCatastrophicSsrResponse(), ServerEntry, errorMiddleware (+1 more)

### Community 44 - "ride.validation.ts"
Cohesion: 0.14
Nodes (13): RideType, CAMPUS_SHUTTLE, INSTANT, SCHEDULED, CreateRideInput, createRideSchema, geoPointSchema, intermediateStopSchema (+5 more)

### Community 45 - "sos.model.ts"
Cohesion: 0.15
Nodes (12): emergencyContactInfoSchema, EmergencyStatus, ACKNOWLEDGED, FALSE_ALARM, RESOLVED, RESOLVING, TRIGGERED, geoPointSchema (+4 more)

### Community 46 - "driver._app.offer.tsx"
Cohesion: 0.15
Nodes (7): Props, RideReplay(), Slider, DAYS, OfferRide(), VEHICLES, @radix-ui/react-slider

### Community 47 - "form.tsx"
Cohesion: 0.19
Nodes (12): FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext, FormItemContextValue, FormLabel (+4 more)

### Community 48 - "RideService"
Cohesion: 0.33
Nodes (3): IRide, runPhase3AQA(), RideService

### Community 49 - "lucide-react"
Cohesion: 0.13
Nodes (16): AIMatchScore(), greeting(), SmartRecommendation(), Metric, METRICS, TrustScoreCard(), WeatherCard(), Progress (+8 more)

### Community 50 - "admin._app.analytics.tsx"
Cohesion: 0.17
Nodes (12): AnalyticsPage(), CARBON, GROWTH, PEAK, Range, rangeData(), RIDE_TREND_1Y, RIDE_TREND_30 (+4 more)

### Community 51 - "devDependencies"
Cohesion: 0.17
Nodes (12): devDependencies, nodemon, ts-node, tsx, @types/bcrypt, @types/cookie-parser, @types/cors, @types/express (+4 more)

### Community 52 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, build, clear:users, dev, lint, migrate:active-passengers, seed:students, start (+4 more)

### Community 53 - "admin._app.dashboard.tsx"
Cohesion: 0.24
Nodes (7): AdminStatTile(), REASONS, AnimatedCounter(), MIX, RIDE_TREND, Route, WEEKDAY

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

### Community 59 - "pdf-parse"
Cohesion: 0.28
Nodes (7): inspect(), pdf, require, pdf, require, testPdfParse(), pdf-parse

### Community 60 - "Web Performance Audit"
Cohesion: 0.11
Nodes (17): Compression & Minification, Detect Framework & Bundler, FIRST: Verify MCP Tools Available, Key Guidelines, Output Format, Phase 1: Performance Trace, Phase 2: Core Web Vitals Analysis, Phase 3: Network Analysis (+9 more)

### Community 61 - "achievement.model.ts"
Cohesion: 0.22
Nodes (8): Achievement, AchievementCategory, COMMUNITY_CHAMPION, ECO_WARRIOR, FREQUENT_RIDER, TOP_DRIVER, achievementSchema, IAchievement

### Community 62 - "booking.model.ts"
Cohesion: 0.22
Nodes (8): Booking, bookingSchema, BookingStatus, CANCELLED, COMPLETED, CONFIRMED, ONGOING, IBooking

### Community 63 - "greenPoints.model.ts"
Cohesion: 0.22
Nodes (8): GreenPointReason, ACHIEVEMENT_UNLOCKED, REDEEMED_REWARD, REFERRAL, RIDE_COMPLETED, GreenPoints, greenPointsSchema, IGreenPoints

### Community 64 - "breadcrumb.tsx"
Cohesion: 0.22
Nodes (8): Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator(), @radix-ui/react-slot

### Community 65 - "menubar.tsx"
Cohesion: 0.11
Nodes (12): Menubar, MenubarCheckboxItem, MenubarContent, MenubarItem, MenubarLabel, MenubarRadioItem, MenubarSeparator, MenubarShortcut() (+4 more)

### Community 66 - "init_skill.py"
Cohesion: 0.32
Nodes (7): init_skill(), main(), # TODO: Add actual script logic here, Convert hyphenated skill name to Title Case for display., Initialize a new skill directory with template SKILL.md. Args: skill_name: Name…, Skill Initializer - Creates a new skill from template Usage: init_skill.py…, title_case_skill_name()

### Community 67 - "RideStatus"
Cohesion: 0.13
Nodes (13): announcementSchema, Community, communitySchema, IAnnouncement, ICommunity, RideStatus, ACTIVE, CANCELLED (+5 more)

### Community 68 - "admin._app.carbon.tsx"
Cohesion: 0.25
Nodes (7): avg, CO2, DATA, MONTHS, peak, Route, total

### Community 69 - "2. Architecture & Key Systems Built"
Cohesion: 0.12
Nodes (15): 1. Executive Summary, 2. Architecture & Key Systems Built, 3. End-to-End Authentication & Route Guarding Audit, 4. Verification & Audit Test Results, 5. Summary of Deliverables, A. Ground-Truth Master Attendance Ingestion System, A. Required Backend User Schema Fields, B. Multi-Orientation & Mirroring OCR Engine (+7 more)

### Community 70 - "chat.model.ts"
Cohesion: 0.15
Nodes (12): Chat, chatSchema, geoPointSchema, IChat, locationSchema, MessageType, FILE, IMAGE (+4 more)

### Community 71 - "MusicPreference"
Cohesion: 0.29
Nodes (7): MusicPreference, ANY, CLASSICAL, INDIE, NO_MUSIC, POP, ROCK

### Community 72 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, build:dev, dev, format, lint, preview

### Community 73 - "verification.service.ts"
Cohesion: 0.20
Nodes (9): IStudentMaster, CloudinaryService, CandidateResult, ExtractedLicenseOcrResult, ExtractedOcrResult, ExtractedRCOcrResult, VerificationResult, VerificationService (+1 more)

### Community 74 - "student._app.leaderboard.tsx"
Cohesion: 0.33
Nodes (5): getBoard(), LeaderboardPage(), Route, TabKey, TABS

### Community 75 - "RequestStatus"
Cohesion: 0.33
Nodes (6): RequestStatus, ACCEPTED, CANCELLED, EXPIRED, PENDING, REJECTED

### Community 76 - "driver._app.green.tsx"
Cohesion: 0.18
Nodes (9): CURVE, DemandPrediction(), HEAT, PremiumAreaChart(), avg, CO2_DATA, peak, Route (+1 more)

### Community 77 - "app.notifications.tsx"
Cohesion: 0.40
Nodes (3): groups, Route, toneMap

### Community 78 - "inspect-pdf-raw.ts"
Cohesion: 0.67
Nodes (3): inspectPdfRaw(), pdf, require

### Community 79 - "overrides"
Cohesion: 0.50
Nodes (4): overrides, brace-expansion, minimatch, tar

### Community 80 - "dropdown-menu.tsx"
Cohesion: 0.18
Nodes (10): DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut(), DropdownMenuSubContent (+2 more)

### Community 82 - "navigation-menu.tsx"
Cohesion: 0.25
Nodes (8): NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport, @radix-ui/react-navigation-menu

### Community 83 - "Skeletons.tsx"
Cohesion: 0.29
Nodes (3): shimmer, SkeletonMap(), SkeletonRideCards()

### Community 94 - "admin._app.tsx"
Cohesion: 0.29
Nodes (4): RoleLayout(), Route, Route, Route

### Community 95 - "eslint.config.js"
Cohesion: 0.33
Nodes (5): @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, typescript-eslint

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

### Community 100 - "RideVisibility"
Cohesion: 0.40
Nodes (5): RideVisibility, CAMPUS_ONLY, COMMUNITY_ONLY, PUBLIC, WOMEN_ONLY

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

### Community 107 - "resizable.tsx"
Cohesion: 0.50
Nodes (3): ResizableHandle(), ResizablePanelGroup(), react-resizable-panels

### Community 108 - "scroll-area.tsx"
Cohesion: 0.50
Nodes (3): ScrollArea, ScrollBar, @radix-ui/react-scroll-area

## Knowledge Gaps
- **808 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `css` (+803 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 987 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `react`, `driver._app.history.tsx`, `@tanstack/react-router`, `sidebar.tsx`, `avatar.tsx`, `driver._app.dashboard.tsx`, `greenride-data.ts`, `alert-dialog.tsx`, `toggle-group.tsx`, `GlassCard.tsx`, `student._app.ride.$id.tsx`, `Landing.tsx`, `command.tsx`, `driver._app.analytics.tsx`, `framer-motion`, `greenride-roles.ts`, `carousel.tsx`, `driver._app.offer.tsx`, `form.tsx`, `lucide-react`, `admin._app.dashboard.tsx`, `breadcrumb.tsx`, `menubar.tsx`, `dropdown-menu.tsx`, `navigation-menu.tsx`, `RegisterPage`, `resizable.tsx`, `scroll-area.tsx`, `DropZone`, `RegisterStudent`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Why does `lucide-react` connect `lucide-react` to `cn`, `react`, `driver._app.history.tsx`, `@tanstack/react-router`, `GreenRidemainV1/package.json`, `sidebar.tsx`, `driver._app.dashboard.tsx`, `greenride-data.ts`, `alert-dialog.tsx`, `GlassCard.tsx`, `student._app.ride.$id.tsx`, `Landing.tsx`, `command.tsx`, `driver._app.analytics.tsx`, `student._app.notifications.tsx`, `framer-motion`, `greenride-roles.ts`, `student._app.green.tsx`, `student._app.carbon.tsx`, `carousel.tsx`, `driver._app.offer.tsx`, `admin._app.analytics.tsx`, `admin._app.dashboard.tsx`, `breadcrumb.tsx`, `menubar.tsx`, `admin._app.carbon.tsx`, `student._app.leaderboard.tsx`, `driver._app.green.tsx`, `app.notifications.tsx`, `dropdown-menu.tsx`, `navigation-menu.tsx`, `resizable.tsx`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Why does `react` connect `react` to `cn`, `driver._app.history.tsx`, `@tanstack/react-router`, `GreenRidemainV1/package.json`, `sidebar.tsx`, `avatar.tsx`, `driver._app.dashboard.tsx`, `greenride-data.ts`, `alert-dialog.tsx`, `toggle-group.tsx`, `GlassCard.tsx`, `student._app.ride.$id.tsx`, `Landing.tsx`, `command.tsx`, `driver._app.analytics.tsx`, `student._app.notifications.tsx`, `framer-motion`, `__root.tsx`, `student._app.green.tsx`, `carousel.tsx`, `driver._app.offer.tsx`, `form.tsx`, `lucide-react`, `admin._app.analytics.tsx`, `admin._app.dashboard.tsx`, `breadcrumb.tsx`, `menubar.tsx`, `student._app.leaderboard.tsx`, `dropdown-menu.tsx`, `navigation-menu.tsx`, `scroll-area.tsx`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _808 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `routeTree.gen.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.01904761904761905 - nodes in this community are weakly interconnected._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.05254237288135593 - nodes in this community are weakly interconnected._
- **Should `test-phase2-database.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.056943056943056944 - nodes in this community are weakly interconnected._