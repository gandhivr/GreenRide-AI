import crypto from 'crypto';
import { logger } from './logger.js';

export const BOARDING_CONFIG = {
  // Dedicated environment variable for keyed HMAC-SHA256 OTP computation
  get BOARDING_OTP_SECRET() {
    const secret = process.env.BOARDING_OTP_SECRET;
    if (secret) return secret;
    // No dedicated secret configured: derive a separate key from the JWT secret the server
    // already requires. It is never a publicly known value (unlike the old hardcoded
    // fallback), and no extra deployment setting is needed.
    const jwtSecret = process.env.JWT_ACCESS_SECRET;
    if (jwtSecret) {
      return crypto.createHmac('sha256', jwtSecret).update('greenride:boarding-otp:v1').digest('hex');
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('[FATAL] BOARDING_OTP_SECRET or JWT_ACCESS_SECRET must be set in production.');
    }
    return 'dev-only-boarding-otp-secret-not-for-production';
  },
  
  // Boarding OTP Validity & Windows
  OTP_VALIDITY_MINUTES: 15,
  MAXIMUM_BOARDING_WINDOW_MINUTES: 120, // 2 hours post-departure
  OTP_REGENERATION_COOLDOWN_SECONDS: 60,
  MAX_FAILED_OTP_ATTEMPTS: 5,

  // Cancellation Policy
  PASSENGER_CANCELLATION_CUTOFF_MINUTES: 15, // Must cancel at least 15 minutes before departure

  // Ride Start Window Policy
  RIDE_START_WINDOW_EARLY_MINUTES: 30, // Driver can start up to 30 mins before scheduled departure
  RIDE_START_WINDOW_LATE_MINUTES: 120, // Driver can start up to 2 hours after scheduled departure
};

let warnedDevSecret = false;

export function validateBoardingConfig(): void {
  const dedicated = process.env.BOARDING_OTP_SECRET;
  if (dedicated && dedicated.length >= 32) return;
  if (process.env.JWT_ACCESS_SECRET) {
    // A key derived from JWT_ACCESS_SECRET is used automatically — safe, no action needed.
    if (dedicated && !warnedDevSecret) {
      warnedDevSecret = true;
      logger.warn('[Boarding] BOARDING_OTP_SECRET is shorter than 32 characters; consider a longer value.');
    }
    return;
  }
  const errorMsg = '[FATAL] BOARDING_OTP_SECRET or JWT_ACCESS_SECRET must be set.';
  if (process.env.NODE_ENV === 'production') {
    logger.error(errorMsg);
    throw new Error(errorMsg);
  }
  if (!warnedDevSecret) {
    warnedDevSecret = true;
    logger.warn(`${errorMsg} Using a dev-only key (development mode).`);
  }
}
