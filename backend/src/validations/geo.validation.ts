import { z } from 'zod';

export const geoSearchSchema = z.object({
  query: z.object({
    q: z
      .string({ required_error: 'Search query q is required' })
      .trim()
      .min(1, 'Search query cannot be empty')
      .max(100, 'Search query cannot exceed 100 characters'),
    limit: z
      .string()
      .optional()
      .refine(
        (val) => !val || (!isNaN(Number(val)) && Number(val) >= 1 && Number(val) <= 20),
        'Limit must be between 1 and 20'
      ),
  }),
});

export const geoReverseSchema = z.object({
  query: z.object({
    lat: z
      .string({ required_error: 'lat is required' })
      .refine(
        (val) => !isNaN(Number(val)) && Number.isFinite(Number(val)) && Number(val) >= -90 && Number(val) <= 90,
        'Latitude must be a valid finite number between -90 and 90'
      ),
    lng: z
      .string({ required_error: 'lng is required' })
      .refine(
        (val) => !isNaN(Number(val)) && Number.isFinite(Number(val)) && Number(val) >= -180 && Number(val) <= 180,
        'Longitude must be a valid finite number between -180 and 180'
      ),
  }),
});

export const geoRouteSchema = z.object({
  query: z.object({
    sourceLat: z
      .string({ required_error: 'sourceLat is required' })
      .refine(
        (val) => !isNaN(Number(val)) && Number.isFinite(Number(val)) && Number(val) >= -90 && Number(val) <= 90,
        'sourceLat must be a valid finite number between -90 and 90'
      ),
    sourceLng: z
      .string({ required_error: 'sourceLng is required' })
      .refine(
        (val) => !isNaN(Number(val)) && Number.isFinite(Number(val)) && Number(val) >= -180 && Number(val) <= 180,
        'sourceLng must be a valid finite number between -180 and 180'
      ),
    destinationLat: z
      .string({ required_error: 'destinationLat is required' })
      .refine(
        (val) => !isNaN(Number(val)) && Number.isFinite(Number(val)) && Number(val) >= -90 && Number(val) <= 90,
        'destinationLat must be a valid finite number between -90 and 90'
      ),
    destinationLng: z
      .string({ required_error: 'destinationLng is required' })
      .refine(
        (val) => !isNaN(Number(val)) && Number.isFinite(Number(val)) && Number(val) >= -180 && Number(val) <= 180,
        'destinationLng must be a valid finite number between -180 and 180'
      ),
  }),
});
