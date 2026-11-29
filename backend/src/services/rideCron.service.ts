import { Ride, RideStatus } from '../models/ride.model.js';
import { logger } from '../config/logger.js';

export class RideCronService {
  /**
   * Auto-expire outdated upcoming rides (where departureTime < current time)
   */
  static async autoExpireOutdatedRides(graceMinutes = 0): Promise<number> {
    try {
      // Only expire once the driver can no longer start the ride (departure + grace),
      // so a driver who is a few minutes late doesn't lose a ride with waiting passengers.
      const cutoff = new Date(Date.now() - graceMinutes * 60 * 1000);
      const result = await Ride.updateMany(
        {
          isDeleted: false,
          rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
          departureTime: { $lt: cutoff },
        },
        {
          $set: { rideStatus: RideStatus.EXPIRED },
        }
      );

      if (result.modifiedCount > 0) {
        logger.info(`[RideCronService] Auto-expired ${result.modifiedCount} outdated upcoming rides.`);
      }

      return result.modifiedCount;
    } catch (error: any) {
      logger.error(`[RideCronService] Error in autoExpireOutdatedRides: ${error.message}`);
      return 0;
    }
  }
}
