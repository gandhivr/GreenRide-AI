import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { User, IUser, UserRole } from '../models/user.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { isAccountActive } from './accessPolicy.service.js';

// Base32 Alphabet RFC 4648
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const RECOVERY_CODE_COUNT = 8;

function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTOTP(secretBuffer: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', secretBuffer).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return code.toString().padStart(6, '0');
}

const sameText = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * S4: is MFA mandatory for administrators? ADMIN_MFA_REQUIRED=true|false; unset means
 * "required in production". An admin without MFA then gets an enrolment-only session.
 */
export function adminMfaRequired(env: Record<string, string | undefined> = process.env): boolean {
  if (env.ADMIN_MFA_REQUIRED === 'true') return true;
  if (env.ADMIN_MFA_REQUIRED === 'false') return false;
  return env.NODE_ENV === 'production';
}

/** True when this admin must finish MFA enrolment before using anything else. */
export function mustEnrollMfa(user: Pick<IUser, 'role' | 'mfaEnabled'>): boolean {
  return user.role === UserRole.ADMIN && !user.mfaEnabled && adminMfaRequired();
}

/** Encryption key for TOTP secrets at rest: MFA_ENCRYPTION_KEY, else derived from the JWT secret. */
function secretKey(): Buffer {
  const configured = process.env.MFA_ENCRYPTION_KEY;
  if (configured) return crypto.createHash('sha256').update(configured).digest();
  const jwt = process.env.JWT_ACCESS_SECRET;
  if (!jwt) throw new Error('[FATAL] MFA_ENCRYPTION_KEY or JWT_ACCESS_SECRET must be set.');
  return crypto.createHmac('sha256', jwt).update('greenride:mfa-secret:v1').digest();
}

/** AES-256-GCM; the stored value never contains the base32 secret itself. */
export function sealSecret(base32: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey(), iv);
  const ct = Buffer.concat([cipher.update(base32, 'utf8'), cipher.final()]);
  return `enc:v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${ct.toString('base64')}`;
}

/** Reads a sealed secret; plaintext secrets from before encryption are still accepted. */
export function openSecret(stored: string): string {
  if (!stored.startsWith('enc:v1:')) return stored;
  const [, , iv, tag, ct] = stored.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64')), decipher.final()]).toString('utf8');
}

