import { z } from 'zod';
import { TRACKING_CONFIG } from '../config/tracking.js';

/**
 * Driver Location Update Request Validation Schema
 * Latitude and Longitude are strictly required, finite, and within geographic bounds.
 */
export const updateLocationSchema = z.object({
  latitude: z
    .number({
      required_error: 'Latitude is required',
      invalid_type_error: 'Latitude must be a valid finite number',
    })
    .refine((n) => Number.isFinite(n), 'Latitude must be a finite number')
    .refine((n) => n >= -90 && n <= 90, 'Latitude must be between -90 and 90'),

  longitude: z
    .number({
      required_error: 'Longitude is required',
      invalid_type_error: 'Longitude must be a valid finite number',
    })
    .refine((n) => Number.isFinite(n), 'Longitude must be a finite number')
    .refine((n) => n >= -180 && n <= 180, 'Longitude must be between -180 and 180'),

  accuracyMeters: z
    .number({ invalid_type_error: 'Accuracy must be a valid number' })
    .refine((n) => Number.isFinite(n), 'Accuracy must be a finite number')
    .refine((n) => n >= 0, 'Accuracy meters must be non-negative')
    .refine((n) => n <= 50000, 'Accuracy meters cannot exceed 50,000 meters')
    .optional(),

  heading: z
    .number({ invalid_type_error: 'Heading must be a valid number' })
    .refine((n) => Number.isFinite(n), 'Heading must be a finite number')
    .refine((n) => n >= 0 && n <= 360, 'Heading must be between 0 and 360 degrees')
    .optional(),

  speed: z
    .number({ invalid_type_error: 'Speed must be a valid number' })
    .refine((n) => Number.isFinite(n), 'Speed must be a finite number')
    .refine((n) => n >= 0, 'Speed must be non-negative')
    .refine((n) => n <= 250, 'Speed cannot exceed 250 km/h')
    .optional(),

  clientTimestamp: z
    .union([
      z.number().refine((n) => Number.isFinite(n) && n > 0, 'Client timestamp must be a positive finite timestamp'),
      z.string().refine((s) => !isNaN(new Date(s).getTime()), 'Client timestamp must be a valid ISO date string'),
    ])
    .optional(),
});

export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
