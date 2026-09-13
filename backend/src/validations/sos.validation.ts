import { z } from 'zod';
import { SOS_CONFIG } from '../config/sos.js';
import { EmergencyStatus } from '../models/sos.model.js';

/**
 * Trigger SOS Request Validation Schema
 * Enforces atomic latitude/longitude pair and strict value bounds.
 */
export const triggerSOSSchema = z
  .object({
    emergencyType: z
      .enum(SOS_CONFIG.ALLOWED_EMERGENCY_TYPES as unknown as [string, ...string[]])
      .default('other'),
    message: z
      .string()
      .trim()
      .max(SOS_CONFIG.MAX_MESSAGE_LENGTH, `Message cannot exceed ${SOS_CONFIG.MAX_MESSAGE_LENGTH} characters`)
      .optional(),
    latitude: z
      .number()
      .min(-90, 'Latitude must be between -90 and 90')
      .max(90, 'Latitude must be between -90 and 90')
      .optional(),
    longitude: z
      .number()
      .min(-180, 'Longitude must be between -180 and 180')
      .max(180, 'Longitude must be between -180 and 180')
      .optional(),
    accuracyMeters: z
      .number()
      .min(0, 'Accuracy meters must be non-negative')
      .max(SOS_CONFIG.MAX_ACCURACY_METERS, `Accuracy cannot exceed ${SOS_CONFIG.MAX_ACCURACY_METERS} meters`)
      .optional(),
    address: z.string().trim().max(300).optional(),
  })
  .refine(
    (data) => {
      const hasLat = data.latitude !== undefined && data.latitude !== null;
      const hasLng = data.longitude !== undefined && data.longitude !== null;
      // Either both must be present, or both must be absent.
      return (hasLat && hasLng) || (!hasLat && !hasLng);
    },
    {
      message: 'Both latitude and longitude must be provided together, or both must be omitted.',
      path: ['latitude'],
    }
  );

/**
 * Resolve SOS Request Validation Schema
 */
export const resolveSOSSchema = z.object({
  resolutionNotes: z
    .string({ required_error: 'Resolution notes are required to resolve an incident' })
    .trim()
    .min(3, 'Resolution notes must be at least 3 characters long')
    .max(500, 'Resolution notes cannot exceed 500 characters'),
  status: z
    .enum([EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM] as [string, ...string[]])
    .default(EmergencyStatus.RESOLVED),
});

/**
 * Admin Active Incidents Query Validation Schema
 */
export const activeIncidentsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? Math.max(1, parseInt(val, 10) || 1) : 1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? Math.min(SOS_CONFIG.MAX_ADMIN_PAGE_LIMIT, Math.max(1, parseInt(val, 10) || SOS_CONFIG.DEFAULT_ADMIN_PAGE_LIMIT)) : SOS_CONFIG.DEFAULT_ADMIN_PAGE_LIMIT)),
});

export type TriggerSOSInput = z.infer<typeof triggerSOSSchema>;
export type ResolveSOSInput = z.infer<typeof resolveSOSSchema>;
export type ActiveIncidentsQueryInput = z.infer<typeof activeIncidentsQuerySchema>;
