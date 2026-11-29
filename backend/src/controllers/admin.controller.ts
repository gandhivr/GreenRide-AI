import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { AdminService } from '../services/admin.service.js';
import { MfaService } from '../services/mfa.service.js';
import { AuthService } from '../services/auth.service.js';
import { User, UserRole } from '../models/user.model.js';
import { generateAccessToken, generateRefreshToken, verifyMfaSessionToken, verifyAccessToken } from '../utils/jwt.util.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { setRefreshCookie } from './auth.controller.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import crypto from 'crypto';

export class AdminController {
  // --- MFA FLOW ---

  /**
   * POST /api/admin/mfa/setup
   * Initiate MFA setup for administrator account
   */
  static setupMfa = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!._id.toString();
    const result = await MfaService.setupMfa(userId);
    sendResponse(res, 200, 'MFA setup initiated. Scan QR code or enter secret.', result);
  });

  /**
   * POST /api/admin/mfa/verify
   * Verify TOTP code or recovery code.
   * Can accept either an active Bearer token OR a short-lived mfaSessionToken from login Step 1.
   */
  static verifyMfa = catchAsync(async (req: Request, res: Response) => {
    const { code, mfaToken } = req.body;
    if (!code) {
      throw new ApiError(400, 'Verification code is required');
    }

    let userId: string;
    let authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      // Authenticated session: can be MFA session token or regular access token
      const raw = authHeader.split(' ')[1];
      try {
        const decoded = verifyMfaSessionToken(raw);
        userId = decoded.userId;
      } catch {
        try {
          const decodedAccess = verifyAccessToken(raw);
          userId = decodedAccess.userId;
        } catch {
          throw new ApiError(401, 'Invalid authentication or MFA session token');
        }
      }
    } else if (mfaToken) {
      const decoded = verifyMfaSessionToken(mfaToken);
      userId = decoded.userId;
    } else {
      throw new ApiError(401, 'MFA session token or Bearer token is required');
    }

    const result = await MfaService.verifyCode(userId, code);
    const user = result.user;

    // Issue verified tokens with mfaVerified: true
    const accessToken = generateAccessToken({
      userId: user._id.toString(),
      role: user.role,
      adminRole: effectiveAdminRole(user),
      mfaVerified: true,
      tokenVersion: user.tokenVersion || 0,
    });
    const refreshToken = generateRefreshToken({
      userId: user._id.toString(),
      role: user.role,
      adminRole: effectiveAdminRole(user),
      mfaVerified: true,
      tokenVersion: user.tokenVersion || 0,
      jti: crypto.randomUUID(), // unique per issue so rotation invalidates older tokens
    } as any);

    user.refreshToken = refreshToken;
    await user.save();

    // Same cross-site cookie settings as normal logins (SameSite=None; Secure in production),
    // and the token is also returned in the body so admins can refresh like everyone else.
    setRefreshCookie(res, refreshToken);

    sendResponse(res, 200, 'MFA verification successful', {
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        adminRole: effectiveAdminRole(user),
        mfaEnabled: user.mfaEnabled,
      },
      accessToken,
      refreshToken,
      method: result.method,
    });
  });

  // --- ACCOUNT CONTROLS ---

  /**
   * POST /api/admin/users/:id/suspend
   */
  static suspendUser = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const { reason } = req.body;
    const targetUserId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const user = await AdminService.suspendUser(adminId, targetUserId, reason, req.ip);
    sendResponse(res, 200, 'User suspended successfully', { user });
  });

  /**
   * POST /api/admin/users/:id/reactivate
   */
  static reactivateUser = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const { reason } = req.body;
    const targetUserId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const user = await AdminService.reactivateUser(adminId, targetUserId, reason, req.ip);
    sendResponse(res, 200, 'User reactivated successfully', { user });
  });

  /**
   * POST /api/admin/users/:id/block
   */
  static blockUser = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const { reason } = req.body;
    const targetUserId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const user = await AdminService.blockUser(adminId, targetUserId, reason, req.ip);
    sendResponse(res, 200, 'User blocked successfully', { user });
  });

  /**
   * POST /api/admin/drivers/:id/revoke
   */
  static revokeDriverEligibility = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const { reason } = req.body;
    const targetDriverId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const result = await AdminService.revokeDriverEligibility(adminId, targetDriverId, reason, req.ip);
    sendResponse(res, 200, 'Driver eligibility revoked successfully', result);
  });

  /**
   * POST /api/admin/users/:id/role
   */
  static setAdminRole = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const { adminRole, reason } = req.body;
    const targetUserId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const user = await AdminService.setAdminRole(adminId, targetUserId, adminRole, reason, req.ip);
    sendResponse(res, 200, 'Admin role updated successfully', { user });
  });

  /**
   * GET /api/admin/audit-logs
   */
  static getAuditLogs = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const adminId = req.user!._id.toString();
    const result = await AdminService.getAuditLogs(adminId, req.query as any, req.ip);
    sendResponse(res, 200, 'Audit logs retrieved successfully', result);
  });

  // --- SUPPORT CASES ---

  /**
   * POST /api/support/cases
   * Authenticated user submits report/support case
   */
  static createSupportCase = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const reporterId = req.user!._id.toString();
    const supportCase = await AdminService.createSupportCase(reporterId, req.body);
    sendResponse(res, 201, 'Support case submitted successfully', { supportCase });
  });

  /**
   * GET /api/admin/support/cases
   */
  static getSupportCases = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const result = await AdminService.getSupportCases(req.query as any);
    sendResponse(res, 200, 'Support cases retrieved successfully', result);
  });

  /**
   * PATCH /api/admin/support/cases/:id
   */
  static updateSupportCase = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const caseId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const supportCase = await AdminService.updateSupportCase(adminId, caseId, req.body, req.ip);
    sendResponse(res, 200, 'Support case updated successfully', { supportCase });
  });

  // --- ANNOUNCEMENTS ---

  /**
   * POST /api/admin/announcements
   */
  static createAnnouncement = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const authorId = req.user!._id.toString();
    const announcement = await AdminService.createAnnouncement(authorId, req.body, req.ip);
    sendResponse(res, 201, 'Announcement published successfully', { announcement });
  });

  /**
   * GET /api/announcements
   * Public/Student/Driver view of published announcements
   */
  static getAnnouncements = catchAsync(async (req: Request, res: Response) => {
    const targetAudience = (req.query.audience as string) || undefined;
    const isStaff = (req as AuthenticatedRequest).user?.role === UserRole.ADMIN;
    const announcements = await AdminService.getAnnouncements(targetAudience, isStaff);
    sendResponse(res, 200, 'Announcements retrieved successfully', { announcements });
  });

  /**
   * DELETE /api/admin/announcements/:id
   */
  static archiveAnnouncement = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const announcementId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const announcement = await AdminService.archiveAnnouncement(adminId, announcementId, req.ip);
    sendResponse(res, 200, 'Announcement archived successfully', { announcement });
  });
}
