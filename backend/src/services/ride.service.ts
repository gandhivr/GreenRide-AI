import mongoose from 'mongoose';
import { Ride, IRide, RideStatus } from '../models/ride.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { CreateRideInput, UpdateRideInput, SearchRideQuery } from '../validations/ride.validation.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { RideCronService } from './rideCron.service.js';

export class RideService {
  /**
   * Create a new Ride Offer
   * Enforces Driver role, DriverProfile existence, and Vehicle ownership.
   */
  static async createRide(driverId: string, data: CreateRideInput): Promise<IRide> {
    // 1. Verify DriverProfile existence for this user
    const driverProfile = await DriverProfile.findOne({ userId: driverId });
    if (!driverProfile) {
      throw new ApiError(400, 'Driver profile not found. Please complete driver onboarding first.');
    }

    // 2. Verify Vehicle existence and ownership
    const vehicle = await Vehicle.findOne({ _id: data.vehicleId, userId: driverId });
    if (!vehicle) {
      throw new ApiError(400, 'Vehicle not found or does not belong to you.');
    }

    // 3. Construct Ride Document
    const rideData = {
      driverId: new mongoose.Types.ObjectId(driverId),
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: data.source,
      destination: data.destination,
      intermediateStops: data.intermediateStops || [],
      departureTime: new Date(data.departureTime),
      arrivalTime: data.arrivalTime ? new Date(data.arrivalTime) : undefined,
      availableSeats: data.availableSeats,
      bookedSeats: 0,
      pricePerSeat: data.pricePerSeat || 0,
      rideVisibility: data.rideVisibility,
      rideType: data.rideType,
      recurringRide: data.recurringRide || false,
      recurringDays: data.recurringDays || [],
      allowWomenOnly: data.allowWomenOnly || false,
      allowLuggage: data.allowLuggage !== undefined ? data.allowLuggage : true,
      helmetAvailable: data.helmetAvailable || false,
      musicPreference: data.musicPreference,
      maxDetourDistance: data.maxDetourDistance || 2000,
      estimatedDistance: data.estimatedDistance || 0,
      estimatedDuration: data.estimatedDuration || 0,
      rideStatus: RideStatus.UPCOMING,
      isDeleted: false,
    };

    const ride = await Ride.create(rideData);

    logger.info(`[Ride Created] ID: ${ride._id} by Driver User ID: ${driverId} (Vehicle: ${vehicle.registrationNumber})`);

    return ride;
  }

