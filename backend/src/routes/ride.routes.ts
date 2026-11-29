import { Router, ErrorRequestHandler } from 'express';
import { ApiError } from '../utils/ApiError.util.js';
import mongoose from 'mongoose';
import { RideController } from '../controllers/ride.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { requireVerifiedDriver } from '../middleware/driverAccess.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { UserRole } from '../models/user.model.js';
import { createRideSchema, updateRideSchema, searchRideSchema } from '../validations/ride.validation.js';

const router = Router();

/**
 * @route POST /api/rides
 * @desc Create a new ride offer (Driver only)
 */
router.post(
  '/',
  authenticate,
  authorizeRoles(UserRole.DRIVER),
  requireVerifiedDriver,
  validate(createRideSchema),
  RideController.createRide
);

/**
 * @route GET /api/rides
 * @desc Search & filter available rides (Public/Students)
 */
router.get('/', authenticate, validate(searchRideSchema), RideController.getAllRides);

/**
 * @route GET /api/rides/my
 * @desc Get rides created by logged-in driver (Driver only)
 */
router.get('/my', authenticate, authorizeRoles(UserRole.DRIVER), requireVerifiedDriver, RideController.getMyRides);

/**
 * @route GET /api/rides/live-available
 * @desc Get real-time available drivers on corridor / nearby (Passenger / Student)
 */
// Only passengers (and admins) can see the radar; drivers have no reason to watch other drivers.
router.get('/live-available', authenticate, authorizeRoles(UserRole.STUDENT, UserRole.ADMIN), RideController.getLiveAvailableDrivers);

/**
 * @route GET /api/rides/:id
 * @desc Get single ride details by ID
 */
router.get('/vehicles', authenticate, requireVerifiedDriver, RideController.getVehicles);
router.get('/my/:id', authenticate, requireVerifiedDriver, RideController.getMyRide);
router.patch('/:id/cancel', authenticate, requireVerifiedDriver, RideController.deleteRide);
router.get('/:id', authenticate, RideController.getRide);

/**
 * @route PATCH /api/rides/:id
 * @desc Update a ride (Owner Driver only)
 */
router.patch(
  '/:id',
  authenticate,
  authorizeRoles(UserRole.DRIVER),
  requireVerifiedDriver,
  validate(updateRideSchema),
  RideController.updateRide
);

/**
 * @route DELETE /api/rides/:id
 * @desc Soft delete a ride (Owner Driver only)
 */
router.delete('/:id', authenticate, authorizeRoles(UserRole.DRIVER), requireVerifiedDriver, RideController.deleteRide);

/**
 * @route PATCH /api/rides/:id/start
 * @desc Start a ride (upcoming -> active) (Owner Driver only)
 */
router.patch('/:id/start', authenticate, authorizeRoles(UserRole.DRIVER), requireVerifiedDriver, RideController.startRide);

/**
 * @route PATCH /api/rides/:id/complete
 * @desc Complete a ride (active -> completed) (Owner Driver only)
 */
router.patch('/:id/complete', authenticate, authorizeRoles(UserRole.DRIVER), requireVerifiedDriver, RideController.completeRide);

// Keep database details out of ride responses, including in development mode.
const rideErrors: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = error instanceof ApiError ? error.statusCode : error instanceof mongoose.Error.VersionError || error instanceof mongoose.Error.DocumentNotFoundError ? 409 : 500;
  const message = error instanceof ApiError ? error.message : status === 409 ? 'Ride changed. Refresh and try again' : 'Unable to process this ride. Please try again';
  res.status(status).json({ success: false, message });
};
router.use(rideErrors);
export default router;
