import { Ride, RideStatus } from '../models/ride.model.js';
import { logger } from '../config/logger.js';

export class RideCronService {
  /**
   * Auto-expire outdated upcoming rides (where departureTime < current time)
   */
  static async autoExpireOutdatedRides(): Promise<number> {
    try {
      const now = new Date();
      const result = await Ride.updateMany(
        {
          isDeleted: false,
          rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
          departureTime: { $lt: now },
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
