# RideService

> 13 nodes · cohesion 0.33

## Key Concepts

- **RideService** (12 connections) — `backend/src/services/ride.service.ts`
- **IRide** (10 connections) — `backend/src/models/ride.model.ts`
- **runPhase3AQA()** (10 connections) — `backend/src/scripts/test-phase3a-rides.ts`
- **.createRide()** (5 connections) — `backend/src/services/ride.service.ts`
- **.searchRides()** (5 connections) — `backend/src/services/ride.service.ts`
- **.updateRide()** (5 connections) — `backend/src/services/ride.service.ts`
- **.completeRide()** (4 connections) — `backend/src/services/ride.service.ts`
- **.startRide()** (4 connections) — `backend/src/services/ride.service.ts`
- **.deleteRide()** (3 connections) — `backend/src/services/ride.service.ts`
- **.getMyRides()** (3 connections) — `backend/src/services/ride.service.ts`
- **.getRideById()** (3 connections) — `backend/src/services/ride.service.ts`
- **.autoExpireOutdatedRides()** (3 connections) — `backend/src/services/rideCron.service.ts`
- **.findNearbyRides()** (2 connections) — `backend/src/services/ride.service.ts`

## Relationships

- [test-phase2-database.ts](test-phase2-database.ts.md) (6 shared connections)
- [ApiError](ApiError.md) (6 shared connections)
- [ride.validation.ts](ride.validation.ts.md) (3 shared connections)
- [ride.model.ts](ride.model.ts.md) (1 shared connections)
- [driverVerification.controller.ts](driverVerification.controller.ts.md) (1 shared connections)

## Source Files

- `backend/src/models/ride.model.ts`
- `backend/src/scripts/test-phase3a-rides.ts`
- `backend/src/services/ride.service.ts`
- `backend/src/services/rideCron.service.ts`

## Audit Trail

- EXTRACTED: 43 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*