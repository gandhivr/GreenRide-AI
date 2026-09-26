# GreenRide.AI — Maximum MVP Implementation Prompts

**Location:** Repository root (`D:/Green_Campus_Ride/Implementation_Max.md`)  
**Purpose:** Copy-ready prompts for implementing the next GreenRide milestones in a controlled order.  
**Current evidence:** The September 23 recovery run reported 23 isolated backend suites passing, plus backend build, frontend typecheck, and frontend production build. Full manual ride E2E remains incomplete.  
**Primary status source:** `QA_RECOVERY_2026-09-23.md`  
**Important:** Historical documents that say the entire MVP is fully verified are not proof for the current working tree.

---

## How to Use This File

1. Start with the **Master Execution Prompt** once at the beginning of a fresh implementation session.
2. Execute the phase prompts in order. Do not start a later phase until the current phase exit criteria pass.
3. Copy only one phase prompt at a time into the implementation agent.
4. Let the agent inspect the actual source before choosing schemas, APIs, or file names. This document describes required behavior, not permission to replace working architecture.
5. Preserve the current dirty working tree. Do not reset, clean, commit, push, deploy, purchase services, or mutate real data unless the user explicitly authorizes that action in the current session.
6. Use isolated test databases for destructive or lifecycle tests. Never wipe the existing development database.
7. Update `QA_RECOVERY_2026-09-23.md` and Project Brain after every completed phase with real evidence.

### Phase Map

| Phase | Name | Outcome |
|---|---|---|
| 1 | Core Reliability and Security | Critical writes and sensitive documents are production-safe |
| 2 | Complete Ride Journey | The entire ride lifecycle works in real browser sessions |
| 3 | Daily Commute Features | Repeat campus commuting becomes fast and convenient |
| 4 | Matching and Location Quality | Results are practical, explainable, and current |
| 5 | Safety and Campus Operations | Staff can review, respond, escalate, and audit |
| 6 | Notifications and Product UX | Users receive clear actions and reliable feedback |
| 7 | Deployment and Controlled Pilot | The system can run a measured campus pilot safely |
| 8 | Evidence-Driven Growth | Expansion follows actual pilot needs |

---

# Master Execution Prompt

Copy this prompt at the beginning of a new implementation session.

```text
GREENRIDE.AI — CONTROLLED MAXIMUM MVP IMPLEMENTATION

You are working inside the existing GreenRide.AI repository. Continue the current architecture; do not generate a replacement application.

SOURCE OF TRUTH
- Actual source code, current database behavior, current tests, and visible browser behavior are authoritative.
- Read AGENTS.md and applicable skills first.
- Read brain/master-memory.md, brain/architecture.md, brain/patterns.md, and brain/decisions.md before planning.
- Read QA_RECOVERY_2026-09-23.md and UNATTENDED_QA_ISSUES.md.
- Treat older blanket completion claims as historical until reverified.

CURRENT STACK
- Frontend: TanStack Start, React, TypeScript, TanStack Router, Tailwind.
- Backend: Express, TypeScript, Mongoose/MongoDB.
- Existing domains include auth, student/driver verification, vehicles, rides, discovery, booking, boarding OTP, ride execution, GPS, chat, SOS, notifications, rewards, carbon, leaderboard, and admin analytics.

NON-NEGOTIABLE RULES
- Preserve all unrelated user changes in the dirty working tree.
- Do not run git reset --hard, git clean, mass deletion, history rewriting, commit, push, PR creation, or deployment.
- Do not delete or modify real users, StudentMaster records, rides, bookings, documents, or secrets.
- Do not print secrets, tokens, OTPs, document contents, MongoDB URIs, or credentials.
- Run destructive lifecycle tests only against isolated disposable databases.
- Do not weaken authentication, authorization, validation, tests, concurrency controls, or privacy to make a test pass.
- Do not introduce fake APIs, fake live data, hardcoded success, fabricated statistics, or misleading UI.
- Do not silently fall back to weaker consistency for critical multi-document operations.
- Do not claim manual E2E coverage that was not actually observed.
- Do not add a paid dependency or external service without explicit user authorization.

WORKING METHOD
1. Record git status, current branch, recent commits, and diff summary. Preserve a patch of the starting tracked diff without overwriting an existing backup.
2. Inspect the models, services, controllers/routes, validation, frontend API clients, active routes, and tests related to the current phase.
3. Write a short implementation checklist tied to concrete acceptance criteria.
4. Implement small, compatible patches using existing patterns.
5. Add meaningful security, concurrency, failure, and integration tests where behavior changes.
6. Run targeted checks first, then backend TypeScript build, frontend typecheck/build, and the isolated regression runner.
7. Perform browser verification with synthetic accounts and an isolated database when the phase changes user journeys.
8. Review the diff for privacy leaks, authorization bypasses, misleading copy, fake data, unreachable UI, and backward-compatibility problems.
9. Update QA_RECOVERY_2026-09-23.md with exact commands, exit codes, verified browser actions, limitations, and failures.
10. Update Project Brain files with new architecture, decisions, patterns, mistakes, and current state.

PHASE COMPLETION RULE
A phase is complete only when its acceptance criteria pass, relevant regressions pass, builds pass, and the required browser behavior is observed. If a blocker remains, finish every independent task, record the exact blocker, and use the verdict INCOMPLETE — BLOCKER DOCUMENTED. Never invent success.

REPORT FORMAT
- Outcome
- Behavior implemented
- Security and privacy properties
- Files changed
- Tests and build evidence
- Browser evidence
- Remaining limitations
- Recommended next phase

Begin with only the phase prompt supplied after this master prompt.
```

