import mongoose from 'mongoose';
import { ADMIN_CAPABILITIES, hasAdminCapability } from '../config/adminCapabilities.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { coarsenCoordinate } from '../utils/privacy.util.js';
import { Ride, RideStatus, IRide } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { User, UserRole, AccountStatus, IUser } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { canOfferRides } from './accessPolicy.service.js';
import { TRACKING_CONFIG } from '../config/tracking.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { UpdateLocationInput } from '../validations/tracking.validation.js';

/**
 * Haversine formula to compute great-circle distance between two geographic coordinates in kilometers.
 */
function calculateHaversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface TrackingLocationDTO {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  heading?: number;
  speed?: number;
  capturedAt?: Date;
  updatedAt?: Date;
}

export interface TrackingStatusResponse {
  route?: {source: IRide["source"]; destination: IRide["destination"]; departureTime: Date};
  driver?: {
    _id: string;
    fullName: string;
    phone?: string;
    profileImage?: string;
  };
  rideId: string;
  rideStatus: RideStatus;
  /** Only for a passenger: the state of their own booking. */
  bookingStatus?: BookingStatus;
  trackingActive: boolean;
  location: TrackingLocationDTO | null;
  isStale: boolean;
  secondsSinceUpdate?: number;
  message?: string;
}

/** Minimal payload for a passenger whose request is still waiting for the driver (no live data). */
export interface AwaitingDriverResponse {
  trackingActive: false;
  status: 'awaiting_driver';
  ride: { source: IRide['source']; destination: IRide['destination']; departureTime: Date };
  driver: { firstName: string };
  message: string;
}

/** Payload for a passenger whose booking has ended: what happened, but no position, phone or image. */
export interface EndedBookingResponse {
  rideId: string;
  rideStatus: RideStatus;
  bookingStatus: BookingStatus;
  trackingActive: false;
  location: null;
  isStale: true;
  route: { source: { address: string }; destination: { address: string }; departureTime: Date };
  driver?: { _id: string; fullName: string };
  message: string;
}

const ENDED_BOOKING_MESSAGES: Partial<Record<BookingStatus, string>> = {
  [BookingStatus.COMPLETED]: 'Your trip is complete. Live tracking is inactive.',
  [BookingStatus.CANCELLED]: 'Your booking was cancelled. Live tracking is inactive.',
  [BookingStatus.NO_SHOW]: 'You were not marked on board for this trip. Live tracking is inactive.',
};

export class RideTrackingService {
  /**
   * Helper: Require authenticated, active, verified driver who owns the ride
   */
  private static async requireVerifiedRideOwner(driverId: string, rideId: string): Promise<IRide> {
    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    const user = await User.findById(driverId);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE || !user.isVerified || user.role !== UserRole.DRIVER) {
      throw new ApiError(403, 'Active verified driver account is required to publish location updates');
    }

    const profile = await DriverProfile.findOne({ userId: driverId });
    if (!profile || !canOfferRides(user, profile.verificationStatus)) {
      throw new ApiError(403, 'Verified driver profile is required to publish location updates');
    }

