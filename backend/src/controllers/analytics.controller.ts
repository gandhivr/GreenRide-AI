import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { User, UserRole } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { SOS } from '../models/sos.model.js';
import { GreenPoints } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * GET /api/admin/analytics
 * Authentic MongoDB aggregation analytics for Admin console.
 */
export const getAdminAnalytics = catchAsync(async (_req: AuthenticatedRequest, res: Response) => {
  const [
    totalStudents,
    totalDrivers,
    verifiedDrivers,
    totalRides,
    completedRides,
    cancelledRides,
    confirmedBookings,
    activeSOS,
    resolvedSOS,
    greenPointsAgg,
    carbonAgg,
    topSources,
    topDestinations,
  ] = await Promise.all([
    User.countDocuments({ role: UserRole.STUDENT }),
    User.countDocuments({ role: UserRole.DRIVER }),
    DriverProfile.countDocuments({ verificationStatus: VerificationLifecycleStatus.VERIFIED }),
    Ride.countDocuments({}),
    Ride.countDocuments({ rideStatus: RideStatus.COMPLETED }),
    Ride.countDocuments({ rideStatus: RideStatus.CANCELLED }),
    Booking.countDocuments({ bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] } }),
    SOS.countDocuments({ emergencyStatus: { $in: ['triggered', 'acknowledged'] } }),
    SOS.countDocuments({ emergencyStatus: 'resolved' }),
    GreenPoints.aggregate([{ $group: { _id: null, total: { $sum: '$earnedPoints' } } }]),
    CarbonSaving.aggregate([{ $group: { _id: null, total: { $sum: '$carbonSaved' } } }]),
    Ride.aggregate([
      // Review #14: a place used by fewer than 3 drivers can be someone's home - never listed.
      { $group: { _id: '$source.address', count: { $sum: 1 }, drivers: { $addToSet: '$driverId' } } },
      { $match: { $expr: { $gte: [{ $size: '$drivers' }, 3] } } },
      { $project: { drivers: 0 } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]),
    Ride.aggregate([
      // Review #14: a place used by fewer than 3 drivers can be someone's home - never listed.
      { $group: { _id: '$destination.address', count: { $sum: 1 }, drivers: { $addToSet: '$driverId' } } },
      { $match: { $expr: { $gte: [{ $size: '$drivers' }, 3] } } },
      { $project: { drivers: 0 } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const totalGreenPoints = greenPointsAgg.length > 0 ? greenPointsAgg[0].total : 0;
  const totalCarbonSavedKg = carbonAgg.length > 0 ? Number(carbonAgg[0].total.toFixed(2)) : 0;

  sendResponse(res, 200, 'Admin analytics retrieved successfully', {
    metrics: {
      totalStudents,
      totalDrivers,
      verifiedDrivers,
      totalRides,
      completedRides,
      cancelledRides,
      confirmedBookings,
      activeSOS,
      resolvedSOS,
      totalGreenPoints,
      totalCarbonSavedKg,
    },
    topSources: topSources.map((s) => ({ location: s._id || 'Unknown', count: s.count })),
    topDestinations: topDestinations.map((d) => ({ location: d._id || 'Unknown', count: d.count })),
  });
});