---

# Phase 1 Prompt — Core Reliability and Security

```text
GREENRIDE.AI PHASE 1 — CORE RELIABILITY AND SECURITY

GOAL
Make the existing system safe enough to trust with booking inventory, ride completion, rewards, identity documents, and authenticated sessions. Preserve existing API behavior where it is safe.

KNOWN RISKS TO VERIFY IN SOURCE
- RideBookingService currently contains a non-transactional fallback when MongoDB transactions are unavailable.
- RideExecutionService currently contains non-transactional paths for completion and cancellation.
- The local document fallback may expose verification uploads through a public /uploads static route.
- Sensitive identity/document URLs may be stored or returned without a protected retrieval boundary.
- Existing tests may validate successful replica-set paths without proving production startup rejects an unsafe database topology.

REQUIRED WORK

1. Establish critical-operation invariants.
   - Map every document updated during request acceptance, passenger cancellation, driver cancellation, boarding verification, ride completion, notification creation, seat restoration, Green Points, and carbon rewards.
   - Define the invariant for each operation: all writes commit once or no writes persist.
   - Identify idempotency keys, unique indexes, state predicates, version checks, and retry behavior already present.

2. Remove unsafe transaction degradation.
   - Critical multi-document operations must fail closed when transactions are unavailable.
   - Add a startup/readiness check that confirms the configured MongoDB deployment supports required transactions before serving mutation traffic.
   - Return a controlled service-unavailable response when transactional guarantees cannot be met.
   - Preserve clear logs without printing connection strings or credentials.
   - Do not emulate multi-document transactions with a fragile sequence of unrelated saves.

3. Make retries and concurrency safe.
   - Repeated acceptance, cancellation, completion, OTP verification, notification, and reward requests must be idempotent or reject deterministically.
   - Concurrent final-seat acceptance must never overbook.
   - Completion must never issue duplicate points or carbon records.
   - Cancellation must restore capacity exactly once.
   - Use database-owned conditional updates and unique constraints, not frontend flags.

4. Protect student ID, driving licence, RC, and verification artifacts.
   - Store private documents outside the public webroot or in private cloud storage.
   - Replace permanent public document URLs with opaque document identifiers or protected access endpoints.
   - Require authentication and explicit owner/reviewer/admin authorization on every retrieval.
   - Use short-lived signed URLs only after authorization when remote object storage is configured.
   - Validate extension, MIME type, decoded file type, maximum size, image/PDF limits, and filename safety.
   - Generate server-side storage names and never use the submitted path as an authorization decision.
   - Prevent document metadata and OCR content from appearing in general user/admin list projections.
   - Define safe cleanup for rejected/replaced temporary files without deleting real documents during migration.

5. Harden authentication and sessions.
   - Review access-token and refresh-token issuance, rotation, expiry, revocation, logout, role changes, suspension, and password reset.
   - Ensure suspended/blocked accounts lose access even when holding an old token.
   - Do not store secrets or refresh credentials in browser storage if a safer existing cookie design can be completed compatibly.
   - Add response headers and origin restrictions appropriate for production while keeping local development explicit.
   - Rate-limit authentication, OTP, document upload, SOS, chat, and other abuse-sensitive endpoints with production-safe configuration.

6. Add security and failure tests.
   - Standalone MongoDB or transaction-unavailable behavior fails closed.
   - Mid-operation failure rolls back all writes.
   - Concurrent acceptance cannot overbook.
   - Duplicate completion cannot duplicate rewards.
   - Unauthorized and cross-user document retrieval is denied without revealing existence.
   - Malformed files, oversized files, double extensions, spoofed MIME types, and traversal-style names are rejected.
   - Suspended users and wrong roles are rejected at service and HTTP layers.

7. Add operational readiness reporting.
   - Health and readiness must be separate: health means the process is alive; readiness means database/index/transaction prerequisites are satisfied.
   - Do not expose secrets, internal paths, or raw stack traces.

VERIFICATION
- Run targeted transaction, booking, execution, upload, auth, and authorization tests.
- Run backend TypeScript build.
- Run frontend typecheck and production build if API contracts or auth behavior changed.
- Run the full isolated regression runner and save authoritative exit codes.
- Exercise authorized and unauthorized document access through HTTP using synthetic users.

EXIT CRITERIA
- No critical mutation silently falls back to non-transactional execution.
- Startup/readiness detects an incompatible database topology.
- Private documents are not publicly reachable by URL guessing.
- Cross-user and cross-role document access is denied.
- Booking/reward/cancellation concurrency tests pass.
- Full regression and builds pass.
- Migration and deployment prerequisites are documented without performing production deployment.

FINAL VERDICT
Use PHASE 1 VERIFIED only when every exit criterion has direct evidence.
```

