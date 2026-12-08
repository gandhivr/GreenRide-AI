import { Request, Response } from 'express';
import { mustEnrollMfa } from '../services/mfa.service.js';
import { AuthService } from '../services/auth.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';

/**
 * The refresh token is SameSite=Strict: it is never sent on cross-site requests, so a hostile
 * page can't ride it to read tokens from /auth/refresh-token. The frontend (a different site
 * from the API) sends the refresh token explicitly in the request body instead.
 */
function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
  };
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie('refreshToken', token, { ...refreshCookieOptions(), maxAge: 7 * 24 * 60 * 60 * 1000 });
}

const PENDING_SIGNUP_HINT =
  'If you started signing up before, use the password from your first attempt — or use Forgot password after verifying.';

export class AuthController {
  /**
   * POST /api/auth/register/student
   */
  /**
   * POST /api/auth/register/student
   * Registers student and sends OTP code via email. Does not issue access tokens before verification.
   */
  static registerStudent = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { user } = await AuthService.registerStudent(req.body);

    sendResponse(res, 201, 'Account registered successfully. Verification code sent to email.', {
      user,
      isVerified: false,
      hint: PENDING_SIGNUP_HINT,
    });
  });

  /**
   * POST /api/auth/register/driver
   * Registers driver candidate and sends OTP code via email. Does not issue access tokens before verification.
   */
  static registerDriver = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { user } = await AuthService.registerDriver(req.body);

    sendResponse(res, 201, 'Driver registered successfully. Verification code sent to email.', {
      user,
      isVerified: false,
      hint: PENDING_SIGNUP_HINT,
    });
  });

  /**
   * POST /api/auth/login
   */
  static login = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body;
    const result = await AuthService.login(email, password);

    if ((result as any).mfaRequired) {
      sendResponse(res, 200, 'MFA verification required for administrator access', {
        mfaRequired: true,
        mfaToken: (result as any).mfaToken,
        user: result.user,
      });
      return;
    }

    const { user, tokens } = result;

    setRefreshCookie(res, tokens.refreshToken);

    sendResponse(res, 200, 'Logged in successfully', {
      user,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      // S4: an admin who must set up two-factor gets an enrolment-only session.
      ...((result as any).mfaEnrollmentRequired ? { mfaEnrollmentRequired: true } : {}),
    });
  });

  /**
   * POST /api/auth/logout
   */
  static logout = catchAsync(async (req: Request, res: Response): Promise<void> => {
    // Public route: an expired access token must not prevent revoking the refresh token.
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined;
    const refreshToken =
      (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) ||
      (typeof req.cookies?.refreshToken === 'string' && req.cookies.refreshToken) ||
      undefined;
    await AuthService.logoutWithTokens({ accessToken: bearer, refreshToken });

    res.clearCookie('refreshToken', refreshCookieOptions());
    sendResponse(res, 200, 'Logged out successfully');
  });

  /**
   * POST /api/auth/refresh-token
   */
  static refreshToken = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const incomingRefreshToken = req.body?.refreshToken || req.cookies?.refreshToken;

    if (!incomingRefreshToken) {
      throw new ApiError(401, 'Refresh token is required');
    }

    const tokens = await AuthService.refreshTokens(incomingRefreshToken);

    setRefreshCookie(res, tokens.refreshToken);

    sendResponse(res, 200, 'Tokens refreshed successfully', {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
  });

  /**
   * POST /api/auth/forgot-password
   */
  static forgotPassword = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;
    const result = await AuthService.forgotPassword(email);
    sendResponse(res, 200, result.message);
  });

  /**
   * POST /api/auth/resend-otp
   */
  static resendOtp = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;
    const result = await AuthService.resendOtp(email);
    sendResponse(res, 200, result.message);
  });

  /**
   * POST /api/auth/reset-password
   */
  static resetPassword = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email, otp, newPassword } = req.body;
    await AuthService.resetPassword(email, otp, newPassword);
    sendResponse(res, 200, 'Password has been reset successfully');
  });

  /**
   * POST /api/auth/verify-otp
   * Activates account and issues authenticated session cookies and access token
   */
  static verifyOtp = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email, otp } = req.body;
    const { user, tokens } = await AuthService.verifyOtp(email, otp);

    setRefreshCookie(res, tokens.refreshToken);

    sendResponse(res, 200, 'OTP verified successfully. Account is now active.', {
      user,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
  });

  /**
   * GET /api/auth/me
   */
  static getMe = catchAsync(async (req: Request, res: Response): Promise<void> => {
    sendResponse(res, 200, 'Current user profile fetched successfully', {
      user: req.user,
      effectiveAdminRole: req.user ? effectiveAdminRole(req.user) : undefined,
      ...(req.user && mustEnrollMfa(req.user) ? { mfaEnrollmentRequired: true } : {}),
    });
  });

  /**
   * POST /api/auth/complete-student-onboarding
   */
  static completeStudentOnboarding = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }
    const user = await AuthService.completeStudentOnboarding(req.user._id.toString());
    sendResponse(res, 200, 'Student onboarding completed successfully', { user });
  });

  /**
   * GET /api/auth/settings
   * Fetches profile, emergency contact, notification and UI preferences
   */
  static getUserSettings = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }
    const settings = await AuthService.getUserSettings(req.user._id.toString());
    sendResponse(res, 200, 'User settings retrieved successfully', settings);
  });

  /**
   * PATCH /api/auth/settings
   * Updates user profile fields, emergency contact, and preferences
   */
  static updateUserSettings = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }
    const settings = await AuthService.updateUserSettings(req.user._id.toString(), req.body);
    sendResponse(res, 200, 'User settings updated successfully', settings);
  });

  /**
   * POST /api/auth/sessions/revoke-others
   * Revokes all other active sessions and returns a fresh access token
   */
  static revokeOtherSessions = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }
    const result = await AuthService.revokeOtherSessions(req.user._id.toString());
    sendResponse(res, 200, 'All other sessions have been revoked', result);
  });
}
