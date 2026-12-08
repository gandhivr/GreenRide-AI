import { Router } from 'express';
import { SosController } from '../controllers/sos.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { AdminRole } from '../models/user.model.js';

const router = Router();

/**
 * Passenger / Driver: Trigger Emergency SOS on an active/eligible ride
 */
router.post('/rides/:rideId/sos', authenticate, SosController.triggerSOS);

/**
 * Student / Driver: Trigger Emergency SOS with no ride attached
 */
router.post('/sos', authenticate, SosController.triggerStandaloneSOS);

/**
 * Safety Operator / Admin: List active (non-terminal) SOS incidents
 */
router.get(
  '/sos/active',
  authenticate,
  requireAdminRole(AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN),
  SosController.getActiveIncidents
);

/**
 * Student / Driver: their open SOS (or one closed in the last 24 h), with stage evidence.
 */
router.get('/sos/mine', authenticate, SosController.getMine);

/**
 * Safety/System admin or incident owner: Retrieve emergency incident details
 */
router.get('/sos/:id', authenticate, SosController.getIncidentById);

/**
 * Safety Operator / Admin: Acknowledge active incident
 */
router.patch(
  '/sos/:id/acknowledge',
  authenticate,
  requireAdminRole(AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN),
  SosController.acknowledgeIncident
);

/**
 * Safety Operator / Admin: Resolve active incident with resolution notes
 */
router.patch(
  '/sos/:id/resolve',
  authenticate,
  requireAdminRole(AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN),
  SosController.resolveIncident
);

export default router;