---

# Phase 2 Prompt — Complete Ride Journey

```text
GREENRIDE.AI PHASE 2 — COMPLETE RIDE JOURNEY

PRECONDITION
Phase 1 is verified. Critical operations fail closed without transaction support, and private documents are protected.

GOAL
Make and verify one coherent ride lifecycle across separate driver, passenger, and admin browser sessions using only real APIs and a disposable database.

AUTHORITATIVE STATE FLOW
Driver publishes ride -> passenger discovers ride -> passenger requests seats -> driver accepts/rejects -> passenger receives confirmed booking -> passenger generates boarding code -> driver verifies boarding -> driver starts ride -> authorized participants track/chat/SOS -> driver completes ride -> booking/rewards/carbon/history update -> passenger rates ride.

REQUIRED WORK

1. Build a deterministic isolated E2E fixture.
   - Create verified driver, approved vehicle, at least two active passengers, and admin.
   - Use a future departure time compatible with boarding/start windows.
   - Never use real accounts or the development database.
   - Provide a safe cleanup path owned by the test runner.

2. Complete every browser journey.
   - Driver: publish, review, edit allowed fields, inspect requests, accept/reject, see manifest, verify OTP, start, share location, complete, inspect history.
   - Passenger: search, inspect safe ride details, request seats, see status, retrieve boarding code, track/chat/SOS when eligible, see completion/rewards, rate.
   - Admin: see relevant analytics/incident state without access to unrelated secrets.
   - Ensure every button invokes a real endpoint and shows server-confirmed results.

3. Verify lifecycle rules and recovery.
   - Duplicate clicks and network retries must not duplicate writes.
   - A second passenger competing for the final seat receives a truthful outcome.
   - Wrong, expired, regenerated, and already-used OTP behavior is clear and secure.
   - Unauthorized users cannot read ride rooms, manifests, live locations, boarding codes, or participant-only information.
   - Confirmed passenger and driver cancellations follow documented cutoff/state policy, restore seats once where allowed, and notify affected users.
   - Starting/completing/cancelling terminal rides cannot resurrect them.
   - Chat, GPS, and boarding access close when eligibility ends.

4. Align UI with the state machine.
   - Show one clear primary action for the current state.
   - Disable actions only while a request is actually in progress.
   - Provide loading, empty, success, validation, conflict, expired-session, and retry states.
   - Display timestamps in IST consistently.
   - Never display optimistic success before server confirmation.
   - Remove or hide unreachable legacy/demo ride routes from active navigation.

5. Validate rewards and history.
   - Only eligible completed, boarded bookings earn configured rewards.
   - Points and carbon records are issued exactly once.
   - Passenger and driver histories agree with authoritative ride/booking states.
   - Rating is allowed exactly once by an eligible completed passenger.

AUTOMATED SCENARIOS
- Happy path with one driver and one passenger.
- Two passengers competing for final capacity.
- Reject request and resubmit policy.
- Passenger cancellation before and after cutoff.
- Driver cancellation with passengers.
- OTP expiry, regeneration cooldown, replay, wrong owner, wrong driver.
- Start without boarded passengers according to defined policy.
- Complete twice concurrently.
- Disconnect/reconnect chat and GPS authorization.
- Rating eligibility, duplicate rating, invalid value/content.

BROWSER EVIDENCE REQUIRED
- Use separate browser contexts/sessions for driver and passenger.
- Record the visible result of each major transition.
- Capture screenshots only from synthetic data.
- Check console errors and relevant network failures.
- Test desktop and one mobile viewport for core actions.

EXIT CRITERIA
- The complete journey succeeds in the browser from publish through rating.
- Failure and concurrency scenarios produce consistent database state.
- No fake data or inactive control appears in the active journey.
- Participant privacy and room/location access rules hold across transitions.
- Targeted tests, full isolated regression, typecheck, and builds pass.
- Exact manual coverage and any remaining device limitations are documented.

FINAL VERDICT
Use PHASE 2 VERIFIED only after the whole journey is visibly completed. Automated service tests alone are insufficient.
```

