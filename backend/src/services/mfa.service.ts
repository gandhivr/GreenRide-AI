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
const CODE_ALREADY_USED = 'This code was already used. Wait for the next code from your authenticator app.';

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
   *
   * With two-factor already on (new phone, lost phone, or a secret that no longer decrypts - review
   * #3/#5), the admin re-enrols themselves, but only with proof of a current factor: a 6-digit code
   * or an unused recovery code, used up here exactly like at sign-in. A session alone is not enough.
   */
  static async setupMfa(userId: string, proof?: unknown): Promise<{ secret: string; otpauthUri: string; recoveryCodes: string[] }> {
    const user = await User.findById(userId).select(MFA_FIELDS);
    if (!user) throw new ApiError(404, 'User not found');
    if (user.role !== UserRole.ADMIN) throw new ApiError(403, 'MFA enrollment is restricted to administrators');
    if (user.mfaEnabled) {
      const code = typeof proof === 'string' || typeof proof === 'number' ? String(proof).trim() : '';
      if (!code) {
        throw new ApiError(
          409,
          'Two-factor is already on. To set up a new authenticator, enter the next 6-digit code from your authenticator app (not the one you signed in with) or an unused recovery code.'
        );
      }
      await this.assertUsable(user);
      await this.useFactor(user, code, 're-enrolment');
    }

    const secret = base32Encode(crypto.randomBytes(20));
    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
    // A targeted write: never a save of the loaded document, whose recovery-code list may be stale.
    await User.updateOne(
      { _id: user._id },
      { $set: { mfaPendingSecret: sealSecret(secret), mfaPendingRecoveryCodes: recoveryCodes.map(hashRecoveryCode) } }
    );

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

  /** Counts a failed code atomically (parallel guesses cannot share one count) and locks out at 5. */
  private static async fail(user: IUser): Promise<never> {
    const updated = await User.findOneAndUpdate({ _id: user._id }, { $inc: { mfaAttempts: 1 } }, { new: true }).select('+mfaAttempts');
    const attempts = updated?.mfaAttempts ?? MAX_ATTEMPTS;
    if (attempts >= MAX_ATTEMPTS) {
      await User.updateOne({ _id: user._id }, { $set: { mfaLockoutUntil: new Date(Date.now() + LOCKOUT_MS), mfaAttempts: 0 } });
      logger.warn(`[MFA] Admin ${user._id} locked out after ${attempts} failed attempts.`);
      throw new ApiError(429, 'Too many failed MFA attempts. Account locked for 15 minutes.');
    }
    throw new ApiError(400, `Invalid verification code. ${MAX_ATTEMPTS - attempts} attempts remaining.`);
  }

  /** A stored secret that no longer decrypts (key changed) must not turn every sign-in into a 500. */
  private static readSecret(stored: string, userId: unknown): string | null {
    try {
      return openSecret(stored);
    } catch {
      logger.error(`[MFA] Secret for admin ${userId} cannot be decrypted: MFA_ENCRYPTION_KEY (or JWT_ACCESS_SECRET) changed.`);
      return null;
    }
  }

  /**
   * Finish enrolment with a code from the NEW secret; the pending secret becomes the active one.
   * A re-enrolment (two-factor was already on) also ends every other session and live connection,
   * like a System Admin reset: tokens issued before it stop working (review #5).
   */
  static async confirmEnrollment(userId: string, code: string): Promise<IUser> {
    const user = await User.findById(userId).select(MFA_FIELDS);
    if (!user) throw new ApiError(404, 'User not found');
    await this.assertUsable(user);
    if (!user.mfaPendingSecret) throw new ApiError(400, 'No two-factor setup is in progress. Start setup again.');
    const pending = this.readSecret(user.mfaPendingSecret, user._id);
    if (!pending) throw new ApiError(400, 'This setup can no longer be checked. Start two-factor setup again.');
    const step = matchedStep(pending, String(code ?? '').trim(), Date.now());
    if (step === null) return this.fail(user);

    const reEnrolment = Boolean(user.mfaEnabled);
    // Applied only to the setup that was checked: a parallel confirm, or a newer setup, matches nothing.
    const updated = await User.findOneAndUpdate(
      { _id: user._id, mfaPendingSecret: user.mfaPendingSecret },
      {
        $set: {
          mfaSecret: user.mfaPendingSecret,
          mfaRecoveryCodes: user.mfaPendingRecoveryCodes || [],
          mfaEnabled: true,
          mfaLastUsedStep: step,
          mfaAttempts: 0,
          ...(reEnrolment ? { sessionsRevokedAt: new Date() } : {}),
        },
        $unset: { mfaPendingSecret: 1, mfaPendingRecoveryCodes: 1, mfaLockoutUntil: 1, ...(reEnrolment ? { refreshToken: 1 } : {}) },
        ...(reEnrolment ? { $inc: { tokenVersion: 1 } } : {}),
      },
      { new: true }
    ).select(MFA_FIELDS);
    if (!updated) throw new ApiError(409, 'This setup was replaced or already finished. Start two-factor setup again.');
    if (reEnrolment) {
      const { AdminService } = await import('./admin.service.js');
      AdminService.endLiveSessions(String(user._id));
    }
    await audit(user._id as mongoose.Types.ObjectId, reEnrolment ? 'ADMIN_MFA_REENROLLED' : 'ADMIN_MFA_ENROLLED', {
      recoveryCodes: (updated.mfaRecoveryCodes || []).length,
    });
    logger.info(`[MFA] ${reEnrolment ? 'Re-enrolment' : 'Enrolment'} confirmed for admin ${user._id}`);
    return updated;
  }

  /**
   * Second sign-in step: a 6-digit code from the active secret (each time step usable once), or a
   * single-use recovery code (audited). The returned account is never modified in memory, so a later
   * save of it cannot write back a recovery code that was used up atomically (review #2).
   */
  static async verifyLogin(userId: string, code: string): Promise<{ method: 'totp' | 'recovery'; user: IUser; recoveryCodesLeft?: number }> {
    const user = await User.findById(userId).select(MFA_FIELDS);
    if (!user) throw new ApiError(404, 'User not found');
    await this.assertUsable(user);
    if (!user.mfaEnabled || !user.mfaSecret) throw new ApiError(400, 'Two-factor sign-in is not set up on this account');
    const result = await this.useFactor(user, String(code ?? ''), 'sign-in');
    return { ...result, user };
  }

  /**
   * Checks one current factor and uses it up atomically: a 6-digit code claims its time step (a
   * replay, or two parallel requests with the same code, matches nothing); a recovery code is pulled
   * from the list (only the request that removes it succeeds). A correct code whose time step this
   * admin already used (typically: "Set up a new authenticator" right after signing in with that
   * code) gets its own answer and does NOT count toward the lockout; anything else counts as a failure.
   */
  private static async useFactor(
    user: IUser,
    code: string,
    purpose: 'sign-in' | 're-enrolment'
  ): Promise<{ method: 'totp' | 'recovery'; recoveryCodesLeft?: number }> {
    const clean = code.trim();
    const secret = user.mfaSecret ? this.readSecret(user.mfaSecret, user._id) : null;
    const step = secret ? matchedStep(secret, clean, Date.now()) : null;
    if (step !== null) {
      const claimed = await User.updateOne(
        { _id: user._id, $or: [{ mfaLastUsedStep: { $exists: false } }, { mfaLastUsedStep: null }, { mfaLastUsedStep: { $lt: step } }] },
        {
          $set: { mfaLastUsedStep: step, mfaAttempts: 0, ...(user.mfaSecret!.startsWith('enc:v1:') ? {} : { mfaSecret: sealSecret(secret!) }) },
          $unset: { mfaLockoutUntil: 1 },
        }
      );
      if (claimed.matchedCount === 0) {
        // Right code, spent time step: not a guess, so no attempt is counted (it reveals nothing new).
        throw ApiError.withCode(400, CODE_ALREADY_USED, 'MFA_CODE_ALREADY_USED');
      }
      return { method: 'totp' };
    }

    const stored = clean.length >= 8 ? (user.mfaRecoveryCodes || []).find((h) => recoveryMatches(h, clean)) : undefined;
    if (stored) {
      const used = await User.updateOne(
        { _id: user._id, mfaRecoveryCodes: stored },
        { $pull: { mfaRecoveryCodes: stored }, $set: { mfaAttempts: 0 }, $unset: { mfaLockoutUntil: 1 } }
      );
      if (used.modifiedCount === 0) return this.fail(user);
      const remaining = ((await User.findById(user._id).select('+mfaRecoveryCodes'))?.mfaRecoveryCodes || []).length;
      await audit(user._id as mongoose.Types.ObjectId, 'ADMIN_MFA_RECOVERY_CODE_USED', { remaining, purpose });
      logger.warn(`[MFA] Recovery code used by admin ${user._id} (${purpose}); ${remaining} left.`);
      return { method: 'recovery', recoveryCodesLeft: remaining };
    }
    if (!secret) {
      throw new ApiError(
        409,
        purpose === 'sign-in'
          ? 'Authenticator codes cannot be checked right now. Sign in with a recovery code, then set up a new authenticator.'
          : 'Authenticator codes cannot be checked right now. Enter an unused recovery code instead.'
      );
    }
    return this.fail(user);
  }

  /** Test/helper: the current code for a base32 secret. */
  static generateCurrentTotp(secret: string, atMs = Date.now()): string {
    return generateTOTP(base32Decode(secret), Math.floor(atMs / 1000 / STEP_SECONDS));
  }
}
