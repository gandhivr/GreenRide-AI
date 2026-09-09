# Graph Report - GreenRide-AI  (2026-09-09)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1798 nodes · 4427 edges · 94 communities (81 shown, 12 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 60 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2f0827d2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- routeTree.gen.ts
- cn
- test-phase2-database.ts
- mongoose
- lucide-react
- dependencies
- driver._app.history.tsx
- FileRoutesByPath
- @tanstack/react-router
- driverVerification.controller.ts
- GreenRidemainV1/package.json
- sidebar.tsx
- ApiError
- student._app.settings.tsx
- VerificationLifecycleStatus
- logger.ts
- utils.ts
- DriverVerificationService
- backend/package.json
- framer-motion
- greenride-data.ts
- alert-dialog.tsx
- navigation-menu.tsx
- student._app.ai.tsx
- student._app.ride.$id.tsx
- Landing.tsx
- command.tsx
- dependencies
- chat.model.ts
- parts.tsx
- driver._app.dashboard.tsx
- student._app.notifications.tsx
- driver.otp.tsx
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
- student._app.dashboard.tsx
- admin._app.analytics.tsx
- devDependencies
- scripts
- admin._app.dashboard.tsx
- chart.tsx
- Button
- ride.model.ts
- studentProfile.model.ts
- package_skill.py
- pdf-parse
- ljStudents.data.ts
- achievement.model.ts
- booking.model.ts
- greenPoints.model.ts
- breadcrumb.tsx
- drawer.tsx
- init_skill.py
- RideStatus
- admin._app.carbon.tsx
- student._app.messages.tsx
- MessageType
- MusicPreference
- scripts
- admin._app.heatmap.tsx
- student._app.leaderboard.tsx
- RequestStatus
- driver._app.green.tsx
- app.notifications.tsx
- inspect-pdf-raw.ts
- overrides
- carbonSaving.model.ts
- view-users.ts
- CampusEvents.tsx
- rateLimiter.ts
- app.tsx
- index.tsx
- RegisterPage
- admin.tsx
- admin.index.tsx
- driver.tsx
- driver.index.tsx
- student.tsx
- student.index.tsx

## God Nodes (most connected - your core abstractions)
1. `cn()` - 262 edges
2. `lucide-react` - 125 edges
3. `react` - 100 edges
4. `@tanstack/react-router` - 95 edges
5. `FileRoutesByPath` - 86 edges
6. `Button` - 78 edges
7. `framer-motion` - 70 edges
8. `Badge()` - 63 edges
9. `mongoose` - 44 edges
10. `SectionPage()` - 40 edges

## Surprising Connections (you probably didn't know these)
- `ISOS` --references--> `IRideLocation`  [EXTRACTED]
  backend/src/models/sos.model.ts → backend/src/models/ride.model.ts