---

# Phase 3 Prompt — Daily Commute Features

```text
GREENRIDE.AI PHASE 3 — DAILY COMMUTE FEATURES

PRECONDITION
Phases 1 and 2 are verified. Existing ride lifecycle rules are stable.

GOAL
Make GreenRide convenient for repeated weekday campus travel through saved routes, recurring ride schedules, reminders, and availability alerts.

CORE PRODUCT DECISIONS
- A recurrence template generates independent ride occurrences.
- Every occurrence has its own ID, seats, requests, bookings, status, cancellation, and history.
- Editing a series must explicitly support: this occurrence only, this and future occurrences, or entire future series.
- Never mutate completed, ongoing, or independently changed historical occurrences.
- Recurring generation must be idempotent and timezone-safe for Asia/Kolkata.

REQUIRED WORK

1. Saved commute routes.
   - Allow students and drivers to save named source/destination coordinates, addresses, pickup notes, usual time window, walking radius, and optional preferences.
   - Provide create, edit, delete, reorder, and default route behavior.
   - Enforce ownership and safe projections.
   - Prevent excessive saved records with a documented limit.

2. Recurring ride templates for verified drivers.
   - Weekday selection, local departure time, start/end dates, vehicle, seats, fare, stops, luggage/helmet settings, and visibility.
   - Validate end date, maximum series length, vehicle eligibility, seat capacity, and duplicate/conflicting occurrences.
   - Generate a bounded rolling window rather than unlimited future documents.
   - Add an idempotent scheduler/job with locking so multiple instances cannot create duplicates.
   - Define behavior when a vehicle or driver becomes ineligible.

3. Series management.
   - Pause/resume future generation.
   - Skip a date.
   - Edit one occurrence or future occurrences.
   - Cancel one occurrence or future unbooked occurrences.
   - Protect occurrences with requests/bookings using existing lifecycle policies.
   - Keep an audit-friendly link from occurrence to template and template version.

4. Availability alerts for passengers.
   - Allow an alert from a saved route or a no-results search.
   - Match new eligible rides using the same authoritative discovery rules.
   - Prevent duplicate alerts for the same ride/search/user.
   - Let users pause, edit, and delete alerts.
   - Do not expose precise home locations in notification text.

5. Useful reminders and pickup coordination.
   - Departure reminder with configurable lead time.
   - Driver/passenger “I have arrived” action tied to an eligible booking/ride.
   - Pickup landmark and instructions with length/content validation.
   - Deep-link each notification to the relevant ride or booking.

6. UI and accessibility.
   - Add Saved Routes and Recurring Rides to the appropriate authenticated navigation.
   - Use a weekly calendar/list that works on mobile.
   - Clearly distinguish template, occurrence, paused, skipped, cancelled, and completed states.
   - Show timezone and next generated occurrence.

TESTS
- Asia/Kolkata date boundaries, DST-independent behavior, month/year transitions.
- Duplicate scheduler runs and concurrent workers.
- Template edits with booked/unbooked occurrences.
- Vehicle suspension or expiry.
- Alert matching, deduplication, pause/delete, authorization.
- Ownership/IDOR checks for saved routes and templates.
- Reminder and arrival-action eligibility.

EXIT CRITERIA
- A driver creates a weekday series and sees independent future rides.
- The driver safely edits/skips/cancels occurrences according to scope.
- A passenger saves a route and receives one actionable alert for a matching published ride.
- Repeated scheduler runs create no duplicates.
- Existing one-off rides remain compatible.
- Full regression, typecheck, builds, and browser journeys pass.
```

---

# Phase 4 Prompt — Matching and Location Quality