/** 10 base32 characters (50 bits) shown as XXXXX-XXXXX. */
function newRecoveryCode(): string {
  const raw = base32Encode(crypto.randomBytes(7)).slice(0, 10);
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

const normaliseRecovery = (code: string) => code.trim().toUpperCase().replace(/[\s-]/g, '');

/** Salted, slow hash (scrypt) so a database copy does not reveal usable codes. */
export function hashRecoveryCode(code: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(normaliseRecovery(code), salt, 32);
  return `rc1:${salt.toString('hex')}:${hash.toString('hex')}`;
}

function recoveryMatches(stored: string, code: string): boolean {
  const clean = normaliseRecovery(code);
  if (stored.startsWith('rc1:')) {
    const [, salt, hash] = stored.split(':');
    const candidate = crypto.scryptSync(clean, Buffer.from(salt, 'hex'), 32).toString('hex');
    return sameText(candidate, hash);
  }
  // Legacy unsalted SHA-256 codes (issued before rc1) keep working until the admin re-enrols.
  return /^[0-9a-f]{64}$/.test(stored) && sameText(crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex'), stored);
}

/** Returns the time step a 6-digit code belongs to (current ±1), or null. */
function matchedStep(base32: string, code: string, now: number): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const secret = base32Decode(base32);
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  for (const step of [current - 1, current, current + 1]) {
    if (sameText(generateTOTP(secret, step), code)) return step;
  }
  return null;
}

async function audit(userId: mongoose.Types.ObjectId, action: string, metadata: Record<string, unknown> = {}) {
  try {
    await AuditLog.create({ adminId: userId, action, targetType: 'USER', targetId: userId.toString(), reason: '', metadata });
  } catch (err: any) {
    logger.warn(`[MFA] audit write failed for ${action}: ${err?.message || err}`);
  }
}

const MFA_FIELDS = '+mfaSecret +mfaRecoveryCodes +mfaAttempts +mfaLockoutUntil +mfaPendingSecret +mfaPendingRecoveryCodes +mfaLastUsedStep';

export class MfaService {
  /**
   * Start (or restart) enrolment for an administrator. The new secret and recovery codes are kept
   * PENDING until confirmEnrollment() sees a valid code, so an unfinished re-enrolment never locks
   * out an admin whose current MFA works.
   */
  static async setupMfa(userId: string): Promise<{ secret: string; otpauthUri: string; recoveryCodes: string[] }> {
    const user = await User.findById(userId).select(MFA_FIELDS);
    if (!user) throw new ApiError(404, 'User not found');
    if (user.role !== UserRole.ADMIN) throw new ApiError(403, 'MFA enrollment is restricted to administrators');

    const secret = base32Encode(crypto.randomBytes(20));
    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
    user.mfaPendingSecret = sealSecret(secret);
    user.mfaPendingRecoveryCodes = recoveryCodes.map(hashRecoveryCode);
    await user.save();

    const otpauthUri = `otpauth://totp/GreenRide-AI:${encodeURIComponent(user.email)}?secret=${secret}&issuer=GreenRide-AI&period=${STEP_SECONDS}&digits=6`;
    logger.info(`[MFA] Enrolment started for admin ${user._id}`);
    return { secret, otpauthUri, recoveryCodes };
  }

  private static async assertUsable(user: IUser) {
    if (user.role !== UserRole.ADMIN) throw new ApiError(403, 'Two-factor sign-in is only for administrators');
    if (!isAccountActive(user)) throw new ApiError(403, `Account access is ${user.accountStatus}`);
    const lockout = user.mfaLockoutUntil?.getTime() ?? 0;
    if (lockout > Date.now()) {
      throw new ApiError(429, `Too many failed MFA attempts. Try again in ${Math.ceil((lockout - Date.now()) / 60000)} minutes.`);
    }
  }

  private static async fail(user: IUser): Promise<never> {
    const attempts = (user.mfaAttempts || 0) + 1;
    user.mfaAttempts = attempts;
    if (attempts >= MAX_ATTEMPTS) {
      user.mfaLockoutUntil = new Date(Date.now() + LOCKOUT_MS);
      user.mfaAttempts = 0;
      await user.save();
      logger.warn(`[MFA] Admin ${user._id} locked out after ${attempts} failed attempts.`);
      throw new ApiError(429, 'Too many failed MFA attempts. Account locked for 15 minutes.');
    }
    await user.save();
    throw new ApiError(400, `Invalid verification code. ${MAX_ATTEMPTS - attempts} attempts remaining.`);
  }

  /** Finish enrolment with a code from the NEW secret; the pending secret becomes the active one. */
  static async confirmEnrollment(userId: string, code: string): Promise<IUser> {
    const user = await User.findById(userId).select(MFA_FIELDS);
    if (!user) throw new ApiError(404, 'User not found');
    await this.assertUsable(user);
    if (!user.mfaPendingSecret) throw new ApiError(400, 'No two-factor setup is in progress. Start setup again.');
    const step = matchedStep(openSecret(user.mfaPendingSecret), String(code ?? '').trim(), Date.now());
    if (step === null) return this.fail(user);

    user.mfaSecret = user.mfaPendingSecret;
    user.mfaRecoveryCodes = user.mfaPendingRecoveryCodes || [];
    user.mfaPendingSecret = undefined;
    user.mfaPendingRecoveryCodes = undefined;
    user.mfaEnabled = true;
    user.mfaLastUsedStep = step;
    user.mfaAttempts = 0;
    user.mfaLockoutUntil = undefined;
    await user.save();
    await audit(user._id as mongoose.Types.ObjectId, 'ADMIN_MFA_ENROLLED', { recoveryCodes: user.mfaRecoveryCodes.length });
    logger.info(`[MFA] Enrolment confirmed for admin ${user._id}`);
    return user;
  }

  /**
   * Second sign-in step: a 6-digit code from the active secret (each time step usable once), or a
   * single-use recovery code (audited).
   */
  static async verifyLogin(userId: string, code: string): Promise<{ method: 'totp' | 'recovery'; user: IUser }> {
    const user = await User.findById(userId).select(MFA_FIELDS);
    if (!user) throw new ApiError(404, 'User not found');
    await this.assertUsable(user);
    if (!user.mfaEnabled || !user.mfaSecret) throw new ApiError(400, 'Two-factor sign-in is not set up on this account');

    const clean = String(code ?? '').trim();
    const step = matchedStep(openSecret(user.mfaSecret), clean, Date.now());
    if (step !== null) {
      if (user.mfaLastUsedStep !== undefined && user.mfaLastUsedStep !== null && step <= user.mfaLastUsedStep) {
        // Replay (or an older code after a newer one was used): rejected and counted as a failure.
        return this.fail(user);
      }
      user.mfaLastUsedStep = step;
      user.mfaAttempts = 0;
      user.mfaLockoutUntil = undefined;
      if (!user.mfaSecret.startsWith('enc:v1:')) user.mfaSecret = sealSecret(user.mfaSecret);
      await user.save();
      return { method: 'totp', user };
    }

    const codes = user.mfaRecoveryCodes || [];
    const index = clean.length >= 8 ? codes.findIndex((stored) => recoveryMatches(stored, clean)) : -1;
    if (index !== -1) {
      codes.splice(index, 1);
      user.mfaRecoveryCodes = codes;
      user.markModified('mfaRecoveryCodes');
      user.mfaAttempts = 0;
      user.mfaLockoutUntil = undefined;
      await user.save();
      await audit(user._id as mongoose.Types.ObjectId, 'ADMIN_MFA_RECOVERY_CODE_USED', { remaining: codes.length });
      logger.warn(`[MFA] Recovery code used by admin ${user._id}; ${codes.length} left.`);
      return { method: 'recovery', user };
    }
    return this.fail(user);
  }

  /** Test/helper: the current code for a base32 secret. */
  static generateCurrentTotp(secret: string, atMs = Date.now()): string {
    return generateTOTP(base32Decode(secret), Math.floor(atMs / 1000 / STEP_SECONDS));
  }
}
