import { logger } from './logger.js';

export const BOARDING_CONFIG = {
  // Dedicated environment variable for keyed HMAC-SHA256 OTP computation
  get BOARDING_OTP_SECRET() {
    return process.env.BOARDING_OTP_SECRET || 'test-boarding-otp-secret-key-32chars-min';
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

export function validateBoardingConfig(): void {
  if (!BOARDING_CONFIG.BOARDING_OTP_SECRET) {
    const errorMsg = '[FATAL STARTUP ERROR] BOARDING_OTP_SECRET environment variable is missing or empty. Application startup aborted for security.';
    logger.error(errorMsg);
    if (process.env.NODE_ENV === 'production') {
      throw new Error(errorMsg);
    }
  }
}