```text
GREENRIDE.AI PHASE 4 — MATCHING AND LOCATION QUALITY

PRECONDITION
The complete lifecycle and recurring commute features are stable.

GOAL
Return rides that are practically useful, explain why each ride matches, and show location freshness honestly.

REQUIRED WORK

1. Formalize hard eligibility filters.
   - Active verified host and approved vehicle.
   - Published future ride with remaining capacity.
   - Authenticated eligible viewer.
   - Correct visibility/audience policy.
   - Pickup occurs before destination along the route.
   - Passenger seat need fits current remaining capacity.
   - Hard exclusions run before scoring.

2. Improve time matching.
   - Accept a passenger departure window instead of requiring one exact time.
   - Score within the allowed window and display the actual difference.
   - Preserve campus-calendar calculations explicitly in Asia/Kolkata.

3. Improve spatial usefulness.
   - Add passenger maximum walking distance to pickup and optional drop-off walking limit.
   - Prefer route/corridor geometry over endpoint-only approximation when reliable geometry exists.
   - If using a routing provider, introduce an interface, caching, timeouts, quotas, and a no-paid-service default implementation.
   - Never send sensitive coordinates to an external service without explicit product approval and a privacy review.

4. Make ranking explainable.
   - Centralize versioned weights and thresholds.
   - Return safe reason fields such as pickup distance, drop-off distance, departure difference, available seats, and detour estimate.
   - Do not label a heuristic score as probability, AI certainty, or guaranteed compatibility.
   - Rank all eligible candidates before pagination.

5. Give useful no-match guidance.
   - Calculate bounded suggestions: nearby known pickup point, slightly wider time window, or smaller seat count where appropriate.
   - Never silently change the passenger’s criteria.
   - Require the user to apply a suggestion explicitly.

6. Revalidate at action time.
   - Recheck ride status, capacity, driver, vehicle, timing, and visibility when a request is submitted.
   - Return a specific conflict message when a search result became stale.

7. Improve live-location truthfulness.
   - Display last location update time and freshness state.
   - Mark stale/offline tracking distinctly from moving/online.
   - Stop or restrict location sharing when ride eligibility ends.
   - Explain denied/unavailable device permission and offer manual refresh where useful.

TESTS
- Direction reversal, intermediate stop order, campus midnight, time-window boundaries.
- Walking-radius boundaries and GeoJSON longitude/latitude validation.
- Ranking stability and pagination after ranking.
- Stale seat result at request time.
- No-match suggestions never bypass hard restrictions.
- Tracking freshness, unauthorized viewers, completed/cancelled ride privacy.

EXIT CRITERIA
- Match results include understandable reasons.
- Hard restrictions cannot be overridden by preferences or query fields.
- Stale results fail truthfully at request time.
- Location freshness and permission failures are visible.
- Performance remains acceptable on a representative indexed dataset.
- Full regression, builds, and browser checks pass.
```

---

# Phase 5 Prompt — Safety and Campus Operations

```text
GREENRIDE.AI PHASE 5 — SAFETY AND CAMPUS OPERATIONS

PRECONDITION
Core journeys and privacy boundaries are verified.

GOAL
Give authorized campus staff the tools and audit trail required to review identities, support users, respond to incidents, and manage access.

REQUIRED WORK

1. Define administrator roles.
   - Separate system administrator, verification reviewer, safety operator, and support operator permissions.
   - Enforce permissions on the backend for every endpoint and sensitive field.
   - Migrate existing Admin users conservatively with documented defaults.

2. Add real administrator MFA.
   - Enforce MFA server-side after password validation; the frontend alone is not a security boundary.
   - Use a standards-based approach such as TOTP or an approved institutional identity provider.
   - Store recovery material securely, rate-limit attempts, and audit setup/reset/recovery.
   - Require recent authentication for sensitive role and account changes.
   - Do not implement security questions or reveal whether an email is an admin account.

3. Complete verification operations.
   - Assigned/unassigned queue, review status, rejection reason, resubmission, expiry and renewal.
   - Show only the minimum document/identity information needed by the reviewer.
   - Record reviewer, timestamps, previous state, reason, and decision source.
   - Prevent reviewers from editing source identity data to force a match.

4. Add user reporting and support cases.
   - Report user, ride, booking, chat, no-show, unsafe driving, harassment, payment/fare dispute, or technical issue.
   - Capture relevant immutable references without exposing unrelated participant data.
   - Add case status, priority, assignee, notes, user-visible updates, and resolution reason.
   - Support block/mute behavior where compatible with ride safety and active bookings.

5. Make SOS operational.
   - New -> acknowledged -> investigating -> resolved/false alarm state machine.
   - Assignment, acknowledgement timestamp, operator notes, escalation deadline, actions taken, and resolution.
   - Notify the reporting user when appropriate without making unsupported emergency guarantees.
   - Define and display the actual response destination and operating hours.
   - Never claim police/security dispatch unless that integration and agreement exist.

6. Add account controls and audit history.
   - Suspend, block, reactivate, and revoke driver eligibility with mandatory reason and permission checks.
   - Revoke active sessions when account access changes.
   - Preserve immutable audit events for sensitive operations.
   - Audit log access must itself be restricted and logged.

7. Implement real announcements if retained in navigation.
   - Draft, targeted audience, schedule, expiry, publish, archive, and delivery status.
   - Plain-text-safe rendering and length validation.
   - If not implemented, keep the page clearly unavailable and remove it from primary navigation.

TESTS
- Permission matrix for every admin role.
- MFA enrollment, challenge, replay/rate limits, recovery and session revocation.
- Verification race conditions and duplicate decisions.
- Report ownership and sensitive-data projections.
- SOS assignment, acknowledgement, escalation, resolution, unauthorized access.
- Suspension immediately blocks protected actions and sockets.
- Audit entries cannot be changed through application APIs.

EXIT CRITERIA
- Staff roles have least-privilege access.
- MFA is enforced by the backend for admin sessions.
- Verification and incident queues are actionable and auditable.
- SOS behavior matches the documented real-world process.
- Account actions revoke access consistently.
- Full regression, security tests, builds, and browser role checks pass.
```

