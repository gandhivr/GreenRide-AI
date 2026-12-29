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
import { mustEnrollMfa } from './mfa.service.js';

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

type OtpPurpose = 'signup' | 'reset';
const OTP_TTL_MS = 10 * 60 * 1000;

/** Key for one-time-code hashes: OTP_HASH_SECRET, else derived from the (required) JWT secret. */
function otpHashKey(): string {
  if (process.env.OTP_HASH_SECRET) return process.env.OTP_HASH_SECRET;
  const jwt = process.env.JWT_ACCESS_SECRET;
  if (!jwt) throw new Error('[FATAL] OTP_HASH_SECRET or JWT_ACCESS_SECRET must be set.');
  return crypto.createHmac('sha256', jwt).update('greenride:otp:v1').digest('hex');
}

/**
 * One-time codes are stored only as a keyed hash bound to the account email and its purpose: a
 * database reader cannot use a stored code, and a password-reset code can never complete a
 * sign-up (or the other way round).
 */
function hashOtp(email: string, purpose: OtpPurpose, code: string): string {
  return crypto.createHmac('sha256', otpHashKey()).update(`${purpose}:${email.trim().toLowerCase()}:${code}`).digest('hex');
}

function otpMatches(user: Pick<IUser, 'email' | 'otp' | 'otpPurpose'>, purpose: OtpPurpose, code: string): boolean {
  const submitted = String(code ?? '').trim();
  if (!user.otp || !/^\d{6}$/.test(submitted)) return false;
  if (user.otpPurpose) {
    return user.otpPurpose === purpose && safeOtpEquals(user.otp, hashOtp(user.email, purpose, submitted));
  }
  // Legacy plaintext code issued before hashing shipped (expires at most 10 minutes after deploy).
  return safeOtpEquals(user.otp, submitted);
}

/** Store a freshly generated code for `purpose`. Never clears an active brute-force lockout. */
function issueOtp(user: IUser, purpose: OtpPurpose, code: string, now: Date): void {
  user.otp = hashOtp(user.email, purpose, code);
  user.otpPurpose = purpose;
  user.otpExpiresAt = new Date(now.getTime() + OTP_TTL_MS);
  user.otpLastSentAt = now;
  user.otpAttempts = 0;
}

const lockedOut = (user: Pick<IUser, 'otpLockoutUntil'>, now: Date) =>
  Boolean(user.otpLockoutUntil && user.otpLockoutUntil > now);

/** M7: strip spaces, dashes, dots and parentheses from a phone number. */
export const normalisePhone = (raw: string) => String(raw || '').trim().replace(/[\s\-().]/g, '');

/** M7: empty, or 10-15 digits with an optional leading +. */
const assertPhone = (phone: string) => {
  if (phone && !/^\+?\d{10,15}$/.test(phone)) {
    throw ApiError.withCode(400, 'Enter the number with country code, e.g. +91 98765 43210.', 'INVALID_PHONE');
  }
};

const NAME_LINKED_MESSAGE =
  'Your name is linked to your verified student or driver record, so it cannot be changed here. Ask a verification reviewer to correct it.';

interface RegisterDto {
  fullName: string;
  email: string;
  password?: string;
  phone?: string;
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
    // Inside the cooldown, or while a brute-force lockout is active, silently send nothing new
    // (re-registering must never be a way to reset the lockout).
    if (lockedOut(existingUser, now) || (existingUser.otpLastSentAt && now.getTime() - existingUser.otpLastSentAt.getTime() < 60_000)) {
      return response;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    issueOtp(existingUser, 'signup', otp, now);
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
    // Checked before the account lookup, so the answer is the same for new and pending emails.
    const phone = normalisePhone(dto.phone || '');
    assertPhone(phone);
    const existingUser = await User.findOne({ email: cleanEmail }).select('+otpLastSentAt +otpLockoutUntil');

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
      phone,
      role: UserRole.STUDENT,
      isVerified: false,
      studentIdUploaded: false,
      vehicleUploaded: false,
      approvalStatus: 'pending',
      onboardingCompleted: false,
      accountStatus: AccountStatus.ACTIVE,
      otp: hashOtp(cleanEmail, 'signup', otp),
      otpPurpose: 'signup',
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
    const existingUser = await User.findOne({ email: cleanEmail }).select('+otpLastSentAt +otpLockoutUntil');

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
      otp: hashOtp(cleanEmail, 'signup', otp),
      otpPurpose: 'signup',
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
      // N42: only the step-2 token and a minimal profile; the response used to carry the TOTP
      // secret itself, so the password alone could generate valid codes.
      const mfaToken = generateMfaSessionToken({ userId: user._id.toString(), email: user.email, tokenVersion: user.tokenVersion || 0 });
      return {
        user: { _id: user._id, fullName: user.fullName, email: user.email, role: user.role, mfaEnabled: true },
        mfaRequired: true,
        mfaToken,
      } as any;
    }

