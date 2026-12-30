import mongoose from 'mongoose';
import { RideAlert, IRideAlert } from '../models/rideAlert.model.js';
import { IRide } from '../models/ride.model.js';
import { Notification } from '../models/notification.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';

export const MAX_ALERTS_PER_USER = 10;

// Earth radius in meters
const EARTH_RADIUS_METERS = 6371000;

function calculateDistanceMeters(coord1: [number, number], coord2: [number, number]): number {
  const [lon1, lat1] = coord1;
  const [lon2, lat2] = coord2;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export class RideAlertService {
  /**
   * Create an availability alert
   */
  static async createAlert(
    passengerId: string,
    data: {
      savedRouteId?: string;
      name?: string;
      source: { address: string; location: { type: 'Point'; coordinates: [number, number] } };
      destination: { address: string; location: { type: 'Point'; coordinates: [number, number] } };
      departureDate?: string;
      earliestTime?: string;
      latestTime?: string;
      seatsNeeded?: number;
      maxWalkingDistanceMeters?: number;
    }
  ): Promise<IRideAlert> {
    const existingCount = await RideAlert.countDocuments({ passengerId, isActive: true });
    if (existingCount >= MAX_ALERTS_PER_USER) {
      throw new ApiError(
        400,
        `Maximum active alerts limit (${MAX_ALERTS_PER_USER}) reached. Please remove or pause older alerts.`
      );
    }

    const alert = await RideAlert.create({
      passengerId,
      savedRouteId: data.savedRouteId,
      name: data.name?.trim() || 'Commute Alert',
      source: data.source,
      destination: data.destination,
      departureDate: data.departureDate,
      earliestTime: data.earliestTime,
      latestTime: data.latestTime,
      seatsNeeded: data.seatsNeeded || 1,
      maxWalkingDistanceMeters: data.maxWalkingDistanceMeters || 1000,
      isActive: true,
      notifiedRideIds: [],
    });

    logger.info(`[RideAlertService] Passenger ${passengerId} created ride alert: ${alert._id}`);
    return alert;
  }

  /**
   * Get user's alerts
   */
  static async getMyAlerts(passengerId: string): Promise<IRideAlert[]> {
    return RideAlert.find({ passengerId }).sort({ createdAt: -1 });
  }

  /**
   * Toggle active state of an alert
   */
  static async toggleAlert(passengerId: string, alertId: string, isActive: boolean): Promise<IRideAlert> {
    if (!mongoose.isValidObjectId(alertId)) {
      throw new ApiError(400, 'Invalid alert ID');
    }
    const alert = await RideAlert.findOne({ _id: alertId, passengerId });
    if (!alert) {
      throw new ApiError(404, 'Ride alert not found');
    }
    alert.isActive = isActive;
    await alert.save();
    return alert;
  }

  /**
   * Delete an alert
   */
  static async deleteAlert(passengerId: string, alertId: string): Promise<void> {
    if (!mongoose.isValidObjectId(alertId)) {
      throw new ApiError(400, 'Invalid alert ID');
    }
    const result = await RideAlert.deleteOne({ _id: alertId, passengerId });
    if (result.deletedCount === 0) {
      throw new ApiError(404, 'Ride alert not found');
    }
    logger.info(`[RideAlertService] Passenger ${passengerId} deleted alert ${alertId}`);
  }

  /**
   * Match an incoming or newly generated ride against active passenger alerts
   */
  static async matchAndNotifyAlerts(ride: IRide): Promise<number> {
    const activeAlerts = await RideAlert.find({
      isActive: true,
      passengerId: { $ne: ride.driverId },
      notifiedRideIds: { $ne: ride._id },
    });

    if (activeAlerts.length === 0) return 0;

    let matchedCount = 0;
    const remainingSeats = (ride.availableSeats || 0) - (ride.bookedSeats || 0);

    for (const alert of activeAlerts) {
      if (alert.seatsNeeded > remainingSeats) continue;

      // Date check if specified on alert
      if (alert.departureDate) {
        const rideDateStr = new Date(ride.departureTime.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
        if (alert.departureDate !== rideDateStr) continue;
      }

      // Time window check if specified
      if (alert.earliestTime || alert.latestTime) {
        const rideHours = String(new Date(ride.departureTime.getTime() + 5.5 * 60 * 60 * 1000).getUTCHours()).padStart(2, '0');
        const rideMinutes = String(new Date(ride.departureTime.getTime() + 5.5 * 60 * 60 * 1000).getUTCMinutes()).padStart(2, '0');
        const rideTimeStr = `${rideHours}:${rideMinutes}`;

        if (alert.earliestTime && rideTimeStr < alert.earliestTime) continue;
        if (alert.latestTime && rideTimeStr > alert.latestTime) continue;
      }

      // Check distance from alert source to ride source or intermediate stops
      const sourceDist = calculateDistanceMeters(alert.source.location.coordinates, ride.source.location.coordinates);
      const isSourceClose = sourceDist <= alert.maxWalkingDistanceMeters;

      // Check distance to destination
      const destDist = calculateDistanceMeters(
        alert.destination.location.coordinates,
        ride.destination.location.coordinates
      );
      const isDestClose = destDist <= alert.maxWalkingDistanceMeters;

      if (isSourceClose && isDestClose) {
        // MATCH FOUND!
        alert.notifiedRideIds.push(ride._id as mongoose.Types.ObjectId);
        await alert.save();

        // Create generic non-leaking alert notification
        const departureIST = new Date(ride.departureTime.getTime() + 5.5 * 60 * 60 * 1000)
          .toISOString()
          .replace('T', ' ')
          .slice(0, 16);

        await Notification.create({
          userId: alert.passengerId,
          type: 'RIDE_ALERT',
          title: '🚗 Commute Ride Available!',
          message: `A matching ride towards your destination is scheduled for ${departureIST} IST with ${remainingSeats} seat(s) available.`,
          // The schema has no `data` field (it was silently dropped); the app links through actionUrl.
          actionUrl: `/student/ride/${ride._id.toString()}`,
        });

        matchedCount++;
        logger.info(`[RideAlertService] Dispatched match alert to passenger ${alert.passengerId} for ride ${ride._id}`);
      }
    }

    return matchedCount;
  }
}