---

# Phase 6 Prompt — Notifications and Product UX

```text
GREENRIDE.AI PHASE 6 — NOTIFICATIONS AND PRODUCT UX

GOAL
Make every important system event understandable, actionable, accessible, and resilient to temporary network failures.

REQUIRED WORK

1. Create a reliable notification pipeline.
   - Use durable notification/outbox records for important domain events.
   - Deliver in-app notifications first; support configured email/SMS providers through adapters.
   - Track pending, sent, delivered where supported, failed, retry count, next attempt, and terminal failure.
   - Use exponential backoff with a maximum retry policy.
   - Deduplicate by event/user/channel.
   - Never log notification secrets, OTPs, precise locations, or full document content.

2. Define event coverage.
   - Verification submission/decision/resubmission.
   - Ride request, acceptance, rejection and expiry.
   - Passenger/driver cancellation.
   - Departure reminder and ride changes.
   - Boarding readiness without exposing OTP in general notification text.
   - Ride start/completion, reward issuance, rating reminder.
   - SOS acknowledgement/resolution and support-case updates.
   - Saved-search availability alerts.

3. Make notifications actionable.
   - Each notification deep-links to an authorized relevant page.
   - Mark read/unread, mark all read, archive where useful, and paginate.
   - Opening a notification never bypasses authorization.
   - Show an accurate unread count sourced from the backend.

4. Complete user settings.
   - Editable safe profile fields.
   - Emergency contact with verification/consent considerations.
   - Per-channel and per-category notification preferences.
   - Theme and accessibility preferences.
   - Active session list and logout other sessions if supported.
   - Do not allow users to edit verified identity or driver approval fields directly.

5. Standardize product states.
   - Loading, skeleton, empty, validation, permission denied, expired session, offline, conflict, retry and success states.
   - Buttons remain enabled until a valid submit starts, then prevent duplicate submission.
   - Success appears only after authoritative server confirmation.
   - Errors explain the next possible action without exposing internal details.

6. Accessibility and mobile quality.
   - Keyboard navigation, visible focus, labels, semantic headings, dialogs, live status regions, contrast, reduced-motion support, and touch targets.
   - Verify core journeys at common mobile widths.
   - Ensure tables have usable mobile alternatives.
   - Test slow network, offline recovery, refresh, and browser back/forward behavior.

7. Remove misleading or unfinished active UI.
   - Audit every active route for fixtures, demo names, fabricated statistics, inactive controls, and unsupported claims.
   - Hide Coming Soon pages from primary navigation unless they communicate intentional roadmap scope.
   - Clearly distinguish estimated fare/carbon data from collected payment or measured emissions.

TESTS
- Notification deduplication, retries, preference enforcement and authorization.
- Deep links after logout, suspension, role change, and resource deletion.
- Accessibility checks on core pages plus manual keyboard review.
- Mobile viewport journeys and slow-network behavior.
- No unhandled console errors during login, dashboards and core ride journey.

EXIT CRITERIA
- Every core event generates one correct actionable notification.
- Failed delivery is observable and retryable.
- Settings actually persist and enforce allowed preferences.
- Core journeys meet agreed accessibility and mobile checks.
- No active navigation item leads to fabricated functionality.
- Builds and full regression pass.
```

---

# Phase 7 Prompt — Deployment and Controlled Pilot

