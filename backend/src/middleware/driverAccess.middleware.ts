import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth.middleware.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { canOfferRides } from '../services/accessPolicy.service.js';

/** Backend-authoritative driver gate. User-supplied status fields are never consulted. */
export const requireVerifiedDriver = catchAsync(
  async (req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));

    const profile = await DriverProfile.findOne({ userId: req.user._id }).select('verificationStatus');
    if (!profile || !canOfferRides(req.user, profile.verificationStatus)) {
      return next(new ApiError(403, 'Verified driver status is required to offer or manage rides'));
    }

    next();
  }
);
