import mongoose from 'mongoose';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { Notification } from '../models/notification.model.js';
import { getIO } from '../socket.js';
import { logger } from '../config/logger.js';

export class RideCronService {
  /**
   * Auto-expire outdated upcoming rides (where departureTime < current time - grace).
   * Also closes their dependent records so nothing is left "confirmed"/"pending" forever:
   * confirmed bookings -> CANCELLED (reason 'ride_expired'), open requests -> EXPIRED,
   * and each affected passenger gets an in-app notification (no email).
   * Returns the number of rides expired.
   */
  static async autoExpireOutdatedRides(graceMinutes = 0): Promise<number> {
    try {
      // Only expire once the driver can no longer start the ride (departure + grace),
      // so a driver who is a few minutes late doesn't lose a ride with waiting passengers.
      const cutoff = new Date(Date.now() - graceMinutes * 60 * 1000);
      const open = [RideStatus.UPCOMING, RideStatus.SCHEDULED];
      const rideIds = await Ride.find({
        isDeleted: false,
        rideStatus: { $in: open },
        departureTime: { $lt: cutoff },
      }).distinct('_id');
      if (rideIds.length === 0) return 0;

      // Re-check the status in the update so a ride started concurrently is never expired.
      const result = await Ride.updateMany(
        { _id: { $in: rideIds }, isDeleted: false, rideStatus: { $in: open } },
        { $set: { rideStatus: RideStatus.EXPIRED } }
      );
      if (result.modifiedCount > 0) {
        logger.info(`[RideCronService] Auto-expired ${result.modifiedCount} outdated upcoming rides.`);
      }

      const expiredIds = await Ride.find({ _id: { $in: rideIds }, rideStatus: RideStatus.EXPIRED }).distinct('_id');
      await this.closeDependents(expiredIds);

      return result.modifiedCount;
    } catch (error: any) {
      logger.error(`[RideCronService] Error in autoExpireOutdatedRides: ${error.message}`);
      return 0;
    }
  }

  private static async closeDependents(rideIds: mongoose.Types.ObjectId[]): Promise<void> {
    if (rideIds.length === 0) return;
    try {
      const bookings = await Booking.find({ rideId: { $in: rideIds }, bookingStatus: BookingStatus.CONFIRMED })
        .select('_id rideId passengerId')
        .lean();
      const requests = await RideRequest.find({
        rideId: { $in: rideIds },
        requestStatus: { $in: [RequestStatus.PENDING, RequestStatus.BROADCASTING, RequestStatus.ACCEPTED] },
      })
        .select('_id rideId passengerId')
        .lean();

      if (bookings.length > 0) {
        await Booking.updateMany(
          { _id: { $in: bookings.map((b) => b._id) }, bookingStatus: BookingStatus.CONFIRMED },
          { $set: { bookingStatus: BookingStatus.CANCELLED, cancellationReason: 'ride_expired' } }
        );
      }
      if (requests.length > 0) {
        await RideRequest.updateMany(
          {
            _id: { $in: requests.map((r) => r._id) },
            requestStatus: { $in: [RequestStatus.PENDING, RequestStatus.BROADCASTING, RequestStatus.ACCEPTED] },
          },
          { $set: { requestStatus: RequestStatus.EXPIRED } }
        );
      }

      // One notification per (passenger, ride), whether they held a booking or an open request.
      const targets = new Map<string, { userId: mongoose.Types.ObjectId; rideId: mongoose.Types.ObjectId; booked: boolean }>();
      for (const r of requests) {
        targets.set(`${r.passengerId}:${r.rideId}`, { userId: r.passengerId, rideId: r.rideId!, booked: false });
      }
      for (const b of bookings) {
        targets.set(`${b.passengerId}:${b.rideId}`, { userId: b.passengerId, rideId: b.rideId, booked: true });
      }
      for (const t of targets.values()) {
        try {
          const title = t.booked ? 'Your ride has expired' : 'Ride request expired';
          const message = t.booked
            ? 'The ride you booked did not start in time and has expired. Please search for another ride.'
            : 'The driver did not respond before departure, so your ride request has expired. Please search for another ride.';
          await Notification.create({
            userId: t.userId,
            type: 'RIDE_UPDATE',
            title,
            message,
            actionUrl: '/student/bookings',
            metadata: { rideId: t.rideId, reason: 'ride_expired' },
          });
          getIO()?.to(`user:${t.userId.toString()}`).emit('new_notification', {
            type: 'RIDE_UPDATE', title, message, actionUrl: '/student/bookings', isRead: false, createdAt: new Date(),
          });
        } catch (e: any) {
          logger.warn(`[RideCronService] Failed to notify passenger ${t.userId}: ${e.message}`);
        }
      }
    } catch (error: any) {
      logger.error(`[RideCronService] Error closing dependents of expired rides: ${error.message}`);
    }
  }
}
