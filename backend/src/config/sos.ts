/**
 * Emergency SOS Configuration Constants
 */
export const SOS_CONFIG = {
  // Pre-ride window: SOS can be triggered up to 60 minutes before scheduled departure
  SOS_PRE_RIDE_WINDOW_MINUTES: 60,

  // Maximum allowed message length in characters
  MAX_MESSAGE_LENGTH: 500,

  // Location accuracy maximum limit in meters (50 km max reasonable mobile GPS accuracy limit)
  MAX_ACCURACY_METERS: 50000,

  // Allowlisted emergency types
  ALLOWED_EMERGENCY_TYPES: [
    'medical',
    'harassment',
    'accident',
    'unsafe_driving',
    'route_deviation',
    'other',
  ] as const,

  // Default pagination limit for admin active incident queue
  DEFAULT_ADMIN_PAGE_LIMIT: 20,
  MAX_ADMIN_PAGE_LIMIT: 50,
};

export type EmergencyType = (typeof SOS_CONFIG.ALLOWED_EMERGENCY_TYPES)[number];

/**
 * College decision (9 Dec 2026): SOS is switched off. Nobody at the college can watch for alerts around
 * the clock, an alert nobody answers is worse than none, and an accidental tap could lead staff to act
 * when nothing is wrong. In an emergency the app only offers the phone's own call to 112.
 * `SOS_ENABLED=true` turns it back on. Read on every call, so a later decision (or a test) can flip it.
 */
export function sosEnabled(): boolean {
  return process.env.SOS_ENABLED === 'true';
}

/** What every SOS endpoint answers while SOS is off (410, code `SOS_REMOVED`). */
export const SOS_REMOVED_MESSAGE = 'SOS is not part of GreenRide. In an emergency, call 112.';
