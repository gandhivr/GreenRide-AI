import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { RideService } from '../services/ride.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';

export class RideController {
  static getVehicles = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const vehicles = await RideService.getEligibleVehicles(req.user!._id.toString());
    sendResponse(res, 200, 'Available vehicles', { vehicles });
  });
  static getMyRide = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const ride = await RideService.getMyRide(req.params.id as string, req.user!._id.toString());
    sendResponse(res, 200, 'Your ride', { ride });
  });
  /**
   * POST /api/rides
   * Create a new Ride Offer (Driver Only)
   */
  static createRide = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const driverId = req.user!._id.toString();
    const ride = await RideService.createRide(driverId, req.body);
    sendResponse(res, 201, 'Ride offer created successfully', { ride });
  });

  /**
   * PATCH /api/rides/:id
   * Update an existing Ride (Owner Driver Only)
   */
  static updateRide = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const driverId = req.user!._id.toString();
    const rideId = req.params.id as string;
    const ride = await RideService.updateRide(rideId, driverId, req.body);
    sendResponse(res, 200, 'Ride updated successfully', { ride });
  });

  /**
   * DELETE /api/rides/:id
   * Soft Delete a Ride (Owner Driver Only)
   */
  static deleteRide = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const driverId = req.user!._id.toString();
    const rideId = req.params.id as string;
    const result = await RideService.deleteRide(rideId, driverId);
    sendResponse(res, 200, 'Ride cancelled successfully', result);
  });

  /**
   * PATCH /api/rides/:id/start
   * Start a Ride (Owner Driver Only)
   */
  static startRide = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const driverId = req.user!._id.toString();
    const rideId = req.params.id as string;
    const ride = await RideService.startRide(rideId, driverId);
    sendResponse(res, 200, 'Ride started successfully', { ride });
  });

  /**
   * PATCH /api/rides/:id/complete
   * Complete a Ride (Owner Driver Only)
   */
  static completeRide = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const driverId = req.user!._id.toString();
    const rideId = req.params.id as string;
    const ride = await RideService.completeRide(rideId, driverId);
    sendResponse(res, 200, 'Ride completed successfully', { ride });
  });

  /**
   * GET /api/rides/:id
   * Get Single Ride Details by ID
   */
  static getRide = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const rideId = req.params.id as string;
    const ride = await RideService.getRideById(rideId);
    sendResponse(res, 200, 'Ride details fetched successfully', { ride });
  });

  /**
   * GET /api/rides
   * Search & Filter Available Rides
   */
  static getAllRides = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const query = req.query as any;
    const result = await RideService.searchRides(query);
    sendResponse(res, 200, 'Available rides fetched successfully', result);
  });

  /**
   * GET /api/rides/my
   * Get My Hosted Rides (Driver Only)
   */
  static getMyRides = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const driverId = req.user!._id.toString();
    const status = req.query.status as string | undefined;
    const rides = await RideService.getMyRides(driverId, status);
    sendResponse(res, 200, 'My rides fetched successfully', { rides, total: rides.length });
  });

  /**
   * GET /api/rides/live-available
   * Discover live active and available drivers on corridor / nearby
   */
  static getLiveAvailableDrivers = catchAsync(async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const query = req.query as any;
    const result = await RideService.getLiveAvailableDrivers({
      pickupLat: query.pickupLat ? Number(query.pickupLat) : undefined,
      pickupLng: query.pickupLng ? Number(query.pickupLng) : undefined,
      destLat: query.destLat ? Number(query.destLat) : undefined,
      destLng: query.destLng ? Number(query.destLng) : undefined,
      radius: query.radius ? Number(query.radius) : undefined,
      corridor: query.corridor as string | undefined,
    });
    sendResponse(res, 200, 'Live available drivers fetched successfully', result);
  });
}
