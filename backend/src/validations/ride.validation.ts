import { geoSearchFields } from '../services/rideMatching.js';
import { z } from 'zod';
import { RideVisibility, RideType, MusicPreference } from '../models/ride.model.js';

const geoPointSchema = z.object({
  type: z.literal('Point').default('Point'),
  coordinates: z
    .tuple([
      z.number().min(-180).max(180).refine((n) => Number.isFinite(n) && !isNaN(n), 'Longitude must be a valid number'),
      z.number().min(-90).max(90).refine((n) => Number.isFinite(n) && !isNaN(n), 'Latitude must be a valid number'),
    ])
    .describe('[longitude, latitude]'),
});

const locationSchema = z.object({
  address: z.string().trim().min(3, 'Address must be at least 3 characters').max(300),
  location: geoPointSchema,
  /** M5: the campus gate the client chose. The server checks it against the coordinates. */
  gateId: z.string().trim().min(1).max(64).optional(),
});

const intermediateStopSchema = z.object({
  name: z.string().trim().min(2, 'Stop name must be at least 2 characters').max(300),
  location: geoPointSchema,
  stopOrder: z.number().int().min(1),
});

/**
 * Zod Schema for Creating a Ride
 */
export const createRideSchema = z.object({
  body: z
    .object({
      vehicleId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Vehicle ID format'),
      source: locationSchema,
      destination: locationSchema,
      intermediateStops: z.array(intermediateStopSchema).max(20).refine(stops => stops.every((stop,index) => stop.stopOrder === index+1), 'Stops must be in sequential route order').optional(),
      departureTime: z.string().datetime({ message: 'Invalid departure ISO date string' }).refine(
        (val) => new Date(val) > new Date(),
        { message: 'Departure time must be in the future' }
      ),
      arrivalTime: z.string().datetime({ message: 'Invalid arrival ISO date string' }).optional(),
      availableSeats: z.number().int().min(1, 'At least 1 seat required').max(8, 'Maximum 8 seats allowed'),
      pricePerSeat: z
        .number()
        .refine((v) => v === 0, {
          message: 'GreenRide is a free-only carpool platform. pricePerSeat must be 0.',
        })
        .optional()
        .default(0),
      rideVisibility: z.nativeEnum(RideVisibility).optional(),
      rideType: z.nativeEnum(RideType).optional(),
      recurringRide: z.boolean().optional(),
      recurringDays: z.array(z.string()).optional(),
      allowWomenOnly: z.boolean().optional(),
      allowLuggage: z.boolean().optional(),
      helmetAvailable: z.boolean().optional(),
      musicPreference: z.nativeEnum(MusicPreference).optional(),
      maxDetourDistance: z.number().min(0).optional(),
      estimatedDistance: z.number().min(0).optional(),
      estimatedDuration: z.number().min(0).optional(),
    })
    .refine(
      (data) => {
        const [sLng, sLat] = data.source.location.coordinates;
        const [dLng, dLat] = data.destination.location.coordinates;
        const isSameCoord = Math.abs(sLng - dLng) < 0.0001 && Math.abs(sLat - dLat) < 0.0001;
        const isSameAddress = data.source.address.trim().toLowerCase() === data.destination.address.trim().toLowerCase();
        return !isSameCoord && !isSameAddress;
      },
      {
        message: 'Pickup and destination cannot be the same location',
        path: ['destination'],
      }
    )
    .refine(
      (data) => {
        if (data.arrivalTime) {
          return new Date(data.arrivalTime) > new Date(data.departureTime);
        }
        return true;
      },
      {
        message: 'Arrival time must be after departure time',
        path: ['arrivalTime'],
      }
    ),
});

/**
 * Zod Schema for Updating a Ride
 */
export const updateRideSchema = z.object({
  body: z
    .object({
      vehicleId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid Vehicle ID format').optional(),
      source: locationSchema.optional(),
      destination: locationSchema.optional(),
      intermediateStops: z.array(intermediateStopSchema).max(20).refine(stops => stops.every((stop,index) => stop.stopOrder === index+1), 'Stops must be in sequential route order').optional(),
      departureTime: z
        .string()
        .datetime()
        .refine((val) => new Date(val) > new Date(), { message: 'Departure time must be in the future' })
        .optional(),
      arrivalTime: z.string().datetime().optional(),
      availableSeats: z.number().int().min(1).max(8).optional(),
      pricePerSeat: z
        .number()
        .refine((v) => v === 0, {
          message: 'GreenRide is a free-only carpool platform. pricePerSeat must be 0.',
        })
        .optional(),
      rideVisibility: z.nativeEnum(RideVisibility).optional(),
      rideType: z.nativeEnum(RideType).optional(),
      recurringRide: z.boolean().optional(),
      recurringDays: z.array(z.string()).optional(),
      allowWomenOnly: z.boolean().optional(),
      allowLuggage: z.boolean().optional(),
      helmetAvailable: z.boolean().optional(),
      musicPreference: z.nativeEnum(MusicPreference).optional(),
      maxDetourDistance: z.number().min(0).optional(),
    })
    .refine(
      (data) => {
        if (data.source && data.destination) {
          const [sLng, sLat] = data.source.location.coordinates;
          const [dLng, dLat] = data.destination.location.coordinates;
          const isSameCoord = Math.abs(sLng - dLng) < 0.0001 && Math.abs(sLat - dLat) < 0.0001;
          const isSameAddress = data.source.address.trim().toLowerCase() === data.destination.address.trim().toLowerCase();
          return !isSameCoord && !isSameAddress;
        }
        return true;
      },
      {
        message: 'Pickup and destination cannot be the same location',
        path: ['destination'],
      }
    )
    .refine(
      (data) => {
        if (data.departureTime && data.arrivalTime) {
          return new Date(data.arrivalTime) > new Date(data.departureTime);
        }
        return true;
      },
      {
        message: 'Arrival time must be after departure time',
        path: ['arrivalTime'],
      }
    ),
});

/**
 * Zod Schema for Searching Rides
 */
export const searchRideSchema = z.object({
  query: z.object({
    ...geoSearchFields,
    source: z.string().trim().max(300).optional(),
    destination: z.string().trim().max(300).optional(),
    departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v, 'Invalid search date').optional(),
    availableSeats: z.string().regex(/^[1-8]$/).optional(),
    rideVisibility: z.nativeEnum(RideVisibility).optional(),
    rideType: z.nativeEnum(RideType).optional(),
    driverRating: z.string().refine(v => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 5).optional(),
    vehicleType: z.string().optional(),
    allowWomenOnly: z.enum(['true', 'false']).optional(),
    sortBy: z.enum(['departureTime', 'createdAt', 'availableSeats', 'driverRating']).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
    page: z.string().regex(/^[1-9]\d*$/).refine(v => Number(v) <= 1000000, 'Page is too large').optional(),
    limit: z.string().regex(/^[1-9]\d*$/).refine(v => Number(v) <= 100, 'Maximum 100 results').optional(),
  }),
});

export type CreateRideInput = z.infer<typeof createRideSchema>['body'];
export type UpdateRideInput = z.infer<typeof updateRideSchema>['body'];
export type SearchRideQuery = z.infer<typeof searchRideSchema>['query'];
