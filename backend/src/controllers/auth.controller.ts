import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';

export class AuthController {
  /**
   * POST /api/auth/register/student
   */
  static registerStudent = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { user, tokens } = await AuthService.registerStudent(req.body);
    
    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    sendResponse(res, 201, 'Student registered successfully', {
      user,
      accessToken: tokens.accessToken,
    });
  });

  /**
   * POST /api/auth/register/driver
   */
  static registerDriver = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { user, tokens } = await AuthService.registerDriver(req.body);

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    sendResponse(res, 201, 'Driver registered successfully', {
      user,
      accessToken: tokens.accessToken,
    });
  });

  /**
   * POST /api/auth/login
   */
  static login = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body;
    const { user, tokens } = await AuthService.login(email, password);

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    sendResponse(res, 200, 'Logged in successfully', {
      user,
      accessToken: tokens.accessToken,
    });
  });

  /**
   * POST /api/auth/logout
   */
  static logout = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (req.user) {
      await AuthService.logout(req.user._id.toString());
    }

    res.clearCookie('refreshToken');
    sendResponse(res, 200, 'Logged out successfully');
  });

  /**
   * POST /api/auth/refresh-token
   */
  static refreshToken = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken;

    if (!incomingRefreshToken) {
      throw new ApiError(401, 'Refresh token is required');
    }

    const tokens = await AuthService.refreshTokens(incomingRefreshToken);

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    sendResponse(res, 200, 'Tokens refreshed successfully', {
      accessToken: tokens.accessToken,
    });
  });

  /**
   * POST /api/auth/forgot-password
   */
  static forgotPassword = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;
    const result = await AuthService.forgotPassword(email);
    sendResponse(res, 200, result.message, { otp: result.otp });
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
   */
  static verifyOtp = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const { email, otp } = req.body;
    const user = await AuthService.verifyOtp(email, otp);
    sendResponse(res, 200, 'OTP verified successfully', { user });
  });

  /**
   * GET /api/auth/me
   */
  static getMe = catchAsync(async (req: Request, res: Response): Promise<void> => {
    sendResponse(res, 200, 'Current user profile fetched successfully', {
      user: req.user,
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
   * POST /api/auth/complete-driver-onboarding
   */
  static completeDriverOnboarding = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'User is not authenticated');
    }
    const user = await AuthService.completeDriverOnboarding(req.user._id.toString());
    sendResponse(res, 200, 'Driver onboarding completed successfully', { user });
  });
}
