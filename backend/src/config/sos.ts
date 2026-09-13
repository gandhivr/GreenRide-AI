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
