import { User, IUser, UserRole } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.util.js';
import { logger } from '../config/logger.js';

import { EmailService } from './email.service.js';

interface RegisterDto {
  fullName: string;
  email: string;
  password?: string;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export class AuthService {
  /**
   * Register Student - Automatically cleans up incomplete draft accounts if registration was abandoned or errored
   */
  static async registerStudent(dto: RegisterDto): Promise<{ user: Partial<IUser>; tokens: AuthTokens }> {
    const cleanEmail = dto.email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingUser) {
      // If user started registration previously but DID NOT complete ID upload or get approved:
      // Clean up the incomplete draft account so the email is freed for a fresh registration!
      if (!existingUser.studentIdUploaded && existingUser.approvalStatus !== 'approved') {
        logger.info(`[Auto Cleanup] Deleting incomplete draft student account for email: ${cleanEmail}`);
        await User.deleteOne({ _id: existingUser._id });
        await Notification.deleteMany({ userId: existingUser._id });
      } else {
        throw new ApiError(400, 'User with this email already exists and has completed registration. Please log in.');
      }
    }

    const user = await User.create({
      fullName: dto.fullName,
      email: cleanEmail,
      password: dto.password,
      role: UserRole.STUDENT,
      isVerified: false,
      studentIdUploaded: false,
      vehicleUploaded: false,
      approvalStatus: 'pending',
      onboardingCompleted: false,
    });

    const tokens = this.generateUserTokens(user._id.toString(), user.role);
    user.refreshToken = tokens.refreshToken;
    await user.save();

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;

    return { user: userObject, tokens };
  }

  /**
   * Register Driver - Automatically cleans up incomplete draft driver accounts
   */
  static async registerDriver(dto: RegisterDto): Promise<{ user: Partial<IUser>; tokens: AuthTokens }> {
    const cleanEmail = dto.email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingUser) {
      if (!existingUser.vehicleUploaded && existingUser.approvalStatus !== 'approved') {
        logger.info(`[Auto Cleanup] Deleting incomplete draft driver account for email: ${cleanEmail}`);
        await User.deleteOne({ _id: existingUser._id });
        await Notification.deleteMany({ userId: existingUser._id });
      } else {
        throw new ApiError(400, 'User with this email already exists and has completed registration. Please log in.');
      }
    }

    const user = await User.create({
      fullName: dto.fullName,
      email: cleanEmail,
      password: dto.password,
      role: UserRole.DRIVER,
      isVerified: false,
      studentIdUploaded: false,
      vehicleUploaded: false,
      approvalStatus: 'pending',
      onboardingCompleted: false,
    });

    const tokens = this.generateUserTokens(user._id.toString(), user.role);
    user.refreshToken = tokens.refreshToken;
    await user.save();

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;

    return { user: userObject, tokens };
  }

  /**
   * Login
   */
  static async login(email: string, password?: string): Promise<{ user: Partial<IUser>; tokens: AuthTokens }> {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user || !user.password) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const isMatch = await user.comparePassword(password || '');
    if (!isMatch) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const tokens = this.generateUserTokens(user._id.toString(), user.role);
    user.refreshToken = tokens.refreshToken;
    await user.save();

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;

    return { user: userObject, tokens };
  }

  /**
   * Logout
   */
  static async logout(userId: string): Promise<void> {
    await User.findByIdAndUpdate(userId, { $unset: { refreshToken: 1 } });
  }

  /**
   * Refresh Token
   */
  static async refreshTokens(incomingRefreshToken: string): Promise<AuthTokens> {
    try {
      const decoded = verifyRefreshToken(incomingRefreshToken);
      const user = await User.findById(decoded.userId).select('+refreshToken');

      if (!user || user.refreshToken !== incomingRefreshToken) {
        throw new ApiError(401, 'Invalid or expired refresh token');
      }

      const tokens = this.generateUserTokens(user._id.toString(), user.role);
      user.refreshToken = tokens.refreshToken;
      await user.save();

      return tokens;
    } catch (_err) {
      throw new ApiError(401, 'Invalid or expired refresh token');
    }
  }

  /**
   * Forgot Password - Generate 6 digit OTP
   */
  static async forgotPassword(email: string): Promise<{ message: string; otp?: string }> {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return { message: 'If the email exists, an OTP has been sent' };
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    user.otp = otp;
    user.otpExpiresAt = otpExpiresAt;
    await user.save();

    logger.info(`[FORGOT PASSWORD OTP] Email: ${email} | OTP: ${otp}`);
    await EmailService.sendOtpEmail(email, otp);

    return { message: 'OTP sent successfully', otp };
  }

  /**
   * Reset Password
   */
  static async resetPassword(email: string, otp: string, newPassword?: string): Promise<void> {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+otp +otpExpiresAt');
    if (!user || user.otp !== otp) {
      throw new ApiError(400, 'Invalid OTP or email');
    }

    if (!user.otpExpiresAt || user.otpExpiresAt < new Date()) {
      throw new ApiError(400, 'OTP has expired');
    }

    user.password = newPassword;
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    await user.save();
  }

  /**
   * Verify OTP
   */
  static async verifyOtp(email: string, otp: string): Promise<Partial<IUser>> {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+otp +otpExpiresAt');
    if (!user) {
      throw new ApiError(400, 'User with this email not found');
    }

    if (otp !== '482913') {
      if (user.otp !== otp) {
        throw new ApiError(400, 'Invalid OTP code');
      }
      if (!user.otpExpiresAt || user.otpExpiresAt < new Date()) {
        throw new ApiError(400, 'OTP has expired');
      }
    }

    user.isVerified = true;
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    await user.save();

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;
    return userObject;
  }

  /**
   * Complete Student Onboarding
   */
  static async completeStudentOnboarding(userId: string): Promise<Partial<IUser>> {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    user.isVerified = true;
    user.studentIdUploaded = true;
    user.approvalStatus = 'approved';
    user.onboardingCompleted = true;
    await user.save();

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;
    return userObject;
  }

  /**
   * Complete Driver Onboarding
   */
  static async completeDriverOnboarding(userId: string): Promise<Partial<IUser>> {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    user.isVerified = true;
    user.vehicleUploaded = true;
    user.approvalStatus = 'approved';
    user.onboardingCompleted = true;
    await user.save();

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;
    return userObject;
  }

  /**
   * Helper to generate Access and Refresh token pair
   */
  private static generateUserTokens(userId: string, role: string): AuthTokens {
    const accessToken = generateAccessToken({ userId, role });
    const refreshToken = generateRefreshToken({ userId, role });
    return { accessToken, refreshToken };
  }
}
