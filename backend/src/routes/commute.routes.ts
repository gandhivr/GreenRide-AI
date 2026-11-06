import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireVerifiedDriver } from '../middleware/driverAccess.middleware.js';
import * as CommuteController from '../controllers/commute.controller.js';

const router = Router();

// ==========================================
// 1. SAVED COMMUTE ROUTES
// ==========================================
router.post('/saved-routes', authenticate, CommuteController.createSavedRoute);
router.get('/saved-routes', authenticate, CommuteController.getMySavedRoutes);
router.post('/saved-routes/reorder', authenticate, CommuteController.reorderSavedRoutes);
router.get('/saved-routes/:id', authenticate, CommuteController.getSavedRouteById);
router.patch('/saved-routes/:id', authenticate, CommuteController.updateSavedRoute);
router.delete('/saved-routes/:id', authenticate, CommuteController.deleteSavedRoute);

// ==========================================
// 2. RECURRING COMMUTE TEMPLATES (DRIVERS ONLY)
// ==========================================
router.post(
  '/profile',
  authenticate,
  requireVerifiedDriver,
  CommuteController.saveRegularCommuteProfile
);
router.get(
  '/profile',
  authenticate,
  requireVerifiedDriver,
  CommuteController.getMyCommuteProfile
);
router.post(
  '/recurring-templates/:id/exception',
  authenticate,
  requireVerifiedDriver,
  CommuteController.addScheduleException
);
router.post(
  '/recurring-templates',
  authenticate,
  requireVerifiedDriver,
  CommuteController.createRecurringTemplate
);
router.get(
  '/recurring-templates',
  authenticate,
  requireVerifiedDriver,
  CommuteController.getMyRecurringTemplates
);
router.post(
  '/recurring-templates/generate-rolling',
  authenticate,
  requireVerifiedDriver,
  CommuteController.triggerRollingGenerator
);
router.get(
  '/recurring-templates/:id',
  authenticate,
  requireVerifiedDriver,
  CommuteController.getRecurringTemplateById
);
router.get(
  '/recurring-templates/:id/occurrences',
  authenticate,
  requireVerifiedDriver,
  CommuteController.getTemplateOccurrences
);
router.patch(
  '/recurring-templates/:id/pause',
  authenticate,
  requireVerifiedDriver,
  CommuteController.pauseRecurringTemplate
);
router.patch(
  '/recurring-templates/:id/resume',
  authenticate,
  requireVerifiedDriver,
  CommuteController.resumeRecurringTemplate
);
router.post(
  '/recurring-templates/:id/skip-date',
  authenticate,
  requireVerifiedDriver,
  CommuteController.skipTemplateDate
);
router.delete(
  '/recurring-templates/:id',
  authenticate,
  requireVerifiedDriver,
  CommuteController.cancelRecurringTemplate
);

// ==========================================
// 3. PASSENGER AVAILABILITY ALERTS
// ==========================================
router.post('/ride-alerts', authenticate, CommuteController.createRideAlert);
router.get('/ride-alerts', authenticate, CommuteController.getMyRideAlerts);
router.patch('/ride-alerts/:id/toggle', authenticate, CommuteController.toggleRideAlert);
router.delete('/ride-alerts/:id', authenticate, CommuteController.deleteRideAlert);

// ==========================================
// 4. ARRIVAL COORDINATION ("I HAVE ARRIVED")
// ==========================================
router.post('/rides/:id/arrived', authenticate, requireVerifiedDriver, CommuteController.markDriverArrival);

export default router;