- `GlowOrb()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/premium/GlassCard.tsx → GreenRidemainV1/src/lib/utils.ts
- `BottomActionSheet()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/BottomActionSheet.tsx → GreenRidemainV1/src/lib/utils.ts
- `RideTimeline()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/ride/RideTimeline.tsx → GreenRidemainV1/src/lib/utils.ts
- `RoleSelect()` --calls--> `cn()`  [EXTRACTED]
  GreenRidemainV1/src/components/role/RoleSelect.tsx → GreenRidemainV1/src/lib/utils.ts

## Import Cycles
- None detected.

## Communities (94 total, 12 thin omitted)

### Community 0 - "routeTree.gen.ts"
Cohesion: 0.02
Nodes (104): AdminAppAnalyticsRoute, AdminAppAnnouncementsRoute, AdminAppCarbonRoute, AdminAppDashboardRoute, AdminAppDriversRoute, AdminAppHeatmapRoute, AdminAppReportsRoute, AdminAppRoute (+96 more)

### Community 1 - "cn"
Cohesion: 0.05
Nodes (58): NavSection(), NavSection(), InfoCard(), Card, CardContent, CardDescription, CardFooter, CardHeader (+50 more)

### Community 2 - "test-phase2-database.ts"
Cohesion: 0.08
Nodes (51): DEMO_EMAILS, connectDB(), logger, DriverProfile, driverProfileSchema, DriverStatus, OFFLINE, ON_TRIP (+43 more)

### Community 3 - "mongoose"
Cohesion: 0.07
Nodes (25): divA, divB, divC, divD, divE, INotification, Notification, notificationSchema (+17 more)

### Community 4 - "lucide-react"
Cohesion: 0.08
Nodes (27): AuthShell(), StepShell(), SocialAuth(), Checkbox, Input, messages, threads, STEPS (+19 more)

### Community 5 - "dependencies"
Cohesion: 0.04
Nodes (54): dependencies, class-variance-authority, clsx, cmdk, date-fns, embla-carousel-react, framer-motion, @hookform/resolvers (+46 more)

### Community 6 - "driver._app.history.tsx"
Cohesion: 0.07
Nodes (34): RequestCard(), RequestItem, fadeIn, scaleIn, stagger(), DialogContent, DialogDescription, DialogFooter() (+26 more)

### Community 7 - "FileRoutesByPath"
Cohesion: 0.04
Nodes (53): Route, Route, Route, Route, Route, Route, Route, Route (+45 more)

### Community 8 - "@tanstack/react-router"
Cohesion: 0.09
Nodes (21): VerificationItem, VerificationList(), SectionPage(), Badge(), BadgeProps, badgeVariants, Textarea, RIDES (+13 more)

### Community 9 - "driverVerification.controller.ts"
Cohesion: 0.11
Nodes (29): DriverVerificationController, RideController, StudentMasterController, VerificationController, authenticate, AuthenticatedRequest, requireVerifiedDriver, errorHandler() (+21 more)

### Community 10 - "GreenRidemainV1/package.json"
Cohesion: 0.05
Nodes (38): zod, name, private, sideEffects, type, ToasterProps, date-fns, eslint (+30 more)

### Community 11 - "sidebar.tsx"
Cohesion: 0.07
Nodes (33): Separator, Sidebar, SidebarContent, SidebarContext, SidebarContextProps, SidebarFooter, SidebarGroup, SidebarGroupAction (+25 more)

### Community 12 - "ApiError"
Cohesion: 0.11
Nodes (15): authorize(), IUser, runOnboardingTestSuite(), AuthService, AuthTokens, RegisterDto, EmailService, Express (+7 more)

### Community 13 - "student._app.settings.tsx"
Cohesion: 0.11
Nodes (13): AISearchOverlay(), LINES, fadeUp, Label, labelVariants, SelectContent, SelectItem, SelectTrigger (+5 more)

### Community 14 - "VerificationLifecycleStatus"
Cohesion: 0.09
Nodes (28): AuthController, VerificationLifecycleStatus, DETAILS_CONFIRMATION, DOCUMENT_VERIFICATION_FAILED, LICENSE_EXPIRED, MANUAL_REVIEW, OCR_PROCESSING, PENDING_DOCUMENTS (+20 more)

### Community 15 - "logger.ts"
Cohesion: 0.11
Nodes (16): dumpPdfMaster(), app, env, envSchema, colors, format, levels, transports (+8 more)

### Community 16 - "utils.ts"
Cohesion: 0.07
Nodes (21): BottomActionSheet(), Props, RideTimeline(), TimelineStep, Avatar, AvatarFallback, AvatarImage, PopoverContent (+13 more)

### Community 17 - "DriverVerificationService"
Cohesion: 0.08
Nodes (19): announcementSchema, Community, communitySchema, IAnnouncement, ICommunity, NotificationPriority, HIGH, LOW (+11 more)

### Community 18 - "backend/package.json"
Cohesion: 0.07
Nodes (26): author, description, @types/node, typescript, zod, keywords, license, main (+18 more)

### Community 19 - "framer-motion"
Cohesion: 0.09
Nodes (18): LiveMap(), LiveMap(), Props, shimmer, SkeletonMap(), SkeletonRideCards(), Props, SmartRouteMap() (+10 more)

### Community 20 - "greenride-data.ts"
Cohesion: 0.11
Nodes (8): PageHeader(), RoleLayout(), LEADERS, NavItem, SIDEBAR_ACCOUNT, SIDEBAR_INSIGHTS, SIDEBAR_MAIN, pending

### Community 21 - "alert-dialog.tsx"
Cohesion: 0.10
Nodes (22): AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter(), AlertDialogHeader(), AlertDialogOverlay, AlertDialogTitle (+14 more)

### Community 22 - "navigation-menu.tsx"
Cohesion: 0.11
Nodes (20): Alert, AlertDescription, AlertTitle, alertVariants, NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList (+12 more)

### Community 23 - "student._app.ai.tsx"
Cohesion: 0.13
Nodes (16): AIMatchScore(), ALERTS, FraudAlert(), POINTS, SmartPickup(), Metric, METRICS, TrustScoreCard() (+8 more)

### Community 24 - "student._app.ride.$id.tsx"
Cohesion: 0.11
Nodes (14): Attempt, BookingQueue(), DEFAULT_QUEUE, Phase, JourneyStage, RideJourneyTimeline(), STAGES, BookingStatus (+6 more)

### Community 25 - "Landing.tsx"
Cohesion: 0.11
Nodes (4): AccordionContent, AccordionItem, AccordionTrigger, @radix-ui/react-accordion

### Community 26 - "command.tsx"
Cohesion: 0.10
Nodes (18): Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut() (+10 more)

### Community 27 - "dependencies"
Cohesion: 0.10
Nodes (20): dependencies, bcrypt, cloudinary, cookie-parser, cors, csv-parser, dotenv, express (+12 more)

### Community 28 - "chat.model.ts"
Cohesion: 0.13
Nodes (17): CampusEvent, campusEventSchema, geoPointSchema, ICampusEvent, locationSchema, Chat, chatSchema, geoPointSchema (+9 more)

### Community 29 - "parts.tsx"
Cohesion: 0.16
Nodes (11): Bars(), Sparkline(), StatCard(), Progress, ACTIVITY, Route, routes, badges (+3 more)

### Community 30 - "driver._app.dashboard.tsx"
Cohesion: 0.16
Nodes (15): CARBON, CarbonSavedChart(), COLORS, EARNINGS, EarningsAreaChart(), MIX, PASSENGERS, PassengersLineChart() (+7 more)

### Community 31 - "student._app.notifications.tsx"
Cohesion: 0.11
Nodes (10): EmptyMessages(), EmptyNotifications(), ICONS, Notif, NType, Route, SEED, Tone (+2 more)

### Community 32 - "driver.otp.tsx"
Cohesion: 0.16
Nodes (13): CONFIG, FeedbackKind, StatusFeedback(), InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot, Route (+5 more)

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
Cohesion: 0.17
Nodes (12): Achievement, AchievementGrid(), ACHIEVEMENTS, AchievementUnlockModal(), buildSvg(), escapeXml(), GreenCertificate(), GROWTH (+4 more)

### Community 41 - "student._app.carbon.tsx"
Cohesion: 0.16
Nodes (10): CURVE, DemandPrediction(), HEAT, PremiumAreaChart(), PremiumBarChart(), PremiumDonut(), PremiumLineChart(), MONTHLY (+2 more)

### Community 42 - "carousel.tsx"
Cohesion: 0.17
Nodes (14): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+6 more)

### Community 43 - "GreenRidemainV1/src/server.ts"
Cohesion: 0.23
Nodes (9): consumeLastCapturedError(), renderErrorPage(), fetch(), getServerEntry(), isH3SwallowedErrorBody(), normalizeCatastrophicSsrResponse(), ServerEntry, errorMiddleware (+1 more)

### Community 44 - "ride.validation.ts"
Cohesion: 0.14
Nodes (13): RideVisibility, CAMPUS_ONLY, COMMUNITY_ONLY, PUBLIC, WOMEN_ONLY, CreateRideInput, geoPointSchema, intermediateStopSchema (+5 more)

### Community 45 - "sos.model.ts"
Cohesion: 0.14
Nodes (13): emergencyContactInfoSchema, EmergencyStatus, ACKNOWLEDGED, FALSE_ALARM, RESOLVED, RESOLVING, TRIGGERED, geoPointSchema (+5 more)

### Community 46 - "driver._app.offer.tsx"
Cohesion: 0.16
Nodes (6): Props, RideReplay(), Slider, DAYS, OfferRide(), VEHICLES

### Community 47 - "form.tsx"
Cohesion: 0.19
Nodes (12): FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext, FormItemContextValue, FormLabel (+4 more)

### Community 48 - "RideService"
Cohesion: 0.33
Nodes (3): IRide, runPhase3AQA(), RideService

### Community 49 - "student._app.dashboard.tsx"
Cohesion: 0.19
Nodes (10): greeting(), SmartRecommendation(), CARBON, CarbonAreaChart(), COLORS, RideSplitDonut(), SPLIT, WEEK (+2 more)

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

### Community 54 - "chart.tsx"
Cohesion: 0.23
Nodes (10): ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartTooltipContent, getPayloadConfigFromPayload(), THEMES (+2 more)

### Community 55 - "Button"
Cohesion: 0.24
Nodes (4): VehicleCard(), VehicleItem, Button, VEHICLES

### Community 56 - "ride.model.ts"
Cohesion: 0.20
Nodes (9): geoPointSchema, IIntermediateStop, intermediateStopSchema, locationSchema, rideSchema, RideType, CAMPUS_SHUTTLE, INSTANT (+1 more)

### Community 57 - "studentProfile.model.ts"
Cohesion: 0.20
Nodes (9): emergencyContactSchema, IEmergencyContact, IStudentProfile, StudentProfile, studentProfileSchema, StudentVerificationStatus, PENDING, REJECTED (+1 more)

### Community 58 - "package_skill.py"
Cohesion: 0.31
Nodes (7): main(), package_skill(), Skill Packager - Creates a distributable .skill file of a skill folder Usage:…, Package a skill folder into a .skill file. Args: skill_path: Path to the skill…, Basic validation of a skill, Quick validation script for skills - minimal version, validate_skill()

### Community 59 - "pdf-parse"
Cohesion: 0.28
Nodes (7): inspect(), pdf, require, pdf, require, testPdfParse(), pdf-parse

### Community 60 - "ljStudents.data.ts"
Cohesion: 0.22
Nodes (8): demoCustom, divA, divB, divC, divD, divE, LJStudentRecord, rawCombined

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

### Community 65 - "drawer.tsx"
Cohesion: 0.22
Nodes (7): DrawerContent, DrawerDescription, DrawerFooter(), DrawerHeader(), DrawerOverlay, DrawerTitle, vaul

### Community 66 - "init_skill.py"
Cohesion: 0.32
Nodes (7): init_skill(), main(), # TODO: Add actual script logic here, Convert hyphenated skill name to Title Case for display., Initialize a new skill directory with template SKILL.md. Args: skill_name: Name…, Skill Initializer - Creates a new skill from template Usage: init_skill.py…, title_case_skill_name()

### Community 67 - "RideStatus"
Cohesion: 0.25
Nodes (8): RideStatus, ACTIVE, CANCELLED, COMPLETED, EXPIRED, ONGOING, SCHEDULED, UPCOMING

### Community 68 - "admin._app.carbon.tsx"
Cohesion: 0.25
Nodes (7): avg, CO2, DATA, MONTHS, peak, Route, total

### Community 69 - "student._app.messages.tsx"
Cohesion: 0.25
Nodes (4): INITIAL, Msg, Route, THREADS

### Community 70 - "MessageType"
Cohesion: 0.29
Nodes (7): MessageType, FILE, IMAGE, LOCATION, SYSTEM, TEXT, VOICE

### Community 71 - "MusicPreference"
Cohesion: 0.29
Nodes (7): MusicPreference, ANY, CLASSICAL, INDIE, NO_MUSIC, POP, ROCK

### Community 72 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, build:dev, dev, format, lint, preview

### Community 73 - "admin._app.heatmap.tsx"
Cohesion: 0.33
Nodes (6): DROPS, generateGrid(), HeatmapPage(), Layer, PICKUPS, Slot

### Community 74 - "student._app.leaderboard.tsx"
Cohesion: 0.33
Nodes (5): getBoard(), LeaderboardPage(), Route, TabKey, TABS

### Community 75 - "RequestStatus"
Cohesion: 0.33
Nodes (6): RequestStatus, ACCEPTED, CANCELLED, EXPIRED, PENDING, REJECTED

### Community 76 - "driver._app.green.tsx"
Cohesion: 0.33
Nodes (5): avg, CO2_DATA, peak, Route, total

### Community 77 - "app.notifications.tsx"
Cohesion: 0.40
Nodes (3): groups, Route, toneMap

### Community 78 - "inspect-pdf-raw.ts"
Cohesion: 0.67
Nodes (3): inspectPdfRaw(), pdf, require

### Community 79 - "overrides"
Cohesion: 0.50
Nodes (4): overrides, brace-expansion, minimatch, tar

### Community 80 - "carbonSaving.model.ts"
Cohesion: 0.50
Nodes (3): CarbonSaving, carbonSavingSchema, ICarbonSaving

### Community 82 - "CampusEvents.tsx"
Cohesion: 0.50
Nodes (3): CampusEvents(), Event, EVENTS

## Knowledge Gaps
- **674 isolated node(s):** `AdminAppRouteChildren`, `AdminRouteChildren`, `AppRouteChildren`, `DriverAppRouteChildren`, `DriverRouteChildren` (+669 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 834 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `mongoose` connect `mongoose` to `test-phase2-database.ts`, `sos.model.ts`, `VerificationLifecycleStatus`, `logger.ts`, `carbonSaving.model.ts`, `DriverVerificationService`, `backend/package.json`, `view-users.ts`, `ride.model.ts`, `studentProfile.model.ts`, `chat.model.ts`, `achievement.model.ts`, `booking.model.ts`, `greenPoints.model.ts`?**
  _High betweenness centrality (0.228) - this node is a cross-community bridge._
- **Why does `@types/node` connect `backend/package.json` to `GreenRidemainV1/package.json`?**
  _High betweenness centrality (0.205) - this node is a cross-community bridge._
- **Why does `typescript` connect `backend/package.json` to `GreenRidemainV1/package.json`?**
  _High betweenness centrality (0.205) - this node is a cross-community bridge._
- **What connects `AdminAppRouteChildren`, `AdminRouteChildren`, `AppRouteChildren` to the rest of the system?**
  _674 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `routeTree.gen.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.01904761904761905 - nodes in this community are weakly interconnected._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.04679089026915114 - nodes in this community are weakly interconnected._
- **Should `test-phase2-database.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07989464442493416 - nodes in this community are weakly interconnected._