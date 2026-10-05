import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { Chat } from '../models/chat.model.js';
import { UserRole } from '../models/user.model.js';
import { SOS } from '../models/sos.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * GET /api/rides/:rideId/messages
 * Fetches authenticated chat history for a ride.
 *
 * Privacy & Security Guarantees:
 * 1. Driver of the ride can view chat history.
 * 2. Confirmed/Ongoing/Completed passengers of the ride can view chat history.
 * 3. Unrelated students/drivers are strictly blocked with 403 Forbidden.
 * 4. Administrators can ONLY view chat history if an SOS emergency has been triggered for this ride.
 *    Without an SOS event, administrators are blocked with 403 Forbidden to protect commuter privacy.
 */
export const getRideMessages = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const { rideId } = req.params;
  const user = req.user;

  if (!user) {
    throw new ApiError(401, 'User is not authenticated');
  }

  const ride = await Ride.findById(rideId);
  if (!ride) {
    throw new ApiError(404, 'Ride not found');
  }

  const isDriver = ride.driverId.toString() === user._id.toString();
  const booking = await Booking.findOne({
    rideId,
    passengerId: user._id,
    bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING, BookingStatus.COMPLETED] },
  });

  // Admin Break-Glass Access: ONLY permitted if an emergency SOS incident exists for this ride
  let isAdminWithEmergencyAccess = false;
  if (user.role === UserRole.ADMIN) {
    const sosIncident = await SOS.findOne({ rideId });
    if (sosIncident) {
      isAdminWithEmergencyAccess = true;
    } else {
      throw new ApiError(
        403,
        'Commuter privacy protection active: Administrators may only inspect ride messages when an emergency SOS has been reported for this ride.'
      );
    }
  }

  if (!isDriver && !booking && !isAdminWithEmergencyAccess) {
    throw new ApiError(403, 'You are not authorized to view chat history for this ride');
  }

  const messages = await Chat.find({ rideId })
    .sort({ createdAt: 1 })
    .populate('sender', 'fullName role email');

  sendResponse(res, 200, 'Ride messages retrieved successfully', {
    rideId,
    messages,
    isReadOnly: isAdminWithEmergencyAccess || [RideStatus.COMPLETED, RideStatus.CANCELLED, RideStatus.EXPIRED].includes(ride.rideStatus),
    isEmergencyAudit: isAdminWithEmergencyAccess,
  });
});