    const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false });
    if (!ride) {
      // Check if ride exists under another driver for accurate IDOR blocking
      const otherRide = await Ride.findById(rideId);
      if (otherRide) {
        throw new ApiError(403, 'You are not authorized to publish location updates for another driver’s ride');
      }
      throw new ApiError(404, 'Ride not found');
    }

    return ride;
  }

  /**
   * PATCH /api/rides/:rideId/location
   * Driver pushes GPS coordinates.
   */
  static async updateDriverLocation(
    driverId: string,
    rideId: string,
    input: UpdateLocationInput
  ): Promise<{ ride: IRide; ignoredStaleSample: boolean }> {
    const ride = await this.requireVerifiedRideOwner(driverId, rideId);
    const now = Date.now();

    // 1. Ride Lifecycle Status & Timing Window Check
    if (
      ride.rideStatus === RideStatus.COMPLETED ||
      ride.rideStatus === RideStatus.CANCELLED ||
      ride.rideStatus === RideStatus.EXPIRED
    ) {
      throw new ApiError(400, `Cannot update location for a ${ride.rideStatus} ride.`);
    }

    if (ride.rideStatus === RideStatus.SCHEDULED || ride.rideStatus === RideStatus.UPCOMING) {
      const depTime = ride.departureTime.getTime();
      const earlyWindow = depTime - TRACKING_CONFIG.PRE_RIDE_WINDOW_EARLY_MINUTES * 60 * 1000;
      const lateWindow = depTime + TRACKING_CONFIG.PRE_RIDE_WINDOW_LATE_MINUTES * 60 * 1000;

      if (now < earlyWindow) {
        throw new ApiError(
          400,
          `Too early to start location tracking. Tracking window opens ${TRACKING_CONFIG.PRE_RIDE_WINDOW_EARLY_MINUTES} minutes before scheduled departure.`
        );
      }
      if (now > lateWindow) {
        throw new ApiError(
          400,
          `Tracking window for this scheduled ride has expired. Ride must be started within ${TRACKING_CONFIG.PRE_RIDE_WINDOW_LATE_MINUTES} minutes of departure.`
        );
      }
    }

    // 2. Client Capture Timestamp Validation & Clock Skew Protection
    let validatedCapturedAt: Date;
    if (input.clientTimestamp !== undefined) {
      const clientTime =
        typeof input.clientTimestamp === 'number'
          ? input.clientTimestamp
          : new Date(input.clientTimestamp).getTime();

      if (isNaN(clientTime) || !Number.isFinite(clientTime)) {
        throw new ApiError(400, 'Invalid client timestamp format');
      }

      if (clientTime > now + TRACKING_CONFIG.MAX_FUTURE_CLOCK_SKEW_MS) {
        throw new ApiError(400, 'Client timestamp is too far in the future');
      }

      if (clientTime < now - TRACKING_CONFIG.MAX_PAST_SAMPLE_AGE_MS) {
        throw new ApiError(400, 'Client timestamp is excessively old');
      }

      validatedCapturedAt = new Date(clientTime);
    } else {
      validatedCapturedAt = new Date(now);
    }

    // 3. Update Throttling (Server-Side Rate Limit: 3000ms)
    if (ride.locationUpdatedAt) {
      const elapsedSinceLastUpdateMs = now - ride.locationUpdatedAt.getTime();
      if (elapsedSinceLastUpdateMs < TRACKING_CONFIG.LIVE_LOCATION_MIN_UPDATE_INTERVAL_MS) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((TRACKING_CONFIG.LIVE_LOCATION_MIN_UPDATE_INTERVAL_MS - elapsedSinceLastUpdateMs) / 1000)
        );
        const error = new ApiError(
          429,
          `Location update throttled. Minimum update interval is ${TRACKING_CONFIG.LIVE_LOCATION_MIN_UPDATE_INTERVAL_MS / 1000} seconds.`
        );
        (error as any).retryAfter = retryAfterSeconds;
        throw error;
      }
    }

    // 4. GPS Accuracy Threshold & Quality Enforcement
    if (input.accuracyMeters !== undefined && input.accuracyMeters > TRACKING_CONFIG.MAX_ALLOWED_ACCURACY_METERS) {
      throw new ApiError(400, 'GPS accuracy is too degraded to be usable');
    }

    // 5. Stale / Out-of-Order Sample Check
    // If incoming capturedAt is older than or equal to already stored capturedAt, safely ignore it without regressing coordinate
    if (ride.locationCapturedAt && validatedCapturedAt <= ride.locationCapturedAt) {
      logger.warn(
        `[RideTrackingService] Stale GPS sample ignored for ride ${rideId}. Stored capturedAt >= incoming capturedAt.`
      );
      return {
        ride,
        ignoredStaleSample: true,
      };
    }

    // 6. Impossible Location Jump Protection (Accounting for GPS Accuracy)
    if (
      ride.currentLocation &&
      ride.currentLocation.location &&
      ride.currentLocation.location.coordinates &&
      ride.locationUpdatedAt
    ) {
      const accuracy = input.accuracyMeters;
      // Only enforce velocity jump rejection if accuracy is good/reliable (<= 200m)
      if (accuracy === undefined || accuracy <= TRACKING_CONFIG.MAX_ACCURACY_FOR_JUMP_CHECK_METERS) {
        const [prevLng, prevLat] = ride.currentLocation.location.coordinates;
        const elapsedMs = now - ride.locationUpdatedAt.getTime();

        if (elapsedMs > 1000) {
          const distKm = calculateHaversineDistanceKm(prevLat, prevLng, input.latitude, input.longitude);
          const elapsedHours = elapsedMs / (1000 * 60 * 60);
          const impliedSpeedKmh = distKm / elapsedHours;

          if (impliedSpeedKmh > TRACKING_CONFIG.MAX_REASONABLE_TRACKING_SPEED_KMH) {
            throw new ApiError(
              400,
              `Impossible location jump detected. Implied speed of ${Math.round(impliedSpeedKmh)} km/h exceeds maximum threshold.`
            );
          }
        }
      } else {
        logger.info(
          `[RideTrackingService] Skipping speed check for ride ${rideId} due to GPS uncertainty (${accuracy}m > ${TRACKING_CONFIG.MAX_ACCURACY_FOR_JUMP_CHECK_METERS}m)`
        );
      }
    }

    // 6. Atomic Out-of-Order Conditional Update
    // An older or duplicate captured timestamp MUST NEVER overwrite a newer recorded sample
    const serverTimestamp = new Date(now);
    const updatedRide = await Ride.findOneAndUpdate(
      {
        _id: ride._id,
        driverId,
        $or: [
          { locationCapturedAt: { $exists: false } },
          { locationCapturedAt: { $lt: validatedCapturedAt } },
        ],
      },
      {
        $set: {
          currentLocation: {
            address: ride.currentLocation?.address || '',
            location: {
              type: 'Point',
              coordinates: [input.longitude, input.latitude], // Strictly GeoJSON: [longitude, latitude]
            },
            accuracyMeters: input.accuracyMeters,
            heading: input.heading,
            speed: input.speed,
          },
          locationCapturedAt: validatedCapturedAt,
          locationUpdatedAt: serverTimestamp,
        },
        $inc: { locationSequence: 1 },
      },
      { new: true }
    );

    if (!updatedRide) {
      // Sample was older or equal to an already stored sample; safely ignore update without regressing coordinate
      logger.warn(
        `[RideTrackingService] Stale GPS sample ignored for ride ${rideId}. Stored capturedAt >= incoming capturedAt.`
      );
      const currentDoc = await Ride.findById(ride._id);
      return {
        ride: currentDoc || ride,
        ignoredStaleSample: true,
      };
    }

    logger.info(
      `[RideTrackingService] Updated live location for ride ${rideId} to [${input.longitude}, ${input.latitude}]`
    );
    return {
      ride: updatedRide,
      ignoredStaleSample: false,
    };
  }

  /**
   * GET /api/rides/:rideId/location
   * Authorized participant fetches current tracking status.
   */
  static async getRideTracking(
    userId: string,
    rideId: string
  ): Promise<TrackingStatusResponse | AwaitingDriverResponse | EndedBookingResponse> {
    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    const user = await User.findById(userId);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE || !user.isVerified) {
      throw new ApiError(401, 'Active verified account is required to view ride tracking');
    }

    const ride = await Ride.findOne({ _id: rideId, isDeleted: false }).populate(
      'driverId',
      'fullName phone profileImage'
    );
    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    const driverObj = ride.driverId as any;
    const driverData =
      driverObj && typeof driverObj === 'object' && driverObj.fullName
        ? {
            _id: driverObj._id?.toString(),
            fullName: driverObj.fullName,
            phone: driverObj.phone,
            profileImage: driverObj.profileImage,
          }
        : undefined;

    // Authorization Check: Must be Ride Driver, Booked Passenger, or Admin
    const isDriver = (driverObj?._id || ride.driverId).toString() === userId.toString();
    const isAdmin = user.role === UserRole.ADMIN;

    let bookingStatus: BookingStatus | undefined;
    if (!isDriver && !isAdmin) {
      const booking = await Booking.findOne({ rideId: ride._id, passengerId: user._id });
      if (!booking) {
        // A passenger whose request is still pending may see a calm "waiting" state, but no live data.
        const pending = await RideRequest.exists({
          rideId: ride._id,
          passengerId: user._id,
          requestStatus: { $in: [RequestStatus.PENDING, RequestStatus.BROADCASTING] },
        });
        if (pending) {
          const firstName = String(driverObj?.fullName || 'your driver').trim().split(/\s+/)[0];
          return {
            trackingActive: false,
            status: 'awaiting_driver',
            ride: {
              source: ride.source,
              destination: ride.destination,
              departureTime: ride.departureTime,
            },
            driver: { firstName },
            message: `Waiting for ${firstName} to accept your request.`,
          };
        }
        throw new ApiError(403, 'You are not authorized to view tracking for this ride');
      }
      if (
        booking.bookingStatus !== BookingStatus.CONFIRMED &&
        booking.bookingStatus !== BookingStatus.ONGOING
      ) {
        // The booking has ended: say how, but never show where the driver is (the ride may still be moving).
        return {
          rideId: ride._id.toString(),
          rideStatus: ride.rideStatus,
          bookingStatus: booking.bookingStatus,
          trackingActive: false,
          location: null,
          isStale: true,
          route: {
            source: { address: ride.source.address },
            destination: { address: ride.destination.address },
            departureTime: ride.departureTime,
          },
          driver: driverData && { _id: driverData._id, fullName: driverData.fullName },
          message: ENDED_BOOKING_MESSAGES[booking.bookingStatus] ?? 'Live tracking is inactive.',
        };
      }
      bookingStatus = booking.bookingStatus;
    }

    const routeData = {
      source: ride.source,
      destination: ride.destination,
      departureTime: ride.departureTime,
    };

    // Terminal Ride State Policy: Hide coordinates for privacy
    if (
      ride.rideStatus === RideStatus.COMPLETED ||
      ride.rideStatus === RideStatus.CANCELLED ||
      ride.rideStatus === RideStatus.EXPIRED
    ) {
      return {
        rideId: ride._id.toString(),
        driver: driverData,
        route: routeData,
        rideStatus: ride.rideStatus,
        bookingStatus,
        trackingActive: false,
        location: null,
        isStale: true,
        message: `Ride is ${ride.rideStatus}. Live tracking is inactive.`,
      };
    }

    // Scheduled Ride Timing Check
    if (ride.rideStatus === RideStatus.SCHEDULED || ride.rideStatus === RideStatus.UPCOMING) {
      const now = Date.now();
      const depTime = ride.departureTime.getTime();
      const earlyWindow = depTime - TRACKING_CONFIG.PRE_RIDE_WINDOW_EARLY_MINUTES * 60 * 1000;
      const lateWindow = depTime + TRACKING_CONFIG.PRE_RIDE_WINDOW_LATE_MINUTES * 60 * 1000;

      if (now < earlyWindow || now > lateWindow) {
        return {
          rideId: ride._id.toString(),
          driver: driverData,
          route: routeData,
          rideStatus: ride.rideStatus,
          bookingStatus,
          trackingActive: false,
          location: null,
          isStale: true,
          message: 'Tracking opens 30 minutes before scheduled departure.',
        };
      }
    }

    // Check if location has been published
    if (!ride.currentLocation || !ride.currentLocation.location || !ride.currentLocation.location.coordinates) {
      return {
        rideId: ride._id.toString(),
        driver: driverData,
        route: routeData,
        rideStatus: ride.rideStatus,
        bookingStatus,
        trackingActive: true,
        location: null,
        isStale: true,
        message: 'Waiting for driver to share live location...',
      };
    }

    const elapsedMs = Date.now() - (ride.locationUpdatedAt?.getTime() || 0);
    const isStale = elapsedMs > TRACKING_CONFIG.LIVE_LOCATION_STALE_AFTER_MS;

    // N12: an administrator who is not a Safety Operator or System Admin sees an approximate
    // (~110 m) position and no phone number; ride participants are unaffected.
    if (isAdmin && !isDriver && !hasAdminCapability(effectiveAdminRole(user), ADMIN_CAPABILITIES.ridesExactLocation)) {
      return {
        rideId: ride._id.toString(),
        driver: driverData ? { ...driverData, phone: undefined } : undefined,
        route: routeData,
        rideStatus: ride.rideStatus,
        trackingActive: true,
        location: {
          latitude: coarsenCoordinate(ride.currentLocation.location.coordinates[1]),
          longitude: coarsenCoordinate(ride.currentLocation.location.coordinates[0]),
          precision: 'coarse',
          updatedAt: ride.locationUpdatedAt,
        } as any,
        isStale,
        secondsSinceUpdate: Math.floor(elapsedMs / 1000),
      };
    }

    return {
      rideId: ride._id.toString(),
      driver: driverData,
      route: routeData,
      rideStatus: ride.rideStatus,
      bookingStatus,
      trackingActive: true,
      location: {
        latitude: ride.currentLocation.location.coordinates[1],
        longitude: ride.currentLocation.location.coordinates[0],
        accuracyMeters: ride.currentLocation.accuracyMeters,
        heading: ride.currentLocation.heading,
        speed: ride.currentLocation.speed,
        capturedAt: ride.locationCapturedAt,
        updatedAt: ride.locationUpdatedAt,
      },
      isStale,
      secondsSinceUpdate: Math.floor(elapsedMs / 1000),
    };
  }
}
