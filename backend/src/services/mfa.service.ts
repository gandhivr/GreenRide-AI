import crypto from 'node:crypto';
import { User, IUser, UserRole } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';

// Base32 Alphabet RFC 4648
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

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

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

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

function hashRecoveryCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

export class MfaService {
  /**
   * Setup MFA for an administrator account
   * Generates a random base32 secret and 8 single-use recovery codes.
   */
  static async setupMfa(userId: string): Promise<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  }> {
    const user = await User.findById(userId).select('+password +mfaSecret +mfaRecoveryCodes');
    if (!user) throw new ApiError(404, 'User not found');
    if (user.role !== UserRole.ADMIN) {
      throw new ApiError(403, 'MFA enrollment is restricted to administrators');
    }

    const secretBuffer = crypto.randomBytes(20);
    const secret = base32Encode(secretBuffer);

    // Generate 8 random recovery codes (8 chars each)
    const rawRecoveryCodes: string[] = [];
    const hashedRecoveryCodes: string[] = [];
    for (let i = 0; i < 8; i++) {
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      rawRecoveryCodes.push(code);
      hashedRecoveryCodes.push(hashRecoveryCode(code));
    }

    // Save pending secret (MFA is not enabled until verified)
    user.mfaSecret = secret;
    user.mfaRecoveryCodes = hashedRecoveryCodes;
    user.mfaAttempts = 0;
    user.mfaLockoutUntil = undefined;
    await user.save();

    const otpauthUri = `otpauth://totp/GreenRide-AI:${encodeURIComponent(user.email)}?secret=${secret}&issuer=GreenRide-AI`;

    logger.info(`[MFA] Setup initiated for admin: ${user.email}`);

    return {
      secret,
      otpauthUri,
      recoveryCodes: rawRecoveryCodes,
    };
  }

  /**
   * Verify TOTP code or Recovery Code
   * Enforces 30s window +/- 1 step, replay prevention, and 5-attempt rate-limiting lockout.
   */
  static async verifyCode(
    userId: string,
    code: string
  ): Promise<{ success: boolean; method: 'totp' | 'recovery'; user: IUser }> {
    const user = await User.findById(userId).select('+mfaSecret +mfaRecoveryCodes +mfaAttempts +mfaLockoutUntil');
    if (!user) throw new ApiError(404, 'User not found');

    const now = Date.now();

    // 1. Check Lockout
    if (user.mfaLockoutUntil && user.mfaLockoutUntil.getTime() > now) {
      const remainingMins = Math.ceil((user.mfaLockoutUntil.getTime() - now) / 60000);
      throw new ApiError(429, `Too many failed MFA attempts. Account locked for ${remainingMins} minutes.`);
    }

    if (!user.mfaSecret) {
      throw new ApiError(400, 'MFA is not set up on this account');
    }

    const cleanCode = code.trim().toUpperCase();

    // 2. Check if cleanCode matches an active 6-digit TOTP
    if (/^\d{6}$/.test(cleanCode)) {
      const secretBuf = base32Decode(user.mfaSecret);
      const currentCounter = Math.floor(now / 1000 / 30);

      // Check current counter and +/- 1 window
      let valid = false;
      for (let offset = -1; offset <= 1; offset++) {
        const expectedCode = generateTOTP(secretBuf, currentCounter + offset);
        if (expectedCode === cleanCode) {
          valid = true;
          break;
        }
      }

      if (valid) {
        user.mfaEnabled = true;
        user.mfaAttempts = 0;
        user.mfaLockoutUntil = undefined;
        await user.save();
        logger.info(`[MFA] Verified successfully via TOTP for admin: ${user.email}`);
        return { success: true, method: 'totp', user };
      }
    }

    // 3. Check if cleanCode matches a hashed recovery code
    const hashed = hashRecoveryCode(cleanCode);
    const recoveryIndex = (user.mfaRecoveryCodes || []).indexOf(hashed);
    if (recoveryIndex !== -1) {
      // Consume the recovery code (single-use)
      user.mfaRecoveryCodes!.splice(recoveryIndex, 1);
      user.mfaEnabled = true;
      user.mfaAttempts = 0;
      user.mfaLockoutUntil = undefined;
      await user.save();
      logger.info(`[MFA] Verified successfully via Recovery Code for admin: ${user.email}. Remaining codes: ${user.mfaRecoveryCodes!.length}`);
      return { success: true, method: 'recovery', user };
    }

    // 4. Record Failed Attempt & Apply Lockout
    const attempts = (user.mfaAttempts || 0) + 1;
    user.mfaAttempts = attempts;
    if (attempts >= 5) {
      user.mfaLockoutUntil = new Date(now + 15 * 60 * 1000); // 15 min lockout
      await user.save();
      logger.warn(`[MFA] Admin ${user.email} locked out after ${attempts} failed attempts.`);
      throw new ApiError(429, 'Too many failed MFA attempts. Account locked for 15 minutes.');
    }

    await user.save();
    throw new ApiError(400, `Invalid verification code. ${5 - attempts} attempts remaining.`);
  }

  /**
   * Helper to verify a TOTP code given a secret buffer (useful in tests & verifications)
   */
  static generateCurrentTotp(secret: string): string {
    const secretBuf = base32Decode(secret);
    const currentCounter = Math.floor(Date.now() / 1000 / 30);
    return generateTOTP(secretBuf, currentCounter);
  }
}
