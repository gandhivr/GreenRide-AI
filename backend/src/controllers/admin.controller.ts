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
import { z } from 'zod';
import { AnnouncementAudience } from '../models/announcement.model.js';
import { queueAnnouncementFanout } from '../services/announcementFanout.service.js';

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Title must be 3-200 characters').max(200, 'Title must be 3-200 characters'),
  body: z.string().trim().min(5, 'Body must be 5-2000 characters').max(2000, 'Body must be 5-2000 characters'),
  audience: z.nativeEnum(AnnouncementAudience),
  expiresAt: z
    .string()
    .datetime({ message: 'expiresAt must be an ISO date' })
    .transform((v) => new Date(v))
    .refine((d) => d.getTime() > Date.now(), 'expiresAt must be in the future')
    .optional(),
});

export class AdminController {
  // --- MFA FLOW ---

  /**
   * POST /api/admin/mfa/setup  { code? }
   * Initiate MFA setup for administrator account. With two-factor already on, `code` (a current
   * 6-digit code or an unused recovery code) is required and used up.
   */
  static setupMfa = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!._id.toString();
    const result = await MfaService.setupMfa(userId, req.body?.code);
    sendResponse(res, 200, 'MFA setup initiated. Scan QR code or enter secret.', result);
  });

  /**
   * POST /api/admin/mfa/verify  { code, mfaToken? }
   * Two uses, decided by the credential presented:
   *  - sign-in step 2: the short-lived mfaToken from /auth/login (body or Bearer) + a code from the
   *    active authenticator or a recovery code;
   *  - finishing enrolment: a normal admin access token + a code from the NEW (pending) secret.
   * Either way the account must still be an active admin and the token must not be revoked.
   */
  static verifyMfa = catchAsync(async (req: Request, res: Response) => {
    const { code, mfaToken } = req.body || {};
    if (!code) {
      throw new ApiError(400, 'Verification code is required');
    }
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined;

    let user;
    let method: 'totp' | 'recovery' | 'enrolment';
    let recoveryCodesLeft: number | undefined;
    const sessionToken = mfaToken || bearer;
    let loginStep: { userId: string; tokenVersion?: number } | null = null;
    try {
      loginStep = sessionToken ? verifyMfaSessionToken(sessionToken) : null;
    } catch {
      loginStep = null;
    }
    if (loginStep) {
      const current = await User.findById(loginStep.userId).select('tokenVersion');
      if (!current || (current.tokenVersion || 0) > (loginStep.tokenVersion ?? 0)) {
        throw new ApiError(401, 'This sign-in has expired. Please sign in again.');
      }
      const result = await MfaService.verifyLogin(loginStep.userId, String(code));
      user = result.user;
      method = result.method;
      recoveryCodesLeft = result.recoveryCodesLeft;
    } else if (bearer) {
      let decoded;
      try {
        decoded = verifyAccessToken(bearer);
      } catch {
        throw new ApiError(401, 'Invalid authentication or MFA session token');
      }
      const current = await User.findById(decoded.userId).select('tokenVersion mfaEnabled');
      if (!current || (current.tokenVersion || 0) > (decoded.tokenVersion ?? 0)) {
        throw new ApiError(401, 'Session has been revoked. Please log in again.');
      }
      if (current.mfaEnabled && !decoded.mfaVerified) {
        throw new ApiError(401, 'Two-factor authentication is required for this account. Please complete MFA verification.');
      }
      user = await MfaService.confirmEnrollment(decoded.userId, String(code));
      method = 'enrolment';
    } else {
      throw new ApiError(401, 'MFA session token or Bearer token is required');
    }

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
    // Only the refresh token is written: saving the loaded account could write back MFA fields that
    // were changed atomically meanwhile (a used recovery code coming back - review #2).
    await User.updateOne({ _id: user._id }, { $set: { refreshToken } });

    // Same cross-site cookie settings as normal logins (SameSite=None; Secure in production),
    // and the token is also returned in the body so admins can refresh like everyone else.
    setRefreshCookie(res, refreshToken);

    sendResponse(res, 200, method === 'enrolment' ? 'Two-factor authentication is now on' : 'MFA verification successful', {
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
      method,
      ...(method === 'recovery' ? { recoveryCodesLeft } : {}),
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
   * POST /api/admin/users/:id/mfa/reset  { reason }  (System Admin only)
   */
  static resetAdminMfa = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const user = await AdminService.resetAdminMfa(req.user!._id.toString(), req.params.id as string, req.body?.reason, req.ip);
    sendResponse(res, 200, 'Two-factor reset. The administrator must set it up again at next sign-in.', {
      user: { _id: user._id, fullName: user.fullName, mfaEnabled: user.mfaEnabled },
    });
  });

  /**
   * PATCH /api/admin/users/:id/name  { fullName, reason }
   */
  static correctUserName = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const { fullName, reason } = req.body || {};
    const user = await AdminService.correctUserName(req.user!._id.toString(), req.params.id as string, fullName, reason, req.ip);
    sendResponse(res, 200, 'Name corrected', { user: { _id: user._id, fullName: user.fullName } });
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
   * Persists the announcement, responds 201, then fans out to recipients in the background.
   */
  static createAnnouncement = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const input = createAnnouncementSchema.parse(req.body);
    const authorId = req.user!._id.toString();
    const announcement = await AdminService.createAnnouncement(authorId, input, req.ip);
    sendResponse(res, 201, 'Announcement published successfully', { announcement, fanout: 'queued' });
    queueAnnouncementFanout(announcement._id.toString());
  });

  /**
   * GET /api/admin/announcements (announcement managers)
   */
  static listAnnouncementsAdmin = catchAsync(async (_req: AuthenticatedRequest, res: Response) => {
    const announcements = await AdminService.listAnnouncementsForAdmin();
    sendResponse(res, 200, 'Announcements retrieved successfully', { announcements });
  });

  /**
   * GET /api/announcements (authenticated)
   * Audience is derived from the caller's role; the query string is ignored.
   */
  static getAnnouncements = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const announcements = await AdminService.getAnnouncementsForRole(req.user!.role);
    sendResponse(res, 200, 'Announcements retrieved successfully', { announcements });
  });

  /**
   * DELETE /api/admin/announcements/:id (archives; delivered copies are kept)
   */
  static archiveAnnouncement = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const announcementId = req.params.id as string;
    const adminId = req.user!._id.toString();
    const announcement = await AdminService.archiveAnnouncement(adminId, announcementId, req.ip);
    sendResponse(res, 200, 'Announcement archived successfully', { announcement });
  });
}
