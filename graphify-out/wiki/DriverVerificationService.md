# DriverVerificationService

> 28 nodes · cohesion 0.08

## Key Concepts

- **DriverVerificationService** (11 connections) — `backend/src/services/driverVerification.service.ts`
- **.evaluateDriverVerification()** (8 connections) — `backend/src/services/driverVerification.service.ts`
- **community.model.ts** (7 connections) — `backend/src/models/community.model.ts`
- **NotificationPriority** (6 connections) — `backend/src/models/notification.model.ts`
- **runPhase2bQA()** (6 connections) — `backend/src/scripts/test-phase2b-driver-verification.ts`
- **n8nWebhook.service.ts** (6 connections) — `backend/src/services/n8nWebhook.service.ts`
- **ratingReview.model.ts** (5 connections) — `backend/src/models/ratingReview.model.ts`
- **runZeroFalsePositiveAudit()** (4 connections) — `backend/src/scripts/test-phase2b-zero-false-positive.ts`
- **.calculateNameSimilarity()** (4 connections) — `backend/src/services/driverVerification.service.ts`
- **N8nWebhookService** (4 connections) — `backend/src/services/n8nWebhook.service.ts`
- **runStudentIdentityBindingTest()** (3 connections) — `backend/src/scripts/test-phase2b-student-identity-binding.ts`
- **.normalizeName()** (3 connections) — `backend/src/services/driverVerification.service.ts`
- **.reviewDriverVerification()** (3 connections) — `backend/src/services/driverVerification.service.ts`
- **Community** (2 connections) — `backend/src/models/community.model.ts`
- **RatingReview** (2 connections) — `backend/src/models/ratingReview.model.ts`
- **.getPendingDriverVerifications()** (2 connections) — `backend/src/services/driverVerification.service.ts`
- **.triggerWebhook()** (2 connections) — `backend/src/services/n8nWebhook.service.ts`
- **announcementSchema** (1 connections) — `backend/src/models/community.model.ts`
- **communitySchema** (1 connections) — `backend/src/models/community.model.ts`
- **IAnnouncement** (1 connections) — `backend/src/models/community.model.ts`
- **ICommunity** (1 connections) — `backend/src/models/community.model.ts`
- **HIGH** (1 connections) — `backend/src/models/notification.model.ts`
- **LOW** (1 connections) — `backend/src/models/notification.model.ts`
- **MEDIUM** (1 connections) — `backend/src/models/notification.model.ts`
- **URGENT** (1 connections) — `backend/src/models/notification.model.ts`
- *... and 3 more nodes in this community*

## Relationships

- [test-phase2-database.ts](test-phase2-database.ts.md) (19 shared connections)
- [mongoose](mongoose.md) (3 shared connections)
- [driverVerification.controller.ts](driverVerification.controller.ts.md) (3 shared connections)
- [ApiError](ApiError.md) (3 shared connections)
- [logger.ts](logger.ts.md) (1 shared connections)

## Source Files

- `backend/src/models/community.model.ts`
- `backend/src/models/notification.model.ts`
- `backend/src/models/ratingReview.model.ts`
- `backend/src/scripts/test-phase2b-driver-verification.ts`
- `backend/src/scripts/test-phase2b-student-identity-binding.ts`
- `backend/src/scripts/test-phase2b-zero-false-positive.ts`
- `backend/src/services/driverVerification.service.ts`
- `backend/src/services/n8nWebhook.service.ts`

## Audit Trail

- EXTRACTED: 59 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*