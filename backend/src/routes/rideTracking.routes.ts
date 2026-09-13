import { Router } from 'express';
import { RideTrackingController } from '../controllers/rideTracking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { requireVerifiedDriver } from '../middleware/driverAccess.middleware.js';
import { UserRole } from '../models/user.model.js';

const router = Router();

/**
 * Driver: Publish live GPS location update
 */
router.patch(
  '/rides/:rideId/location',
  authenticate,
  authorizeRoles(UserRole.DRIVER),
  requireVerifiedDriver,
  RideTrackingController.updateLocation
);

/**
 * Passenger / Driver / Admin: Retrieve current live tracking coordinates & freshness
 */
router.get(
  '/rides/:rideId/location',
  authenticate,
  RideTrackingController.getTracking
);

export default router;
