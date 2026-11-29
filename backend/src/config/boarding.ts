import { logger } from './logger.js';

export const BOARDING_CONFIG = {
  // Dedicated environment variable for keyed HMAC-SHA256 OTP computation
  get BOARDING_OTP_SECRET() {
    const secret = process.env.BOARDING_OTP_SECRET;
    if (secret) return secret;
    // Never fall back to a publicly known key in production — anyone reading the repo
    // could forge boarding codes. Local development only gets a throwaway key.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('[FATAL] BOARDING_OTP_SECRET environment variable is required in production.');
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
  if (!process.env.BOARDING_OTP_SECRET || process.env.BOARDING_OTP_SECRET.length < 32) {
    const errorMsg = '[FATAL] BOARDING_OTP_SECRET must be set to a random value of at least 32 characters.';
    if (process.env.NODE_ENV === 'production') {
      logger.error(errorMsg);
      throw new Error(errorMsg);
    }
    if (!warnedDevSecret) {
      warnedDevSecret = true;
      logger.warn(`${errorMsg} Using a dev-only key (development mode).`);
    }
  }
}
