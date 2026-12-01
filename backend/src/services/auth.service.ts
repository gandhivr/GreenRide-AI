import crypto from 'crypto';
import { User, IUser, UserRole, AccountStatus } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  verifyAccessToken,
  generateMfaSessionToken,
  type TokenPayload,
} from '../utils/jwt.util.js';
import { logger } from '../config/logger.js';

import { isAccountActive } from './accessPolicy.service.js';
import { EmailService } from './email.service.js';
import { applyConfiguredAdmin } from './demoAccountLockdown.service.js';

/**
 * Only college email addresses may register.
 * ALLOWED_EMAIL_DOMAINS="ljku.edu.in,other-college.ac.in" (subdomains such as mail.ljku.edu.in match).
 * In production it defaults to ljku.edu.in; in development/test it is open unless configured,
 * so local demo/test accounts keep working.
 */
function assertAllowedEmailDomain(email: string): void {
  const configured = (process.env.ALLOWED_EMAIL_DOMAINS || '').trim();
  const list = configured || (process.env.NODE_ENV === 'production' ? 'ljku.edu.in' : '');
  if (!list) return;
  const domain = email.split('@')[1] || '';
  const allowed = list
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean)
    .some((d) => domain === d || domain.endsWith(`.${d}`));
  if (!allowed) {
    throw new ApiError(400, 'Please register with your official college email address.');
  }
}

