import { Router, Request, Response, NextFunction } from 'express';
import { SosController } from '../controllers/sos.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { AdminRole } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sosEnabled, SOS_REMOVED_MESSAGE } from '../config/sos.js';

const router = Router();

/**
 * College decision (9 Dec 2026): while SOS is off, every SOS endpoint answers 410 `SOS_REMOVED` for
 * everyone (signed in or not), before any other check. It runs per route, never as `router.use`,
 * because this router is mounted on `/api` and must not touch other requests.
 */
const sosSwitch = (_req: Request, _res: Response, next: NextFunction) =>
  sosEnabled() ? next() : next(ApiError.withCode(410, SOS_REMOVED_MESSAGE, 'SOS_REMOVED'));

/**
 * Passenger / Driver: Trigger Emergency SOS on an active/eligible ride
 */
router.post('/rides/:rideId/sos', sosSwitch, authenticate, SosController.triggerSOS);

/**
 * Student / Driver: Trigger Emergency SOS with no ride attached
 */
router.post('/sos', sosSwitch, authenticate, SosController.triggerStandaloneSOS);

/**
 * Safety Operator / Admin: List active (non-terminal) SOS incidents
 */
router.get(
  '/sos/active',
  sosSwitch,
  authenticate,
  requireAdminRole(AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN),
  SosController.getActiveIncidents
);

/**
 * Student / Driver: their open SOS (or one closed in the last 24 h), with stage evidence.
 */
router.get('/sos/mine', sosSwitch, authenticate, SosController.getMine);

/**
 * Safety/System admin or incident owner: Retrieve emergency incident details
 */
router.get('/sos/:id', sosSwitch, authenticate, SosController.getIncidentById);

/**
 * Safety Operator / Admin: Acknowledge active incident
 */
router.patch(
  '/sos/:id/acknowledge',
  sosSwitch,
  authenticate,
  requireAdminRole(AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN),
  SosController.acknowledgeIncident
);

/**
 * Safety Operator / Admin: Resolve active incident with resolution notes
 */
router.patch(
  '/sos/:id/resolve',
  sosSwitch,
  authenticate,
  requireAdminRole(AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN),
  SosController.resolveIncident
);

export default router;