```text
GREENRIDE.AI PHASE 7 — DEPLOYMENT READINESS AND CONTROLLED CAMPUS PILOT

IMPORTANT AUTHORIZATION BOUNDARY
Prepare everything locally and produce a reviewable deployment package. Do not create cloud resources, deploy, change DNS, purchase services, upload private data, or contact pilot users without explicit user authorization for those external actions.

GOAL
Prove the system can be operated, observed, backed up, recovered, and piloted with a limited real campus cohort.

REQUIRED WORK

1. Production configuration contract.
   - Document required environment variables without secret values.
   - Validate secrets, public origins, HTTPS URLs, database topology, storage, email provider, token lifetimes, OTP/reward configuration, and upload limits at startup.
   - Refuse insecure production defaults.
   - Separate development, test, staging, and production configuration.

2. Deployment architecture package.
   - Frontend/API runtime, transaction-capable MongoDB replica set/Atlas, private object storage, HTTPS termination, WebSocket support, email provider, logs/metrics, and backup destination.
   - Add container/process health and readiness probes.
   - Document scaling constraints for Socket.io, schedulers and background jobs.
   - Define one scheduler leader or distributed lock.

3. Database migrations and indexes.
   - Create an explicit repeatable migration/index procedure.
   - Detect index build failures and incompatible data before serving traffic.
   - Provide preflight, dry-run where practical, rollback/forward-fix guidance, and backup prerequisite.
   - Never run production migration from this phase without explicit authorization.

4. Observability.
   - Structured redacted logs with request correlation IDs.
   - Metrics for error rate, latency, database health, socket connections, queue backlog, notification failures, scheduler failures and SOS acknowledgement time.
   - Alert thresholds and a short operator runbook.
   - Do not collect sensitive document contents, OTPs, raw tokens or unnecessary precise location history.

5. Backup and recovery.
   - Define database and private-object backup retention.
   - Test restore in an isolated environment and record recovery evidence.
   - Document recovery point and recovery time targets suitable for the pilot.
   - Include key/secret rotation and compromised-account response.

6. Real-device readiness.
   - Test supported Android/iOS browsers over HTTPS.
   - Geolocation permission accepted/denied, screen lock, app switching, intermittent data, battery use, stale GPS display and reconnection.
   - Chat reconnect and notification behavior.
   - Upload camera/gallery workflows with size limits.

7. Pilot design.
   - Start with one institution, selected routes, defined commute windows, trained operators and a small invited cohort.
   - Define support hours and incident escalation.
   - Provide participant onboarding, safety expectations, privacy notice and feedback channel for review.
   - Do not send invitations or enroll users without explicit authorization.

8. Pilot metrics.
   - Search-to-result rate.
   - Request acceptance rate and response time.
   - Accepted-to-completed ride rate.
   - Cancellation and no-show rate.
   - Weekly repeat passengers and drivers.
   - Notification failures.
   - SOS acknowledgement time.
   - Support and verification turnaround.
   - Collect minimum necessary analytics and document retention.

9. Release checklist.
   - Security review, dependency audit, data/privacy review, build provenance, rollback plan, smoke tests, operator training and go/no-go owner.
   - Prepare the checklist and artifacts locally; wait for explicit authorization at the final external deployment step.

EXIT CRITERIA
- Staging-equivalent deployment passes smoke and full ride E2E.
- Backup restore is demonstrated in isolation.
- Monitoring detects forced failures without leaking secrets.
- Real-device limitations are documented.
- Pilot scope, metrics, support process and rollback criteria are reviewable.
- No production change is made without explicit approval.
```

---

# Phase 8 Prompt — Evidence-Driven Growth

```text
GREENRIDE.AI PHASE 8 — EVIDENCE-DRIVEN GROWTH

PRECONDITION
A controlled pilot has produced trustworthy metrics and qualitative feedback. Do not implement this phase from assumptions alone.

GOAL
Choose and implement only the expansion that addresses a measured pilot problem while preserving safety, privacy and reliability.

STEP 1 — PILOT EVIDENCE REVIEW
- Summarize the largest funnel losses, reliability problems, support burdens and repeated user requests.
- Separate evidence from anecdotes.
- Propose at most three candidate initiatives.
- For each initiative define target users, problem, success metric, privacy/security cost, operational cost, technical dependencies and rollback path.
- Do not start implementation until the selected initiative is explicitly approved.

CANDIDATE A — NATURAL-LANGUAGE RIDE SEARCH
- Translate text such as “LJ gate to Iscon tomorrow around 8 with two seats” into the existing validated search contract.
- Always show parsed criteria before search.
- Never let generated output bypass hard filters or service validation.
- Provide deterministic fallback form editing.
- Measure completion speed and correction rate, not novelty.

CANDIDATE B — DEMAND FORECASTING
- Use aggregated/minimized historical searches and completed rides.
- Avoid exposing individual commute histories.
- Produce route/time demand bands for drivers and operators.
- Label forecasts as estimates and measure calibration.
- Do not use sensitive identity traits for ranking, eligibility or pricing.

CANDIDATE C — INSTALLABLE PWA
- Installable shell, safe update strategy and useful offline states.
- Cache only public/static shell assets and explicitly safe user data.
- Never cache ID documents, tokens, OTPs, SOS details or live precise location in an offline cache.
- Define background notification behavior within browser/platform limits.

CANDIDATE D — ROUTING PROVIDER
- Introduce a provider interface and self-hosted/free-first option.
- Add caching, request quotas, privacy review, timeout and fallback behavior.
- Measure match usefulness and detour error before adopting.

CANDIDATE E — CAMPUS REWARDS
- Add redemption only after an actual campus partner, inventory owner and fulfilment process exist.
- Use an immutable points ledger, idempotent redemption, balance checks and audit trail.
- Do not advertise rewards that cannot be fulfilled.

CANDIDATE F — PAYMENTS
- First define whether fare is an estimate, contribution or collected payment and confirm the institution’s permitted model.
- Require an explicit external provider decision, legal/financial review, refund/dispute rules and user authorization before integration.
- Never store raw card or bank credentials.
- This candidate is outside the minimum pilot unless evidence makes it necessary.

CANDIDATE G — MULTI-CAMPUS EXPANSION
- Add tenant/campus boundaries to users, admins, StudentMaster, rides, notifications, analytics and policies.
- Prevent cross-campus data leakage.
- Define campus-specific verification, geography, branding, operators and retention.
- Migrate the current single-campus data carefully.

UNIVERSAL IMPLEMENTATION RULES
- Create a measurable baseline before the change.
- Run a limited experiment with a rollback switch.
- Keep deterministic authorization and lifecycle rules authoritative.
- Do not call heuristics or generated text “AI accuracy” without validation.
- Update privacy, support and operational documentation.
- Run full regression, security review, builds and browser/device checks.

EXIT CRITERIA
- The selected initiative addresses a measured pilot issue.
- Its success metric improves without unacceptable safety, privacy, cost or reliability regression.
- The feature can be disabled or rolled back cleanly.
- Documentation and Project Brain record the evidence and decision.
```

