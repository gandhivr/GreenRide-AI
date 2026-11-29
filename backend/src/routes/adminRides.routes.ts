import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { ADMIN_CAPABILITIES } from '../config/adminCapabilities.js';
import { AdminRidesController } from '../controllers/adminRides.controller.js';

/**
 * Admin live rides monitor (admin phase 2).
 * Mounted at /api in app.ts. `/admin/rides/live` MUST stay registered before `/admin/rides/:id`.
 */
const router = Router();

router.get('/admin/rides/live', authenticate, requireAdminRole(...ADMIN_CAPABILITIES.ridesMonitor), AdminRidesController.live);
router.get('/admin/rides/:id', authenticate, requireAdminRole(...ADMIN_CAPABILITIES.ridesMonitor), AdminRidesController.detail);

export default router;
