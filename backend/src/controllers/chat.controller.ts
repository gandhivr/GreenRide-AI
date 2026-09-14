import { Request, Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { Chat } from '../models/chat.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * GET /api/rides/:rideId/messages
 * Fetches authenticated chat history for a ride.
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

  if (!isDriver && !booking) {
    throw new ApiError(403, 'You are not authorized to view chat history for this ride');
  }

  const messages = await Chat.find({ rideId })
    .sort({ createdAt: 1 })
    .populate('sender', 'fullName role email');

  sendResponse(res, 200, 'Ride messages retrieved successfully', {
    rideId,
    messages,
    isReadOnly: [RideStatus.COMPLETED, RideStatus.CANCELLED, RideStatus.EXPIRED].includes(ride.rideStatus),
  });
});