  /**
   * Update an existing Ride
   * Enforces ownership of Ride and Vehicle, and checks lifecycle status.
   */
  static async updateRide(rideId: string, driverId: string, data: UpdateRideInput): Promise<IRide> {
    const ride = await Ride.findOne({ _id: rideId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found or has been deleted');
    }

    // Verify Ownership
    if (ride.driverId.toString() !== driverId) {
      throw new ApiError(403, 'Unauthorized. You can only update rides hosted by you.');
    }

    // Check Status (cannot edit active, completed, cancelled, or expired rides)
    if (ride.rideStatus !== RideStatus.UPCOMING && ride.rideStatus !== RideStatus.SCHEDULED) {
      throw new ApiError(400, `Cannot update ride with status '${ride.rideStatus}'. Only upcoming rides can be edited.`);
    }

    // If Vehicle is being updated, verify ownership
    if (data.vehicleId && data.vehicleId !== ride.vehicleId.toString()) {
      const vehicle = await Vehicle.findOne({ _id: data.vehicleId, userId: driverId });
      if (!vehicle) {
        throw new ApiError(400, 'Selected vehicle not found or does not belong to you.');
      }
      ride.vehicleId = vehicle._id;
    }

    // Apply updates
    if (data.source) ride.source = data.source;
    if (data.destination) ride.destination = data.destination;
    if (data.intermediateStops) ride.intermediateStops = data.intermediateStops;
    if (data.departureTime) ride.departureTime = new Date(data.departureTime);
    if (data.arrivalTime) ride.arrivalTime = new Date(data.arrivalTime);
    if (data.availableSeats !== undefined) ride.availableSeats = data.availableSeats;
    if (data.pricePerSeat !== undefined) ride.pricePerSeat = data.pricePerSeat;
    if (data.rideVisibility) ride.rideVisibility = data.rideVisibility;
    if (data.rideType) ride.rideType = data.rideType;
    if (data.recurringRide !== undefined) ride.recurringRide = data.recurringRide;
    if (data.recurringDays) ride.recurringDays = data.recurringDays;
    if (data.allowWomenOnly !== undefined) ride.allowWomenOnly = data.allowWomenOnly;
    if (data.allowLuggage !== undefined) ride.allowLuggage = data.allowLuggage;
    if (data.helmetAvailable !== undefined) ride.helmetAvailable = data.helmetAvailable;
    if (data.musicPreference) ride.musicPreference = data.musicPreference;
    if (data.maxDetourDistance !== undefined) ride.maxDetourDistance = data.maxDetourDistance;

    await ride.save();

    logger.info(`[Ride Updated] ID: ${ride._id} by Driver User ID: ${driverId}`);

    return ride;
  }

  /**
   * Soft Delete a Ride
   */
  static async deleteRide(rideId: string, driverId: string): Promise<{ id: string; isDeleted: boolean }> {
    const ride = await Ride.findOne({ _id: rideId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found or already deleted');
    }

    // Verify Ownership
    if (ride.driverId.toString() !== driverId) {
      throw new ApiError(403, 'Unauthorized. You can only delete rides hosted by you.');
    }

    ride.isDeleted = true;
    ride.deletedAt = new Date();
    ride.rideStatus = RideStatus.CANCELLED;

    await ride.save();

    logger.info(`[Ride Deleted] (Soft Delete) ID: ${ride._id} by Driver User ID: ${driverId}`);

    return { id: ride._id.toString(), isDeleted: true };
  }

  /**
   * Start a Ride (upcoming -> active)
   */
  static async startRide(rideId: string, driverId: string): Promise<IRide> {
    const ride = await Ride.findOne({ _id: rideId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    if (ride.driverId.toString() !== driverId) {
      throw new ApiError(403, 'Unauthorized. You can only start rides hosted by you.');
    }

    if (ride.rideStatus !== RideStatus.UPCOMING && ride.rideStatus !== RideStatus.SCHEDULED) {
      throw new ApiError(400, `Cannot start ride with status '${ride.rideStatus}'`);
    }

    ride.rideStatus = RideStatus.ACTIVE;
    await ride.save();

    logger.info(`[Ride Started] ID: ${ride._id} by Driver User ID: ${driverId}`);

    return ride;
  }

  /**
   * Complete a Ride (active -> completed)
   */
  static async completeRide(rideId: string, driverId: string): Promise<IRide> {
    const ride = await Ride.findOne({ _id: rideId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    if (ride.driverId.toString() !== driverId) {
      throw new ApiError(403, 'Unauthorized. You can only complete rides hosted by you.');
    }

    if (ride.rideStatus !== RideStatus.ACTIVE && ride.rideStatus !== RideStatus.ONGOING) {
      throw new ApiError(400, `Cannot complete ride with status '${ride.rideStatus}'. Ride must be active.`);
    }

    ride.rideStatus = RideStatus.COMPLETED;
    ride.arrivalTime = new Date();
    await ride.save();

    logger.info(`[Ride Completed] ID: ${ride._id} by Driver User ID: ${driverId}`);

    return ride;
  }

  /**
   * Get Single Ride Details by ID
   */
  static async getRideById(rideId: string): Promise<IRide> {
    const ride = await Ride.findOne({ _id: rideId, isDeleted: false })
      .populate('driverId', 'fullName email phone profilePicture')
      .populate('driverProfileId')
      .populate('vehicleId');

    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    return ride;
  }

  /**
   * Search & Filter Available Rides
   * Case-insensitive partial matching, auto-expire job trigger, and dynamic sorting.
   */
  static async searchRides(query: SearchRideQuery): Promise<{ rides: IRide[]; total: number; page: number; pages: number }> {
    // Run background auto-expire trigger
    await RideCronService.autoExpireOutdatedRides();

    const {
      source,
      destination,
      departureDate,
      availableSeats,
      rideVisibility,
      rideType,
      vehicleType,
      driverRating,
      allowWomenOnly,
      sortBy = 'departureTime',
      sortOrder = 'asc',
      page = '1',
      limit = '10',
    } = query;

    const filter: any = {
      isDeleted: false,
      rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
    };

    // Case-insensitive partial regex for source & destination
    if (source) {
      filter['source.address'] = { $regex: source, $options: 'i' };
    }

    if (destination) {
      filter['destination.address'] = { $regex: destination, $options: 'i' };
    }

    // Departure date range filter
    if (departureDate) {
      const date = new Date(departureDate);
      if (!isNaN(date.getTime())) {
        const startOfDay = new Date(date.setHours(0, 0, 0, 0));
        const endOfDay = new Date(date.setHours(23, 59, 59, 999));
        filter.departureTime = { $gte: startOfDay, $lte: endOfDay };
      }
    } else {
      // Exclude past rides
      filter.departureTime = { $gte: new Date() };
    }

    if (availableSeats) {
      filter.availableSeats = { $gte: parseInt(availableSeats, 10) };
    }

    if (rideVisibility) {
      filter.rideVisibility = rideVisibility;
    }

    if (rideType) {
      filter.rideType = rideType;
    }

    if (allowWomenOnly !== undefined) {
      filter.allowWomenOnly = allowWomenOnly === 'true';
    }

    // Filter by vehicleType if specified
    if (vehicleType) {
      const matchingVehicles = await Vehicle.find({ vehicleType }).select('_id');
      const vehicleIds = matchingVehicles.map((v) => v._id);
      filter.vehicleId = { $in: vehicleIds };
    }

    // Filter by driverRating if specified
    if (driverRating) {
      const minRating = parseFloat(driverRating);
      if (!isNaN(minRating)) {
        const matchingDrivers = await DriverProfile.find({ averageRating: { $gte: minRating } }).select('userId');
        const driverUserIds = matchingDrivers.map((d) => d.userId);
        filter.driverId = { $in: driverUserIds };
      }
    }

    // Pagination
    const p = Math.max(1, parseInt(page, 10));
    const l = Math.max(1, parseInt(limit, 10));

    // Dynamic Sorting
    const sort: any = {};
    const order = sortOrder === 'desc' ? -1 : 1;

    if (sortBy === 'departureTime') sort.departureTime = order;
    else if (sortBy === 'createdAt') sort.createdAt = order;
    else if (sortBy === 'availableSeats') sort.availableSeats = order;
    else sort.departureTime = order;

    const rides = await Ride.find(filter)
      .populate('driverId', 'fullName email phone profilePicture')
      .populate('vehicleId')
      .sort(sort)
      .skip((p - 1) * l)
      .limit(l);

    const total = await Ride.countDocuments(filter);

    return {
      rides,
      total,
      page: p,
      pages: Math.ceil(total / l),
    };
  }

  /**
   * Get My Hosted Rides (for Driver)
   */
  static async getMyRides(driverId: string, status?: string): Promise<IRide[]> {
    const filter: any = {
      driverId: new mongoose.Types.ObjectId(driverId),
      isDeleted: false,
    };

    if (status) {
      filter.rideStatus = status;
    }

    const rides = await Ride.find(filter)
      .populate('vehicleId')
      .sort({ departureTime: -1 });

    return rides;
  }

  /**
   * Architecture Stub Helper: Find Nearby Rides using GeoJSON $near
   * Prepared for future spherical location search without route changes.
   */
  static async findNearbyRides(longitude: number, latitude: number, maxDistanceMeters: number = 5000): Promise<IRide[]> {
    return Ride.find({
      isDeleted: false,
      rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
      'source.location': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [longitude, latitude],
          },
          $maxDistance: maxDistanceMeters,
        },
      },
    }).populate('driverId vehicleId');
  }
}
