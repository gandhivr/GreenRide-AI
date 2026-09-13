import { BOARDING_CONFIG } from './boarding.js';

/**
 * Phase 6B Live GPS Tracking Centralized Configuration
 */
export const TRACKING_CONFIG = {
  // Minimum interval between driver location updates to prevent database flooding (3 seconds)
  LIVE_LOCATION_MIN_UPDATE_INTERVAL_MS: 3000,

  // Duration after which a location is marked as stale (45 seconds)
  LIVE_LOCATION_STALE_AFTER_MS: 45000,

  // Maximum physically plausible speed for a vehicle (integrity guard: 180 km/h)
  MAX_REASONABLE_TRACKING_SPEED_KMH: 180,

  // Uncertainty threshold beyond which impossible-jump check is skipped to avoid false rejections
  MAX_ACCURACY_FOR_JUMP_CHECK_METERS: 200,

  // Reject completely degraded or unusable GPS readings (5000 meters)
  MAX_ALLOWED_ACCURACY_METERS: 5000,

  // Centralized pre-ride window: reusing BOARDING_CONFIG start windows
  PRE_RIDE_WINDOW_EARLY_MINUTES: BOARDING_CONFIG.RIDE_START_WINDOW_EARLY_MINUTES, // 30 mins
  PRE_RIDE_WINDOW_LATE_MINUTES: BOARDING_CONFIG.RIDE_START_WINDOW_LATE_MINUTES,   // 120 mins

  // Client timestamp clock skew bounds
  MAX_FUTURE_CLOCK_SKEW_MS: 15000, // max 15 seconds in future
  MAX_PAST_SAMPLE_AGE_MS: 120000,  // max 2 minutes in past
};
