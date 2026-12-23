import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { Chat } from '../models/chat.model.js';
import { UserRole } from '../models/user.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { SosService } from '../services/sos.service.js';
import { sosEnabled } from '../config/sos.js';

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

  // Admin break-glass access (N12): Safety Operators (read + write) and System Admins (read only),
  // and only while an SOS on this ride is open or was resolved less than 24 hours ago.
  let isAdminWithEmergencyAccess = false;
  let adminAccess: 'none' | 'read' | 'write' = 'none';
  if (user.role === UserRole.ADMIN) {
    adminAccess = await SosService.adminIncidentChatAccess(user, String(rideId));
    if (adminAccess === 'none') {
      throw new ApiError(
        403,
        sosEnabled()
          ? 'Ride messages are private. Safety Operators and System Admins can open them only while an SOS on this ride is open or was resolved in the last 24 hours.'
          : 'Ride messages are private to the driver and passengers.'
      );
    }
    isAdminWithEmergencyAccess = true;
  }

  if (!isDriver && !booking && !isAdminWithEmergencyAccess) {
    throw new ApiError(403, 'You are not authorized to view chat history for this ride');
  }

  const messages = await Chat.find({ rideId })
    .sort({ createdAt: 1 })
    .populate('sender', 'fullName role')
    .lean();

  sendResponse(res, 200, 'Ride messages retrieved successfully', {
    rideId,
    messages,
    isReadOnly: (isAdminWithEmergencyAccess && adminAccess !== 'write') || [RideStatus.COMPLETED, RideStatus.CANCELLED, RideStatus.EXPIRED].includes(ride.rideStatus),
    isEmergencyAudit: isAdminWithEmergencyAccess,
  });
});