---

# Final Maximum MVP Audit Prompt

Run this only after Phases 1–7 are complete. Phase 8 is optional.

```text
GREENRIDE.AI — FINAL CAMPUS MVP AUDIT

Audit the current source and running isolated/staging-equivalent application. Do not trust phase reports without reproducing their critical evidence.

VERIFY
1. Student registration, OTP, ID verification, login, refresh, logout and suspension.
2. Driver onboarding, document privacy, review, vehicle eligibility and expiry/revocation.
3. One-off and recurring ride publication, edit, skip and cancellation.
4. Discovery, explainable matching, saved routes and availability alerts.
5. Requests, atomic capacity, acceptance/rejection and notification delivery.
6. Boarding OTP, manifest privacy, ride start, GPS freshness, chat and completion.
7. Passenger/driver cancellation, seat restoration, rewards, carbon, history and rating.
8. SOS, reports, support cases, operator acknowledgement/escalation and audit history.
9. Admin MFA, permission matrix, session revocation and sensitive-data projections.
10. Mobile, accessibility, slow-network, offline/retry and session-expiry behavior.
11. Transaction-capable database readiness, private storage, indexes and migrations.
12. Monitoring, alerting, backups and an isolated restore test.

MANDATORY EVIDENCE
- Targeted security/concurrency/failure tests.
- Full isolated regression with suite exit codes.
- Backend TypeScript build.
- Frontend typecheck and production build.
- Separate driver/passenger/admin browser sessions completing the full journey.
- At least one supported Android and iOS browser check over HTTPS before a real pilot.
- No unhandled core-journey console errors.
- No public identity documents, secrets, fake data or misleading active controls.

REPORT EACH ITEM AS
- VERIFIED: direct current evidence exists.
- IMPLEMENTED, NOT MANUALLY VERIFIED: code/tests exist but required manual evidence is missing.
- INCOMPLETE: required behavior is missing or failing.
- BLOCKED: exact external dependency or authorization is identified.

FINAL VERDICT OPTIONS
- READY FOR CONTROLLED CAMPUS PILOT
- FUNCTIONALLY READY — OPERATIONAL BLOCKERS REMAIN
- NOT YET READY

Never use a stronger verdict than the evidence supports. Do not deploy, invite users, or change production without explicit user approval.
```

---

# Compact Progress Checklist

Use this section as the quick index when the repository contains too many files.

- [ ] Phase 1: transactions fail closed and documents are private
- [ ] Phase 2: full browser ride journey verified
- [ ] Phase 3: saved routes, recurring rides and alerts verified
- [ ] Phase 4: explainable practical matching and GPS freshness verified
- [ ] Phase 5: admin MFA, operations, SOS and audit verified
- [ ] Phase 6: notifications, settings, accessibility and mobile UX verified
- [ ] Phase 7: staging, monitoring, restore and pilot package verified
- [ ] Final maximum MVP audit completed
- [ ] Explicit user approval obtained before any production deployment or real-user invitation
- [ ] Phase 8 initiative selected only from pilot evidence

