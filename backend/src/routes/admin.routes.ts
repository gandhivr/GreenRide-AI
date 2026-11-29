import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { User, UserRole, AdminRole } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { getAdminAnalytics } from '../controllers/analytics.controller.js';
import { AdminController } from '../controllers/admin.controller.js';
import { Ride } from '../models/ride.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';

const router = Router();

// --- 1. MFA ENDPOINTS ---
router.post('/admin/mfa/setup', authenticate, authorize(UserRole.ADMIN), AdminController.setupMfa);
router.post('/admin/mfa/verify', authRateLimiter, AdminController.verifyMfa);

// --- 2. ACCOUNT CONTROLS & RBAC ---
router.post(
  '/admin/users/:id/suspend',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SAFETY_OPERATOR),
  AdminController.suspendUser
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
router.post(
  '/admin/announcements',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SUPPORT_OPERATOR),
  AdminController.createAnnouncement
);

router.get('/announcements', AdminController.getAnnouncements);

router.delete(
  '/admin/announcements/:id',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN),
  AdminController.archiveAnnouncement
);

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
router.get(
  '/admin/users',
  authenticate,
  requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.SUPPORT_OPERATOR, AdminRole.VERIFICATION_REVIEWER),
  catchAsync(async (req, res) => {
    const page = Math.max(1, Math.min(100000, Number(req.query.page) || 1));
    const users = await User.find({})
      .select('fullName role adminRole accountStatus isVerified mfaEnabled createdAt')
      .sort({ _id: -1 })
      .skip((Math.floor(page) - 1) * 25)
      .limit(25);
    sendResponse(res, 200, 'Users', {
      users,
      page: Math.floor(page),
      pages: Math.ceil((await User.countDocuments()) / 25),
    });
  })
);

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