    const tokens = this.generateUserTokens(user._id.toString(), user.role, user.tokenVersion);
    user.refreshToken = tokens.refreshToken;
    await user.save();

    return { user: AuthService.safeUser(user), tokens, mfaEnrollmentRequired: mustEnrollMfa(user) } as any;
  }

  /** A user document as JSON without any credential or one-time secret. */
  static safeUser(user: IUser): Record<string, any> {
    const o: Record<string, any> = user.toObject();
    for (const k of [
      'password', 'refreshToken', 'otp', 'otpPurpose', 'otpExpiresAt', 'otpLastSentAt', 'otpAttempts', 'otpLockoutUntil',
      'mfaSecret', 'mfaRecoveryCodes', 'mfaAttempts', 'mfaLockoutUntil', 'mfaPendingSecret', 'mfaPendingRecoveryCodes', 'mfaLastUsedStep',
    ]) delete o[k];
    return o;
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
    // Reset codes go only to verified, active accounts. Unknown, unverified, suspended or blocked
    // accounts get the same generic answer and no code (a reset code never restores access).
    if (!user || !user.isVerified || user.accountStatus !== AccountStatus.ACTIVE) {
      return { message: 'If the email exists, an OTP has been sent' };
    }

    const now = new Date();
    // Requesting a fresh code must not clear an active brute-force lockout.
    if (lockedOut(user, now)) {
      throw new ApiError(429, 'Too many failed attempts. Please try again later.');
    }
    if (user.otpLastSentAt && now.getTime() - user.otpLastSentAt.getTime() < 60_000) {
      throw new ApiError(429, 'Please wait before requesting another verification code.');
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    issueOtp(user, 'reset', otp, now);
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

    // Backend Rate Limiting Cooldown: 60 Seconds; a resend never clears an active lockout.
    const now = new Date();
    if (lockedOut(user, now)) {
      throw new ApiError(429, 'Too many failed attempts. Please wait before requesting a new code.');
    }
    if (user.otpLastSentAt && now.getTime() - user.otpLastSentAt.getTime() < 60_000) {
      throw new ApiError(429, 'Please wait before requesting another verification code.');
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    const sent = await EmailService.sendOtpEmail(cleanEmail, otp);
    if (!sent) {
      throw new ApiError(500, "We couldn't send your verification code right now. Please try again.");
    }

    issueOtp(user, 'signup', otp, now);
    await user.save();

    logger.info(`[RESEND OTP] New verification code generated for ${cleanEmail}`);
    return { message: 'Verification code resent successfully' };
  }

  /**
   * Reset Password
   */
  static async resetPassword(email: string, otp: string, newPassword?: string): Promise<void> {
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
      '+otp +otpPurpose +otpExpiresAt +otpAttempts +otpLockoutUntil +refreshToken'
    );
    if (!user) {
      throw new ApiError(400, 'Invalid OTP or email');
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      throw new ApiError(400, 'Choose a new password of at least 6 characters.');
    }

    const now = new Date();
    if (lockedOut(user, now)) {
      throw new ApiError(429, 'Too many failed attempts. Please request a new code later.');
    }

    if (!user.otp || !user.otpExpiresAt || user.otpExpiresAt < now) {
      throw new ApiError(400, 'OTP has expired. Request a new code.');
    }

    // Only a code issued by "forgot password" can reset a password (never a sign-up code).
    if (!otpMatches(user, 'reset', otp)) {
      // Atomic increment prevents parallel brute-force bypass past the 5-attempt cap (H3).
      const bumped = await User.findOneAndUpdate(
        { _id: user._id, otpLockoutUntil: { $not: { $gt: now } } },
        { $inc: { otpAttempts: 1 } },
        { new: true },
      ).select('+otpAttempts');
      if (!bumped || (bumped.otpAttempts || 0) >= 5) {
        await User.updateOne(
          { _id: user._id },
          {
            $unset: { otp: 1, otpPurpose: 1, otpExpiresAt: 1 },
            $set: { otpLockoutUntil: new Date(now.getTime() + 15 * 60 * 1000) },
          },
        );
        throw new ApiError(429, 'Too many incorrect attempts. Request a new code in 15 minutes.');
      }
      throw new ApiError(400, 'Invalid OTP or email');
    }

    user.password = newPassword;
    user.otp = undefined;
    user.otpPurpose = undefined;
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
    const user = await User.findOne({ email: cleanEmail }).select('+otp +otpPurpose +otpExpiresAt +otpAttempts +otpLockoutUntil');
    if (!user) {
      // Same answer as a wrong code: the response must not reveal whether an account exists.
      throw new ApiError(400, 'The OTP you entered is incorrect or has expired. Please try again.');
    }

    // verify-otp only completes a SIGN-UP. A verified account never gets tokens from a one-time code
    // here: a password-reset code used to sign people in without their password, reactivate
    // suspended or blocked accounts, and skip admin two-factor authentication.
    if (user.isVerified) {
      throw new ApiError(400, 'This account is already verified. Please sign in.');
    }
    // An account an admin suspended or blocked stays that way, whatever code is presented.
    if (user.accountStatus && user.accountStatus !== AccountStatus.ACTIVE) {
      throw new ApiError(403, `Account access is ${user.accountStatus}. Contact support for assistance.`);
    }

    const now = new Date();

    // Check Lockout Status
    if (lockedOut(user, now)) {
      throw new ApiError(429, 'Too many failed attempts. Please wait before trying again or request a new code.');
    }

    // Check Expiration Status
    if (!user.otpExpiresAt || user.otpExpiresAt < now) {
      throw new ApiError(400, 'This OTP has expired. Request a new OTP.');
    }

    // Check OTP Match (constant-time, sign-up codes only)
    if (!otpMatches(user, 'signup', otp)) {
      // Atomic increment prevents parallel brute-force bypass past the 5-attempt cap (H3).
      const bumped = await User.findOneAndUpdate(
        { _id: user._id, otpLockoutUntil: { $not: { $gt: now } } },
        { $inc: { otpAttempts: 1 } },
        { new: true },
      ).select('+otpAttempts');
      if (!bumped || (bumped.otpAttempts || 0) >= 5) {
        await User.updateOne(
          { _id: user._id },
          {
            $unset: { otp: 1, otpPurpose: 1, otpExpiresAt: 1 },
            $set: { otpLockoutUntil: new Date(now.getTime() + 15 * 60 * 1000) },
          },
        );
        throw new ApiError(429, 'Too many incorrect OTP attempts. Please wait before trying again or request a new code.');
      }
      throw new ApiError(400, 'The OTP you entered is incorrect. Please try again.');
    }

    user.isVerified = true;
    // accountStatus is deliberately left alone: a one-time code never changes account standing.
    user.approvalStatus = 'approved';
    user.onboardingCompleted = true;
    user.otp = undefined;
    user.otpPurpose = undefined;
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
        // M7: the settings page shows the name read-only (with the reason) when it is identity-linked.
        nameLocked: await AuthService.nameIsIdentityLinked(user),
      },
      // M7: there is no flow that verifies an emergency contact, so it is never reported as verified.
      emergencyContact: {
        name: user.emergencyContact?.name || '',
        phone: user.emergencyContact?.phone || '',
        relationship: user.emergencyContact?.relationship || '',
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

  /** True when the account name has been matched against an identity record or is under review. */
  static async nameIsIdentityLinked(user: IUser): Promise<boolean> {
    const status = user.studentVerification?.status;
    // 'pending': a reviewer is comparing the card with the account name right now.
    if (status === 'roster_verified' || status === 'admin_verified' || status === 'pending') return true;
    const { DriverProfile, VerificationLifecycleStatus } = await import('../models/driverProfile.model.js');
    return Boolean(
      await DriverProfile.exists({
        userId: user._id,
        $or: [
          { studentMasterRecordId: { $exists: true, $ne: null } },
          {
            verificationStatus: {
              $in: [VerificationLifecycleStatus.VERIFIED, VerificationLifecycleStatus.UNDER_REVIEW, VerificationLifecycleStatus.MANUAL_REVIEW],
            },
          },
        ],
      })
    );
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
      // M5: campus affiliation comes only from the roster or a reviewer, never from the account owner.
      'affiliation',
    ];

    for (const field of forbiddenFields) {
      if (input[field] !== undefined) {
        throw new ApiError(403, `Direct modification of protected field '${field}' is strictly forbidden`);
      }
    }

    // Safe updates
    if (typeof input.fullName === 'string' && input.fullName.trim().length >= 2 && input.fullName.trim() !== user.fullName) {
      // N4: once the name is tied to a checked identity (roster, reviewer, or a driver review that
      // compares it with the licence), changing it would defeat that check. A reviewer corrects it
      // (PATCH /api/admin/users/:id/name, audited).
      if (await AuthService.nameIsIdentityLinked(user)) {
        throw ApiError.withCode(409, NAME_LINKED_MESSAGE, 'NAME_LOCKED');
      }
      // Review #32: the save below is conditional - it writes only if the name is still unlinked at
      // that moment. A student-ID result saved since the check above (decided on the old name) wins.
      user.$where = { fullName: user.fullName, 'studentVerification.status': { $nin: ['roster_verified', 'admin_verified', 'pending'] } };
      user.fullName = input.fullName.trim();
    }
    if (typeof input.phone === 'string') {
      // M7: a changed phone must be a real number; an unchanged legacy value still saves.
      const phone = normalisePhone(input.phone);
      if (phone !== normalisePhone(user.phone || '')) assertPhone(phone);
      user.phone = phone;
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
      const name = (typeof ec.name === 'string' ? ec.name.trim() : user.emergencyContact?.name || '').slice(0, 80);
      const phone = normalisePhone(typeof ec.phone === 'string' ? ec.phone : user.emergencyContact?.phone || '');
      const relationship = (typeof ec.relationship === 'string' ? ec.relationship.trim() : user.emergencyContact?.relationship || '').slice(0, 40);
      // M7: fully filled or fully cleared; a name without a number (or the reverse) is useless in an emergency.
      if (Boolean(name) !== Boolean(phone)) {
        throw ApiError.withCode(400, 'Enter both the name and the phone number of your emergency contact, or clear both.', 'EMERGENCY_CONTACT_INCOMPLETE');
      }
      if (phone !== normalisePhone(user.emergencyContact?.phone || '')) assertPhone(phone);
      // The client can never mark the contact verified: no verification flow exists.
      user.emergencyContact = { name, phone, relationship, verified: false };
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
          sms: false, // M7: GreenRide sends no SMS (F2), so this cannot be switched on.
        },
        categories: {
          rideUpdates: true, // M7: booking/trip updates are always delivered (they are not routed through preferences).
          commuteAlerts: np.categories?.commuteAlerts !== undefined ? Boolean(np.categories.commuteAlerts) : current.categories.commuteAlerts,
          safetyAlerts: true, // Safety alerts cannot be turned off
          systemAnnouncements: np.categories?.systemAnnouncements !== undefined ? Boolean(np.categories.systemAnnouncements) : current.categories.systemAnnouncements,
        },
      };
    }

    // UI Preferences
    if (input.uiPreferences && typeof input.uiPreferences === 'object') {
      const uip = input.uiPreferences;
      const cur = user.uiPreferences || { theme: 'system', highContrast: false, reducedMotion: false };
      // M7: merge field by field; a partial patch no longer resets the other fields.
      user.uiPreferences = {
        theme: ['system', 'light', 'dark'].includes(uip.theme) ? uip.theme : cur.theme || 'system',
        highContrast: uip.highContrast !== undefined ? Boolean(uip.highContrast) : Boolean(cur.highContrast),
        reducedMotion: uip.reducedMotion !== undefined ? Boolean(uip.reducedMotion) : Boolean(cur.reducedMotion),
      };
    }

    try {
      await user.save();
    } catch (err: any) {
      if (err?.name === 'DocumentNotFoundError') throw new ApiError(409, NAME_LINKED_MESSAGE);
      throw err;
    }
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