/** Constant-time OTP comparison so response timing can't leak how many digits matched. */
function safeOtpEquals(expected: string, provided: string): boolean {
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(provided ?? ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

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
   * Minimal registration response built only from the SUBMITTED data. New and pending accounts
   * return the identical shape so the response can't be used to tell them apart or to read
   * anything stored for a pending account.
   */
  private static registrationResponse(dto: RegisterDto, cleanEmail: string, role: UserRole): { user: Partial<IUser> } {
    return { user: { email: cleanEmail, fullName: dto.fullName.trim(), role } };
  }

  /**
   * Re-issue a verification OTP for an existing unverified account without altering its name or
   * credentials. Inside the 60s cooldown it silently succeeds without sending another email, so
   * the response never reveals that a pending account exists.
   */
  private static async reissuePendingOtp(
    existingUser: IUser,
    cleanEmail: string,
    dto: RegisterDto,
    role: UserRole
  ): Promise<{ user: Partial<IUser> }> {
    const response = this.registrationResponse(dto, cleanEmail, role);
    const now = new Date();
    if (existingUser.otpLastSentAt && now.getTime() - existingUser.otpLastSentAt.getTime() < 60_000) {
      return response;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    existingUser.otp = otp;
    existingUser.otpExpiresAt = new Date(now.getTime() + 10 * 60 * 1000);
    existingUser.otpLastSentAt = now;
    existingUser.otpAttempts = 0;
    existingUser.otpLockoutUntil = undefined;
    await existingUser.save();

    return response;
  }

  /**
   * Register Student - Automatically cleans up incomplete draft accounts if registration was abandoned
   * Strictly delivers OTP via email service without issuing access tokens before verification
   */
  static async registerStudent(dto: RegisterDto): Promise<{ user: Partial<IUser> }> {
    const cleanEmail = dto.email.trim().toLowerCase();
    assertAllowedEmailDomain(cleanEmail);
    const existingUser = await User.findOne({ email: cleanEmail }).select('+otpLastSentAt');

    if (existingUser) {
      if (existingUser.isVerified) {
        throw new ApiError(400, 'An account already exists with this email. Please sign in instead.');
      }
      // Pending sign-up: never delete it or touch its name/credentials (that would let a third
      // party hijack or wipe someone else's registration). Just (re)send a fresh code.
      return this.reissuePendingOtp(existingUser, cleanEmail, dto, UserRole.STUDENT);
    }

    // Generate 6-digit cryptographically secure verification OTP (10 min expiry)
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const otpLastSentAt = new Date();

    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    await User.create({
      fullName: dto.fullName.trim(),
      email: cleanEmail,
      password: dto.password,
      role: UserRole.STUDENT,
      isVerified: false,
      studentIdUploaded: false,
      vehicleUploaded: false,
      approvalStatus: 'pending',
      onboardingCompleted: false,
      accountStatus: AccountStatus.ACTIVE,
      otp,
      otpExpiresAt,
      otpLastSentAt,
      otpAttempts: 0,
    });

    return this.registrationResponse(dto, cleanEmail, UserRole.STUDENT);
  }

  /**
   * Register Driver - Automatically cleans up incomplete draft driver accounts
   * Strictly delivers OTP via email service without issuing access tokens before verification
   */
  static async registerDriver(dto: RegisterDto): Promise<{ user: Partial<IUser> }> {
    const cleanEmail = dto.email.trim().toLowerCase();
    assertAllowedEmailDomain(cleanEmail);
    const existingUser = await User.findOne({ email: cleanEmail }).select('+otpLastSentAt');

    if (existingUser) {
      if (existingUser.isVerified) {
        throw new ApiError(400, 'An account already exists with this email. Please sign in to upgrade to a Driver.');
      }
      // Pending sign-up: never delete it or touch its name/credentials (that would let a third
      // party hijack or wipe someone else's registration). Just (re)send a fresh code.
      return this.reissuePendingOtp(existingUser, cleanEmail, dto, UserRole.DRIVER);
    }

    // Generate 6-digit cryptographically secure verification OTP (10 min expiry)
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const otpLastSentAt = new Date();

    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    await User.create({
      fullName: dto.fullName.trim(),
      email: cleanEmail,
      password: dto.password,
      role: UserRole.DRIVER,
      isVerified: false,
      studentIdUploaded: false,
      vehicleUploaded: false,
      approvalStatus: 'pending',
      onboardingCompleted: false,
      accountStatus: AccountStatus.ACTIVE,
      otp,
      otpExpiresAt,
      otpLastSentAt,
      otpAttempts: 0,
    });

    return this.registrationResponse(dto, cleanEmail, UserRole.DRIVER);
  }

  /**
   * Login
   */
  static async login(email: string, password?: string): Promise<{ user: Partial<IUser>; tokens: AuthTokens }> {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password +mfaSecret');
    if (!user || !user.password) {
      throw new ApiError(401, 'Invalid email or password');
    }

    const isMatch = await user.comparePassword(password || '');
    if (!isMatch) {
      throw new ApiError(401, 'Invalid email or password');
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new ApiError(403, `Account access is ${user.accountStatus}. Contact support for assistance.`);
    }

    // ADMIN_EMAILS: a listed, verified account becomes System Admin on sign-in (no restart needed).
    if (applyConfiguredAdmin(user)) {
      await user.save();
      logger.info(`[Admin Bootstrap] Granted System Admin rights to ${user.email} at sign-in.`);
    }

    if (user.role === UserRole.ADMIN && user.mfaEnabled && user.mfaSecret) {
      const mfaToken = generateMfaSessionToken({ userId: user._id.toString(), email: user.email });
      const userObject = user.toObject();
      delete userObject.password;
      delete userObject.refreshToken;
      return {
        user: userObject,
        mfaRequired: true,
        mfaToken,
      } as any;
    }

    const tokens = this.generateUserTokens(user._id.toString(), user.role, user.tokenVersion);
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
   * Best-effort logout that works without a valid session: revokes the stored refresh token if a
   * valid access token identifies the user, or if the supplied refresh token verifies and is the
   * stored one. Never throws for bad tokens.
   */
  static async logoutWithTokens(tokens: { accessToken?: string; refreshToken?: string }): Promise<void> {
    if (tokens.accessToken) {
      try {
        const decoded = verifyAccessToken(tokens.accessToken);
        await this.logout(decoded.userId);
        return;
      } catch {
        // expired/invalid access token: fall through to the refresh token
      }
    }
    if (tokens.refreshToken) {
      try {
        const decoded = verifyRefreshToken(tokens.refreshToken);
        await User.updateOne(
          { _id: decoded.userId, refreshToken: tokens.refreshToken },
          { $unset: { refreshToken: 1 } }
        );
      } catch {
        // invalid refresh token: nothing to revoke
      }
    }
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

      if ((decoded.tokenVersion || 0) < (user.tokenVersion || 0)) {
        throw new ApiError(401, 'Invalid or expired refresh token');
      }

      if (!isAccountActive(user)) {
        throw new ApiError(403, `Account access is ${user.accountStatus}`);
      }

      // adminRole always comes from the DB (a demoted admin must not keep the old role in a
      // refreshed token). mfaVerified only carries over for admins: a refresh token is only issued
      // after MFA succeeded, so the claim is safe to keep. Never add new claims.
      const isAdmin = user.role === UserRole.ADMIN;
      const tokens = this.generateUserTokens(user._id.toString(), user.role, user.tokenVersion, {
        adminRole: effectiveAdminRole(user),
        mfaVerified: isAdmin && decoded.mfaVerified === true,
      });
      user.refreshToken = tokens.refreshToken;
      await user.save();

      return tokens;
    } catch (_err) {
      if (_err instanceof ApiError) {
        throw _err;
      }
      throw new ApiError(401, 'Invalid or expired refresh token');
    }
  }

  /**
   * Forgot Password - Generate 6 digit OTP
   */
  static async forgotPassword(email: string): Promise<{ message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail }).select('+otpLastSentAt +otpLockoutUntil');
    if (!user) {
      return { message: 'If the email exists, an OTP has been sent' };
    }

    const now = new Date();
    // Requesting a fresh code must not clear an active brute-force lockout.
    if (user.otpLockoutUntil && user.otpLockoutUntil > now) {
      throw new ApiError(429, 'Too many failed attempts. Please try again later.');
    }
    if (user.otpLastSentAt && now.getTime() - user.otpLastSentAt.getTime() < 60_000) {
      throw new ApiError(429, 'Please wait before requesting another verification code.');
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    user.otp = otp;
    user.otpExpiresAt = otpExpiresAt;
    user.otpLastSentAt = now;
    user.otpAttempts = 0;
    user.otpLockoutUntil = undefined;
    await user.save();

    logger.info(`[FORGOT PASSWORD OTP] Reset code generated for ${cleanEmail}`);
    return { message: 'OTP sent successfully' };
  }

  /**
   * Resend Verification OTP
   * Strictly delivers OTP via email service without exposing code in API response
   */
  static async resendOtp(email: string): Promise<{ message: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail }).select('+otp +otpExpiresAt +otpLastSentAt +otpAttempts +otpLockoutUntil');

    if (!user) {
      return { message: 'If an account exists with this email, a verification code has been sent.' };
    }

    if (user.isVerified) {
      throw new ApiError(400, 'This account is already verified. Please sign in.');
    }

    // Backend Rate Limiting Cooldown: 60 Seconds
    const now = new Date();
    if (user.otpLastSentAt && now.getTime() - user.otpLastSentAt.getTime() < 60_000) {
      throw new ApiError(429, 'Please wait before requesting another verification code.');
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    user.otp = otp;
    user.otpExpiresAt = otpExpiresAt;
    user.otpLastSentAt = now;
    user.otpAttempts = 0;
    user.otpLockoutUntil = undefined;
    await user.save();

    logger.info(`[RESEND OTP] New verification code generated for ${cleanEmail}`);
    return { message: 'Verification code resent successfully' };
  }

  /**
   * Reset Password
   */
  static async resetPassword(email: string, otp: string, newPassword?: string): Promise<void> {
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
      '+otp +otpExpiresAt +otpAttempts +otpLockoutUntil +refreshToken'
    );
    if (!user) {
      throw new ApiError(400, 'Invalid OTP or email');
    }

    const now = new Date();
    if (user.otpLockoutUntil && user.otpLockoutUntil > now) {
      throw new ApiError(429, 'Too many failed attempts. Please request a new code later.');
    }

    if (!user.otp || !user.otpExpiresAt || user.otpExpiresAt < now) {
      throw new ApiError(400, 'OTP has expired. Request a new code.');
    }

    if (!safeOtpEquals(user.otp, otp)) {
      // Brute-force protection: 5 wrong guesses burns the code and locks resets for 15 min,
      // so an attacker gets at most 5 guesses per emailed code (1-in-200,000 odds).
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= 5) {
        user.otp = undefined;
        user.otpExpiresAt = undefined;
        user.otpLockoutUntil = new Date(now.getTime() + 15 * 60 * 1000);
        await user.save();
        throw new ApiError(429, 'Too many incorrect attempts. Request a new code in 15 minutes.');
      }
      await user.save();
      throw new ApiError(400, 'Invalid OTP or email');
    }

    user.password = newPassword;
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    user.otpAttempts = 0;
    user.otpLockoutUntil = undefined;
    // A password reset must log out every existing session (e.g. a stolen phone or token).
    user.refreshToken = undefined;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
  }

  /**
   * Verify OTP - Activates Account and Issues Authenticated Tokens
   */
  static async verifyOtp(email: string, otp: string): Promise<{ user: Partial<IUser>; tokens: AuthTokens }> {
    const cleanEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: cleanEmail }).select('+otp +otpExpiresAt +otpAttempts +otpLockoutUntil');
    if (!user) {
      throw new ApiError(400, 'User with this email not found');
    }

    const now = new Date();

    // Check Lockout Status
    if (user.otpLockoutUntil && user.otpLockoutUntil > now) {
      throw new ApiError(429, 'Too many failed attempts. Please wait before trying again or request a new code.');
    }

    // Check Expiration Status
    if (!user.otpExpiresAt || user.otpExpiresAt < now) {
      throw new ApiError(400, 'This OTP has expired. Request a new OTP.');
    }

    // Check OTP Match (constant-time)
    if (!user.otp || !safeOtpEquals(user.otp, otp)) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      if (user.otpAttempts >= 5) {
        user.otpLockoutUntil = new Date(now.getTime() + 15 * 60 * 1000); // 15 min cooldown lockout
        await user.save();
        throw new ApiError(429, 'Too many incorrect OTP attempts. Please wait before trying again or request a new code.');
      }
      await user.save();
      throw new ApiError(400, 'The OTP you entered is incorrect. Please try again.');
    }

    user.isVerified = true;
    user.accountStatus = AccountStatus.ACTIVE;
    user.approvalStatus = 'approved';
    user.onboardingCompleted = true;
    user.otp = undefined;
    user.otpExpiresAt = undefined;
    user.otpAttempts = 0;
    user.otpLockoutUntil = undefined;
    // ADMIN_EMAILS: a listed address becomes System Admin once its email is verified.
    const promotedToAdmin = applyConfiguredAdmin(user);

    // Issue tokens only after successful verification
    const tokens = this.generateUserTokens(user._id.toString(), user.role, user.tokenVersion);
    user.refreshToken = tokens.refreshToken;
    await user.save();
    if (promotedToAdmin) {
      logger.info(`[Admin Bootstrap] Granted System Admin rights to ${user.email} at email verification.`);
    }

    const userObject = user.toObject();
    delete userObject.password;
    delete userObject.refreshToken;
    delete userObject.otp;
    delete userObject.otpExpiresAt;
    delete userObject.otpAttempts;
    delete userObject.otpLockoutUntil;
    return { user: userObject, tokens };
  }

  /**
   * Legacy compatibility endpoint. Passenger activation is completed by OTP.
   */
  static async completeStudentOnboarding(userId: string): Promise<Partial<IUser>> {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    user.isVerified = true;
    user.accountStatus = AccountStatus.ACTIVE;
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
  private static generateUserTokens(
    userId: string,
    role: string,
    tokenVersion?: number,
    claims: { adminRole?: string; mfaVerified?: boolean } = {}
  ): AuthTokens {
    // tokenVersion must be embedded, otherwise any user whose version was bumped
    // (password reset, "log out other devices", admin suspend) could never log in again.
    const version = tokenVersion || 0;
    // Admin claims are carried across refreshes so an MFA-verified admin isn't rejected
    // after the access token is renewed.
    const extra: Partial<TokenPayload> = {};
    if (claims.adminRole) extra.adminRole = claims.adminRole;
    if (claims.mfaVerified === true) extra.mfaVerified = true;
    const accessToken = generateAccessToken({ userId, role, tokenVersion: version, ...extra });
    // jti keeps every refresh token unique, so rotation invalidates the previous one even within the same second.
    const refreshToken = generateRefreshToken({ userId, role, tokenVersion: version, ...extra, jti: crypto.randomUUID() } as TokenPayload);
    return { accessToken, refreshToken };
  }

  /**
   * Get complete user settings (profile, emergency contact, preferences)
   */
  static async getUserSettings(userId: string) {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');

    return {
      profile: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone || '',
        bio: user.bio || '',
        role: user.role,
        isVerified: user.isVerified,
        approvalStatus: user.approvalStatus,
        profileImage: user.profileImage || '',
      },
      emergencyContact: user.emergencyContact || {
        name: '',
        phone: '',
        relationship: '',
        verified: false,
      },
      notificationPreferences: user.notificationPreferences || {
        channels: { inApp: true, email: true, sms: false },
        categories: { rideUpdates: true, commuteAlerts: true, safetyAlerts: true, systemAnnouncements: true },
      },
      uiPreferences: user.uiPreferences || {
        theme: 'system',
        highContrast: false,
        reducedMotion: false,
      },
    };
  }

  /**
   * Update safe user settings fields
   * Strictly forbids tampering with identity, verification, and role fields.
   */
  static async updateUserSettings(userId: string, input: any) {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');

    const forbiddenFields = [
      'role',
      'adminRole',
      'isVerified',
      'approvalStatus',
      'email',
      'enrollmentNumber',
      'universityName',
      'password',
      'mfaEnabled',
      'mfaSecret',
      'mfaRecoveryCodes',
    ];

    for (const field of forbiddenFields) {
      if (input[field] !== undefined) {
        throw new ApiError(403, `Direct modification of protected field '${field}' is strictly forbidden`);
      }
    }

    // Safe updates
    if (typeof input.fullName === 'string' && input.fullName.trim().length >= 2) {
      user.fullName = input.fullName.trim();
    }
    if (typeof input.phone === 'string') {
      user.phone = input.phone.trim();
    }
    if (typeof input.bio === 'string') {
      user.bio = input.bio.slice(0, 500);
    }
    if (input.profileImage !== undefined) {
      if (typeof input.profileImage !== 'string') {
        throw new ApiError(400, 'Invalid profile image');
      }
      const image = input.profileImage.trim();
      if (image) {
        // The app has no profile-image upload; only plain external https/http image URLs are accepted,
        // never references to the app's own private document/upload paths.
        let valid = image.length <= 2048 && !image.includes('..') && !image.includes('\\');
        if (valid) {
          try {
            const url = new URL(image);
            valid =
              (url.protocol === 'https:' || url.protocol === 'http:') &&
              !/^\/(api\/documents|uploads|private_uploads)(\/|$)/i.test(url.pathname);
          } catch {
            valid = false;
          }
        }
        if (!valid) throw new ApiError(400, 'Profile image must be a valid http(s) image URL');
      }
      user.profileImage = image;
    }

    // Emergency Contact
    if (input.emergencyContact && typeof input.emergencyContact === 'object') {
      const ec = input.emergencyContact;
      user.emergencyContact = {
        name: typeof ec.name === 'string' ? ec.name.trim() : user.emergencyContact?.name || '',
        phone: typeof ec.phone === 'string' ? ec.phone.trim() : user.emergencyContact?.phone || '',
        relationship: typeof ec.relationship === 'string' ? ec.relationship.trim() : user.emergencyContact?.relationship || '',
        verified: Boolean(ec.verified ?? user.emergencyContact?.verified),
      };
    }

    // Notification Preferences
    if (input.notificationPreferences && typeof input.notificationPreferences === 'object') {
      const np = input.notificationPreferences;
      const current = user.notificationPreferences || {
        channels: { inApp: true, email: true, sms: false },
        categories: { rideUpdates: true, commuteAlerts: true, safetyAlerts: true, systemAnnouncements: true },
      };

      user.notificationPreferences = {
        channels: {
          inApp: np.channels?.inApp !== undefined ? Boolean(np.channels.inApp) : current.channels.inApp,
          email: np.channels?.email !== undefined ? Boolean(np.channels.email) : current.channels.email,
          sms: np.channels?.sms !== undefined ? Boolean(np.channels.sms) : current.channels.sms,
        },
        categories: {
          rideUpdates: np.categories?.rideUpdates !== undefined ? Boolean(np.categories.rideUpdates) : current.categories.rideUpdates,
          commuteAlerts: np.categories?.commuteAlerts !== undefined ? Boolean(np.categories.commuteAlerts) : current.categories.commuteAlerts,
          safetyAlerts: true, // Safety alerts cannot be turned off
          systemAnnouncements: np.categories?.systemAnnouncements !== undefined ? Boolean(np.categories.systemAnnouncements) : current.categories.systemAnnouncements,
        },
      };
    }

    // UI Preferences
    if (input.uiPreferences && typeof input.uiPreferences === 'object') {
      const uip = input.uiPreferences;
      user.uiPreferences = {
        theme: ['system', 'light', 'dark'].includes(uip.theme) ? uip.theme : 'system',
        highContrast: Boolean(uip.highContrast),
        reducedMotion: Boolean(uip.reducedMotion),
      };
    }

    await user.save();
    return this.getUserSettings(userId);
  }

  /**
   * Revoke other sessions by incrementing tokenVersion
   */
  static async revokeOtherSessions(userId: string): Promise<{ accessToken: string; tokenVersion: number }> {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');

    const newVersion = (user.tokenVersion || 0) + 1;
    user.tokenVersion = newVersion;
    user.sessionsRevokedAt = new Date();
    await user.save();

    const accessToken = generateAccessToken({
      userId: user._id.toString(),
      role: user.role,
      adminRole: user.adminRole,
      tokenVersion: newVersion,
    });

    return { accessToken, tokenVersion: newVersion };
  }
}
