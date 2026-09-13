import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { RideTrackingService } from '../services/rideTracking.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';

import { updateLocationSchema } from '../validations/tracking.validation.js';

export class RideTrackingController {
  /**
   * PATCH /api/rides/:rideId/location
   * Driver pushes GPS coordinates.
   */
  static updateLocation = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const parseResult = updateLocationSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ApiError(400, parseResult.error.issues.map((i) => i.message).join(', '));
    }

    const driverId = (req.user!._id || (req.user as any).id).toString();
    const rideId = req.params.rideId as string;

    try {
      const result = await RideTrackingService.updateDriverLocation(driverId, rideId, parseResult.data);
      const message = result.ignoredStaleSample
        ? 'Stale location sample ignored; latest coordinate retained'
        : 'Live location updated successfully';

      sendResponse(res, 200, message, {
        rideId,
        currentLocation: result.ride.currentLocation,
        locationCapturedAt: result.ride.locationCapturedAt,
        locationUpdatedAt: result.ride.locationUpdatedAt,
        locationSequence: result.ride.locationSequence,
        ignoredStaleSample: result.ignoredStaleSample,
      });
    } catch (error: any) {
      if (error instanceof ApiError && error.statusCode === 429 && (error as any).retryAfter) {
        res.set('Retry-After', String((error as any).retryAfter));
      }
      throw error;
    }
  });

  /**
   * GET /api/rides/:rideId/location
   * Authorized participant gets live tracking status.
   */
  static getTracking = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = (req.user!._id || (req.user as any).id).toString();
    const rideId = req.params.rideId as string;

    const trackingData = await RideTrackingService.getRideTracking(userId, rideId);
    sendResponse(res, 200, 'Ride tracking status fetched successfully', trackingData);
  });
}
