import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { ADMIN_CAPABILITIES } from '../config/adminCapabilities.js';
import { AdminInsightsService, parseDashboardRange } from '../services/adminInsights.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';

/**
 * Admin insights: dashboard summary + carbon reports (admin phase 2).
 * Mounted at /api in app.ts.
 */
const router = Router();

router.get(
  '/admin/dashboard/summary',
  authenticate,
  requireAdminRole(...ADMIN_CAPABILITIES.dashboardRead),
  catchAsync(async (req: Request, res: Response) => {
    const range = parseDashboardRange(req.query.range);
    const data = await AdminInsightsService.dashboardSummary(range);
    sendResponse(res, 200, 'Dashboard summary retrieved successfully', data);
  })
);

router.get(
  '/admin/carbon/monthly',
  authenticate,
  requireAdminRole(...ADMIN_CAPABILITIES.carbonRead),
  catchAsync(async (req: Request, res: Response) => {
    const data = await AdminInsightsService.carbonMonthly(req.query.from, req.query.to);
    sendResponse(res, 200, 'Carbon report retrieved successfully', data);
  })
);

export default router;
