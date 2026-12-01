import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import rateLimit from 'express-rate-limit';
import { mfaRateLimiter } from '../middleware/rateLimiter.js';
import { User, UserRole, AdminRole } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { getAdminAnalytics } from '../controllers/analytics.controller.js';
import { AdminController } from '../controllers/admin.controller.js';
import { AdminDriversController } from '../controllers/adminDrivers.controller.js';
import { AdminUsersController } from '../controllers/adminUsers.controller.js';
import { Ride } from '../models/ride.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ADMIN_CAPABILITIES } from '../config/adminCapabilities.js';
import { sendResponse } from '../utils/response.util.js';

const router = Router();

// --- 1. MFA ENDPOINTS ---
router.post('/admin/mfa/setup', authenticate, authorize(UserRole.ADMIN), AdminController.setupMfa);
router.post('/admin/mfa/verify', mfaRateLimiter, AdminController.verifyMfa);

// --- 2. ACCOUNT CONTROLS & RBAC ---
router.post(
  '/admin/users/:id/suspend',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SAFETY_OPERATOR),
  AdminController.suspendUser
);

router.post(
  '/admin/users/:id/mfa/reset',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN),
  AdminController.resetAdminMfa
);

router.patch(
  '/admin/users/:id/name',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.VERIFICATION_REVIEWER),
  AdminController.correctUserName
);

router.post(
  '/admin/users/:id/reactivate',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN),
  AdminController.reactivateUser
);

router.post(
  '/admin/users/:id/block',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN),
  AdminController.blockUser
);

// Driver directory (read-only)
const DRIVER_DIRECTORY_ROLES = [AdminRole.SYSTEM_ADMIN, AdminRole.VERIFICATION_REVIEWER, AdminRole.SAFETY_OPERATOR] as const;
router.get('/admin/drivers', authenticate, requireAdminRole(...DRIVER_DIRECTORY_ROLES), AdminDriversController.list);
router.get('/admin/drivers/:userId', authenticate, requireAdminRole(...DRIVER_DIRECTORY_ROLES), AdminDriversController.detail);

router.post(
  '/admin/drivers/:id/revoke',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SAFETY_OPERATOR, AdminRole.VERIFICATION_REVIEWER),
  AdminController.revokeDriverEligibility
);

router.post(
  '/admin/users/:id/role',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN),
  AdminController.setAdminRole
);

// --- 3. IMMUTABLE AUDIT LOGS (SYSTEM_ADMIN ONLY) ---
router.get(
  '/admin/audit-logs',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN),
  AdminController.getAuditLogs
);

// --- 4. USER REPORTING & SUPPORT CASES ---
// Any authenticated user can file a report
router.post('/support/cases', authenticate, AdminController.createSupportCase);

// Operators view and manage support cases
router.get(
  '/admin/support/cases',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SUPPORT_OPERATOR),
  AdminController.getSupportCases
);

router.patch(
  '/admin/support/cases/:id',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SUPPORT_OPERATOR),
  AdminController.updateSupportCase
);

// --- 5. CAMPUS ANNOUNCEMENTS ---
const announcementManagers = requireAdminRole(...ADMIN_CAPABILITIES.announcementsManage);
// Coarse per-admin guard; the exact 10/hour quota is enforced atomically in AdminService.createAnnouncement.
const announcementCreateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => `user:${String((req as any).user?._id ?? req.ip ?? 'unknown')}`,
  message: { success: false, message: 'Too many announcement requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});
router.post(
  '/admin/announcements',
  authenticate,
  announcementManagers,
  announcementCreateLimiter,
  AdminController.createAnnouncement
);
router.get('/admin/announcements', authenticate, announcementManagers, AdminController.listAnnouncementsAdmin);
router.delete('/admin/announcements/:id', authenticate, announcementManagers, AdminController.archiveAnnouncement);

// Users and admins read the announcements meant for their role.
router.get('/announcements', authenticate, AdminController.getAnnouncements);

// --- 6. VERIFICATION REVIEW QUEUE ---
router.get(
  '/admin/verifications/queue',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.VERIFICATION_REVIEWER),
  catchAsync(async (req, res) => {
    const status = (req.query.status as string) || VerificationLifecycleStatus.MANUAL_REVIEW;
    const profiles = await DriverProfile.find({ verificationStatus: status })
      .select('userId drivingLicenseNumber licenseExpiry verificationStatus verificationChecks mismatchReasons createdAt')
      .populate('userId', 'fullName email universityName enrollmentNumber')
      .sort({ createdAt: 1 })
      .limit(50);

    sendResponse(res, 200, 'Verification queue retrieved', { queue: profiles });
  })
);

// --- 7. CORE ANALYTICS & DIRECTORY ---
const USER_DIRECTORY_ROLES = [AdminRole.SYSTEM_ADMIN, AdminRole.SUPPORT_OPERATOR, AdminRole.VERIFICATION_REVIEWER, AdminRole.SAFETY_OPERATOR] as const;
router.get('/admin/users', authenticate, requireAdminRole(...USER_DIRECTORY_ROLES), AdminUsersController.list);
router.get('/admin/users/:id', authenticate, requireAdminRole(...USER_DIRECTORY_ROLES), AdminUsersController.detail);

router.get(
  '/admin/heatmap',
  authenticate,
  authorize(UserRole.ADMIN),
  catchAsync(async (req, res) => {
    const points = await Ride.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: '$source.location.coordinates', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 200 },
    ]);
    sendResponse(res, 200, 'Pickup density', {
      points: points
        .filter((p) => Array.isArray(p._id) && p._id.length === 2)
        .map((p) => ({ lng: p._id[0], lat: p._id[1], count: p.count })),
    });
  })
);

router.get('/admin/analytics', authenticate, authorize(UserRole.ADMIN), getAdminAnalytics);

export default router;
