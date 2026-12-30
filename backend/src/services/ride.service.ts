import { MATCHING, distanceExpression } from './rideMatching.js';
import mongoose from 'mongoose';
import { Ride, IRide, RideStatus } from '../models/ride.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { RatingReview } from '../models/ratingReview.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { CreateRideInput, UpdateRideInput, SearchRideQuery } from '../validations/ride.validation.js';
import { ApiError } from '../utils/ApiError.util.js';
import { radarDisplayName, coarsenCoordinate } from '../utils/privacy.util.js';
import { logger } from '../config/logger.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { canOfferRides } from './accessPolicy.service.js';
import { createRideSchema, updateRideSchema, searchRideSchema } from '../validations/ride.validation.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { AffiliationService, checkGates } from './affiliation.service.js';
import { RideAlertService } from './rideAlert.service.js';
import { closeWaitingRequests } from './rideExecution.service.js';
import { getCampusConfig, type EndpointClass } from '../config/campus.js';
const vehicleFields = 'company model color vehicleType fuelType seatCapacity vehiclePhoto';
const publicFields = 'source destination intermediateStops departureTime arrivalTime availableSeats bookedSeats pricePerSeat rideStatus rideType rideVisibility allowWomenOnly allowLuggage helmetAvailable musicPreference driverId vehicleId';
/**
 * M5 (N19): named places come from config/campus.ts - the same gates and meeting points the web app
 * shows - instead of a private copy here (several of which were up to 0.9 km off).
 */
function namedPlaces(): Array<{ name: string; lng: number; lat: number; gateId?: string; campusId?: string }> {
  const cfg = getCampusConfig();
  return [
    ...cfg.campuses.flatMap((c) => c.gates.map((g) => ({ name: g.name, lng: g.lng, lat: g.lat, gateId: g.id, campusId: c.id }))),
    ...cfg.meetingPoints.map((p) => ({ name: p.name, lng: p.lng, lat: p.lat })),
  ];
}

/** A campus endpoint is stored with the gate's own coordinates and id (never the client's copy). */
function canonicalGate<T extends { address: string; location: { type: 'Point'; coordinates: [number, number] }; gateId?: string }>(loc: T, cls: EndpointClass | undefined): T {
  if (!cls || cls.kind !== 'gate') {
    const { gateId: _ignored, ...rest } = loc as any;
    return rest as T;
  }
  return { ...loc, location: { type: 'Point', coordinates: [cls.gate.lng, cls.gate.lat] }, gateId: cls.gate.id };
}

function resolveAddressName(addr: string, coords?: [number, number]): string {
  const clean = (addr || '').trim();
  const isGeneric = !clean || /current\s*gps|my\s*location|gps\s*location/i.test(clean);
  if (!isGeneric && clean) return clean;

  const presets = namedPlaces();

  if (coords && coords.length === 2 && !isNaN(coords[0]) && !isNaN(coords[1])) {
    let min = Infinity, best = "";
    for (const p of presets) {
      const d = Math.hypot(p.lng - coords[0], p.lat - coords[1]);
      if (d < min) { min = d; best = p.name; }
    }
    return min <= 0.003 ? best : `Location (${coords[1].toFixed(5)}, ${coords[0].toFixed(5)})`;
  }
  return "Location not specified";
}

export class RideService {
  private static async requireDriver(driverId: string) {
    const user = await User.findById(driverId);
    const profile = await DriverProfile.findOne({ userId: driverId });
    if (!user || user.role !== UserRole.DRIVER || !profile || !canOfferRides(user, profile.verificationStatus)) {
      throw new ApiError(403, 'Verified driver status is required to offer or manage rides');
    }
    return profile;
  }
  private static async ownedRide(rideId: string, driverId: string) {
    await this.requireDriver(driverId);
    if (!mongoose.isValidObjectId(rideId)) throw new ApiError(400, 'Invalid ride ID');
    const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false });
    if (!ride) throw new ApiError(404, 'Ride not found');
    // Also detect cron/query updates that do not increment Mongoose's version key.
    ride.$where = { isDeleted: false, rideStatus: ride.rideStatus, updatedAt: ride.updatedAt, bookedSeats: ride.bookedSeats };
    return ride;
  }
  private static async validateDetails(driverId: string, profileId: unknown, input: unknown) {
    const parsed = createRideSchema.safeParse({ body: input });
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
    const data = parsed.data.body;
    const a = data.source.location.coordinates, b = data.destination.location.coordinates;
    if (a[0] === b[0] && a[1] === b[1]) throw new ApiError(400, 'Pickup and destination must be different');
    const vehicle = await Vehicle.findOne({ _id: data.vehicleId, userId: driverId,
      driverProfileId: profileId, verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED });
    if (!vehicle) throw new ApiError(400, 'This vehicle is not available for your driver account');
    if (data.availableSeats > vehicle.seatCapacity) throw new ApiError(400, 'Seats exceed vehicle capacity');
    return { data, vehicle };
  }
  static async getEligibleVehicles(driverId: string) {
    const profile = await this.requireDriver(driverId);
    // N62: the plate is included for the driver's OWN vehicle list only. It is deliberately NOT in the
    // shared `vehicleFields`, so public ride search/details never expose a driver's number plate.
    return Vehicle.find({ userId: driverId, driverProfileId: profile._id,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED }).select(`${vehicleFields} registrationNumber`);
  }
  static async getMyRide(rideId: string, driverId: string) {
    return (await this.ownedRide(rideId, driverId)).populate('vehicleId', vehicleFields);
  }
  private static eligiblePairsCache: {
    pairs: Array<{ vehicleId: any; driverId: any; driverProfileId: any }>;
    expiresAt: number;
  } | null = null;
  private static readonly ELIGIBLE_PAIRS_TTL_MS = 30_000;

  private static async publicFilter(): Promise<Record<string, any>> {
    const nowMs = Date.now();
    let pairFilters: Array<{ vehicleId: any; driverId: any; driverProfileId: any }>;
    if (this.eligiblePairsCache && this.eligiblePairsCache.expiresAt > nowMs) {
      pairFilters = this.eligiblePairsCache.pairs;
    } else {
      const users = await User.find({ isVerified: true, accountStatus: AccountStatus.ACTIVE, role: UserRole.DRIVER }).distinct('_id');
      const profiles = await DriverProfile.find({ userId: { $in: users }, verificationStatus: VerificationLifecycleStatus.VERIFIED })
        .select('_id userId')
        .lean();
      const profileOwnerById = new Map(profiles.map((p) => [p._id.toString(), p.userId.toString()]));
      const vehicles = await Vehicle.find({
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
        driverProfileId: { $in: profiles.map((p) => p._id) },
      })
        .select('_id userId driverProfileId')
        .lean();
      pairFilters = vehicles
        .filter((v) => profileOwnerById.get(v.driverProfileId.toString()) === v.userId.toString())
        .map((v) => ({ vehicleId: v._id, driverId: v.userId, driverProfileId: v.driverProfileId }));
      this.eligiblePairsCache = { pairs: pairFilters, expiresAt: nowMs + this.ELIGIBLE_PAIRS_TTL_MS };
    }
    return { isDeleted: false, rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
      departureTime: { $gt: new Date() }, rideVisibility: 'public', allowWomenOnly: { $ne: true },
      $expr: { $gt: [{ $subtract: ['$availableSeats', '$bookedSeats'] }, 0] },
      $and: [
        pairFilters.length ? { $or: pairFilters } : { _id: new mongoose.Types.ObjectId() }
      ] };
  }

  /**
   * Create a new Ride Offer
   * Enforces Driver role, DriverProfile existence, and Vehicle ownership.
   */
  static async createRide(driverId: string, data: CreateRideInput): Promise<IRide> {
    const driverProfile = await this.requireDriver(driverId);
    const validated = await this.validateDetails(driverId, driverProfile._id, data);
    data = validated.data;
    const vehicle = validated.vehicle;

    // M5: a campus endpoint (or explicit stop) must be a gate of a campus this driver is confirmed for.
    const classes = await AffiliationService.assertEndpointsPermitted({
      userId: driverId,
      endpoints: [
        { coordinates: data.source.location.coordinates, gateId: data.source.gateId },
        { coordinates: data.destination.location.coordinates, gateId: data.destination.gateId },
        ...(data.intermediateStops || []).map((st) => ({ coordinates: st.location.coordinates })),
      ],
      via: 'ride',
    });
    data.source = canonicalGate(data.source, classes[0]);
    data.destination = canonicalGate(data.destination, classes[1]);
    const owner = await User.findById(driverId).select('affiliation').lean();

    // Auto-resolve generic GPS location names
    data.source.address = resolveAddressName(data.source.address, data.source.location.coordinates);
    data.destination.address = resolveAddressName(data.destination.address, data.destination.location.coordinates);

    // Auto-infer intermediate stops along route if none specified
    let stops = data.intermediateStops || [];
    if (data.intermediateStops === undefined) {
      const sLng = data.source.location.coordinates[0], sLat = data.source.location.coordinates[1];
      const dLng = data.destination.location.coordinates[0], dLat = data.destination.location.coordinates[1];
      const dx = dLng - sLng, dy = dLat - sLat;
      const lenSq = dx * dx + dy * dy;
      if (lenSq > 0) {
        // Gates of a campus this driver is not confirmed for are never inferred as stops (M5).
        const presets = namedPlaces().filter((p) => {
          if (!p.campusId) return true;
          const campus = getCampusConfig().campuses.find((c) => c.id === p.campusId)!;
          const gate = campus.gates.find((g) => g.id === p.gateId)!;
          return checkGates(owner?.affiliation, [{ campus, gate }]).ok;
        });
        let order = 1;
        const projection = (p: {lng:number;lat:number}) => ((p.lng-sLng)*dx+(p.lat-sLat)*dy)/lenSq;
        for (const p of presets.sort((a,b) => projection(a)-projection(b))) {
          const px = p.lng - sLng, py = p.lat - sLat;
          const t = (px * dx + py * dy) / lenSq;
          if (t > 0.05 && t < 0.95) {
            const projX = sLng + t * dx, projY = sLat + t * dy;
            const distMeters = Math.hypot(p.lng - projX, p.lat - projY) * 111000;
            if (distMeters <= 2500) {
              stops.push({
                name: p.name,
                location: { type: 'Point', coordinates: [p.lng, p.lat] },
                stopOrder: order++,
              });
            }
          }
        }
      }
    }

    if (data.pricePerSeat && data.pricePerSeat > 0) {
      throw new ApiError(400, 'GreenRide is a free-only carpool platform. Positive fares are strictly prohibited.');
    }

    // 3. Construct Ride Document
    const rideData = {
      driverId: new mongoose.Types.ObjectId(driverId),
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: data.source,
      destination: data.destination,
      intermediateStops: stops,
      departureTime: new Date(data.departureTime),
      arrivalTime: data.arrivalTime ? new Date(data.arrivalTime) : undefined,
      availableSeats: data.availableSeats,
      bookedSeats: 0,
      pricePerSeat: 0, // Strict zero-cost university carpooling mandate
      rideVisibility: data.rideVisibility,
      rideType: data.rideType,
      recurringRide: data.recurringRide || false,
      recurringDays: data.recurringDays || [],
      allowWomenOnly: data.allowWomenOnly || false,
      allowLuggage: data.allowLuggage !== undefined ? data.allowLuggage : true,
      helmetAvailable: data.helmetAvailable || false,
      musicPreference: data.musicPreference,
      maxDetourDistance: data.maxDetourDistance ?? 2000,
      estimatedDistance: data.estimatedDistance || 0,
      estimatedDuration: data.estimatedDuration || 0,
      rideStatus: RideStatus.UPCOMING,
      isDeleted: false,
    };

    const ride = await Ride.create(rideData);

    logger.info(`[Ride Created] ID: ${ride._id} by Driver User ID: ${driverId} (Vehicle: ${vehicle.registrationNumber})`);

    // F7: saved-ride alerts fire for manually published rides too, not only generated ones.
    RideAlertService.matchAndNotifyAlerts(ride).catch((err) => {
      logger.warn(`[Ride Created] Error dispatching ride alerts for ride ${ride._id}: ${err.message}`);
    });

    return ride;
  }

  /**
   * Update an existing Ride
   * Enforces ownership of Ride and Vehicle, and checks lifecycle status.
   */
  static async updateRide(rideId: string, driverId: string, data: UpdateRideInput): Promise<IRide> {
    const ride = await this.ownedRide(rideId, driverId);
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

    const parsed = updateRideSchema.safeParse({ body: data });
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
    data = parsed.data.body;
    if (!Object.keys(data).length) throw new ApiError(400, 'No editable ride fields supplied');
    if (ride.bookedSeats > 0 || await Booking.exists({ rideId, bookingStatus: { $ne: BookingStatus.CANCELLED } })) {
      throw new ApiError(409, 'Rides with bookings cannot be edited');
    }
    if (await RideRequest.exists({ rideId, requestStatus: RequestStatus.PENDING })) {
      throw new ApiError(409, 'Resolve pending requests before editing ride details');
    }
    await this.validateDetails(driverId, ride.driverProfileId, { ...ride.toObject(), ...data,
      vehicleId: data.vehicleId || ride.vehicleId.toString(),
      departureTime: data.departureTime || ride.departureTime.toISOString(),
      arrivalTime: data.arrivalTime || ride.arrivalTime?.toISOString() });
    if (data.source || data.destination || data.intermediateStops) {
      // M5: an edit may not move a ride onto a gate the driver is not confirmed for.
      const source = data.source ?? ride.source;
      const destination = data.destination ?? ride.destination;
      const stops = data.intermediateStops ?? ride.intermediateStops ?? [];
      const classes = await AffiliationService.assertEndpointsPermitted({
        userId: driverId,
        endpoints: [
          { coordinates: source.location.coordinates, gateId: source.gateId },
          { coordinates: destination.location.coordinates, gateId: destination.gateId },
          ...stops.map((st: any) => ({ coordinates: st.location.coordinates })),
        ],
        via: 'ride',
      });
      if (data.source) data.source = canonicalGate(data.source, classes[0]);
      if (data.destination) data.destination = canonicalGate(data.destination, classes[1]);
    }
    if (data.vehicleId) ride.vehicleId = new mongoose.Types.ObjectId(data.vehicleId);

    // Apply updates
    if (data.source) ride.source = data.source;
    if (data.destination) ride.destination = data.destination;
    if (data.intermediateStops) ride.intermediateStops = data.intermediateStops;
    if (data.departureTime) ride.departureTime = new Date(data.departureTime);
    if (data.arrivalTime) ride.arrivalTime = new Date(data.arrivalTime);
    if (data.availableSeats !== undefined) ride.availableSeats = data.availableSeats;
    if (data.pricePerSeat !== undefined) {
      if (data.pricePerSeat > 0) {
        throw new ApiError(400, 'GreenRide is a free-only carpool platform. Positive fares are strictly prohibited.');
      }
      ride.pricePerSeat = 0;
    }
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
   * Cancel a ride while retaining history. Kept as the legacy DELETE API alias.
   */
  static async deleteRide(rideId: string, driverId: string): Promise<{ id: string; isDeleted: boolean }> {
    const ride = await this.ownedRide(rideId, driverId);
    if (!ride) {
      throw new ApiError(404, 'Ride not found or already deleted');
    }

    // Verify Ownership
    if (ride.driverId.toString() !== driverId) {
      throw new ApiError(403, 'Unauthorized. You can only delete rides hosted by you.');
    }

    if (![RideStatus.UPCOMING, RideStatus.SCHEDULED].includes(ride.rideStatus)) {
      throw new ApiError(400, 'Only upcoming rides can be cancelled');
    }
    if (ride.bookedSeats > 0 || await Booking.exists({ rideId, bookingStatus: { $ne: BookingStatus.CANCELLED } })) {
      throw new ApiError(409, 'Rides with confirmed bookings cannot be cancelled yet');
    }
    ride.rideStatus = RideStatus.CANCELLED;

    await ride.save();
    await closeWaitingRequests(ride);

    logger.info(`[Ride Cancelled] ID: ${ride._id} by Driver User ID: ${driverId}`);

    return { id: ride._id.toString(), isDeleted: false };
  }

  /**
   * Start a Ride (upcoming -> active)
   */
  static async startRide(rideId: string, driverId: string): Promise<IRide> {
    const ride = await this.ownedRide(rideId, driverId);
    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    if (ride.driverId.toString() !== driverId) {
      throw new ApiError(403, 'Unauthorized. You can only start rides hosted by you.');
    }

    if (ride.rideStatus !== RideStatus.UPCOMING && ride.rideStatus !== RideStatus.SCHEDULED) {
      throw new ApiError(400, `Cannot start ride with status '${ride.rideStatus}'`);
    }

    const vehicles = await this.getEligibleVehicles(driverId);
    if (!vehicles.some(v => v._id.equals(ride.vehicleId))) throw new ApiError(400, 'This vehicle is not available for your driver account');
    ride.rideStatus = RideStatus.ACTIVE;
    await ride.save();

    logger.info(`[Ride Started] ID: ${ride._id} by Driver User ID: ${driverId}`);

    return ride;
  }

  /**
   * Complete a Ride (active -> completed)
   */
  static async completeRide(rideId: string, driverId: string): Promise<IRide> {
    const ride = await this.ownedRide(rideId, driverId);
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
    if (!mongoose.isValidObjectId(rideId)) throw new ApiError(400, 'Invalid ride ID');
    const ride = await Ride.findOne({ ...await this.publicFilter(), _id: rideId })
      .select(publicFields).populate('driverId', 'fullName profileImage').populate('vehicleId', vehicleFields);

    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    return ride;
  }

  /**
   * Search & Filter Available Rides
   * Case-insensitive partial matching, auto-expire job trigger, and dynamic sorting.
   */
  static async searchRides(query: SearchRideQuery): Promise<{ rides: IRide[]; total: number; page: number; pages: number; suggestions?: any[] }> {
    const parsed = searchRideSchema.safeParse({ query });
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
    query = parsed.data.query;
    const coords = [query.sourceLng, query.sourceLat, query.destinationLng, query.destinationLat];
    if (coords.some(v => v !== undefined)) {
      if (!coords.every(v => v !== undefined) || !query.departureDate) throw new ApiError(400, 'Provide pickup and destination coordinates and a date');
      return this.matchRides(query);
    }
    if (query.preferredTime || query.pickupRadius || query.destinationRadius || query.timeTolerance) throw new ApiError(400, 'Coordinates and a date are required for proximity and time matching');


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

    const filter: any = await this.publicFilter();

    // Case-insensitive partial regex for source & destination across endpoints and intermediateStops
    const conditions: any[] = [];
    if (source) {
      const sourceRegex = { $regex: source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      conditions.push({ $or: [{ 'source.address': sourceRegex }, { 'intermediateStops.name': sourceRegex }] });
    }
    if (destination) {
      const destRegex = { $regex: destination.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      conditions.push({ $or: [{ 'destination.address': destRegex }, { 'intermediateStops.name': destRegex }] });
    }
    if (conditions.length > 0) {
      filter.$and = filter.$and ? [...filter.$and, ...conditions] : conditions;
    }

    // Departure date range filter
    if (departureDate) {
      const date = new Date(departureDate + 'T00:00:00+05:30');
      if (!isNaN(date.getTime())) {
        const startOfDay = date;
        const endOfDay = new Date(date.getTime() + 86400000 - 1);
        filter.departureTime = { $gt: new Date(Math.max(startOfDay.getTime(), Date.now())), $lte: endOfDay };
      }
    } else {
      // Exclude past rides
      filter.departureTime = { $gte: new Date() };
    }

    if (availableSeats) {
      filter.$expr = { $gte: [{ $subtract: ['$availableSeats', '$bookedSeats'] }, Math.max(1, parseInt(availableSeats, 10))] };
    }

    if (rideVisibility) {
      if (rideVisibility !== 'public') return { rides: [], total: 0, page: 1, pages: 0 };
    }

    if (rideType) {
      filter.rideType = rideType;
    }

    if (allowWomenOnly === 'true') return { rides: [], total: 0, page: Number(page), pages: 0 };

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

    // Apply ordered waypoint eligibility before pagination so counts and pages stay accurate.
    if (source && destination) {
      const escape = (value:string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchFlags = (text:string) => ({$map:{input:'$$waypoints',as:'point',in:{$regexMatch:{input:'$$point',regex:escape(text),options:'i'}}}});
      const direction = {$let:{vars:{waypoints:{$concatArrays:[['$source.address'],{$map:{input:{$ifNull:['$intermediateStops',[]]},as:'stop',in:'$$stop.name'}},['$destination.address']]}},in:{$lt:[{$indexOfArray:[matchFlags(source),true]},{$subtract:[{$subtract:[{$size:'$$waypoints'},1]},{$indexOfArray:[{$reverseArray:matchFlags(destination)},true]}]}]}}};
      filter.$and = [...(filter.$and || []), {$expr:direction}];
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
      .select(publicFields).populate('driverId', 'fullName profileImage')
      .populate('vehicleId', vehicleFields)
      .sort(sort)
      .skip((p - 1) * l)
      .limit(l);



    // Enforce route waypoint direction safety (pickup waypoint must precede destination waypoint in route order)
    const validRides = rides.filter(ride => {
      if (!source && !destination) return true;
      const waypoints = [ride.source.address, ...(ride.intermediateStops || []).map((s: any) => s.name), ride.destination.address];
      let srcIndex = -1, dstIndex = -1;
      if (source) {
        const srcRegex = new RegExp(source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        srcIndex = waypoints.findIndex(w => srcRegex.test(w));
        if (srcIndex === -1) return false;
      }
      if (destination) {
        const dstRegex = new RegExp(destination.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        // Find last matching waypoint index for destination to maximize range
        for (let i = waypoints.length - 1; i >= 0; i--) {
          if (dstRegex.test(waypoints[i])) { dstIndex = i; break; }
        }
        if (dstIndex === -1) return false;
      }
      if (source && destination) {
        return srcIndex < dstIndex;
      }
      return true;
    });

    const total = await Ride.countDocuments(filter);
    const suggestions: any[] = [];
    if (validRides.length === 0) {
      if (availableSeats && Number(availableSeats) > 1) {
        suggestions.push({
          type: 'FEWER_SEATS',
          title: 'Search for fewer seats',
          description: 'Try searching for 1 seat to find single remaining spots',
          criteriaOverride: { availableSeats: '1' },
        });
      }
      if (departureDate) {
        suggestions.push({
          type: 'WIDER_TIME_WINDOW',
          title: 'Search all future dates',
          description: 'Explore upcoming rides across the rest of the week',
          criteriaOverride: { departureDate: undefined },
        });
      }
    }

    return {
      rides: validRides,
      total,
      page: p,
      pages: Math.ceil(total / l),
      suggestions,
    };
  }

  /** Indexed endpoint matching; eligibility precedes scoring and pagination. */
  private static async matchRides(query: SearchRideQuery) {
    const lng = Number(query.sourceLng), lat = Number(query.sourceLat);
    const destLng = Number(query.destinationLng), destLat = Number(query.destinationLat);
    if (lng === destLng && lat === destLat) throw new ApiError(400, 'Pickup and destination must be different');
    const radius = Number(query.pickupRadius || MATCHING.defaultRadiusMeters);
    const destRadius = Number(query.destinationRadius || MATCHING.defaultRadiusMeters);
    const tolerance = Number(query.timeTolerance || MATCHING.timeToleranceMinutes);
    // Campus calendar is Asia/Kolkata, independent of server/browser timezone.
    const dayStart = new Date(query.departureDate + 'T00:00:00+05:30');
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    const preferred = query.preferredTime ? new Date(query.preferredTime) : undefined;
    if (preferred && (preferred < dayStart || preferred >= dayEnd)) throw new ApiError(400, 'Preferred time must fall on the selected campus date');
    const now = Date.now();
    const lower = new Date(Math.max(now, dayStart.getTime(), preferred ? preferred.getTime() - tolerance * 60000 : 0));
    // N47: searching TODAY with no preferred time also covers the next 3 hours, even past midnight, so
    // a ride published at 23:50 for 00:20 is not invisible. Other dates keep their own calendar day.
    const searchingToday = dayStart.getTime() <= now && now < dayEnd.getTime();
    const dayLimit = !preferred && searchingToday ? Math.max(dayEnd.getTime(), now + MATCHING.lateNightLookaheadMs) : dayEnd.getTime();
    const upper = new Date(Math.min(dayLimit, preferred ? preferred.getTime() + tolerance * 60000 : Infinity));
    const filter = await this.publicFilter();
    filter.departureTime = { $gt: lower, $lt: upper };
    filter.$expr = { $gte: [{ $subtract: ['$availableSeats', '$bookedSeats'] }, Number(query.availableSeats || 1)] };
    filter.$and.push({ $or: [
      { 'source.location': { $geoWithin: { $centerSphere: [[lng, lat], radius / MATCHING.earthRadiusMeters] } } },
      { 'intermediateStops.location': { $geoWithin: { $centerSphere: [[lng, lat], radius / MATCHING.earthRadiusMeters] } } },
    ] });
    filter.$and.push({
      $or: [
        { 'destination.location': { $geoWithin: { $centerSphere: [[destLng, destLat], destRadius / MATCHING.earthRadiusMeters] } } },
        { 'intermediateStops.location': { $geoWithin: { $centerSphere: [[destLng, destLat], destRadius / MATCHING.earthRadiusMeters] } } },
      ]
    });
    if (query.rideVisibility && query.rideVisibility !== 'public' || query.allowWomenOnly === 'true') return { rides: [], total: 0, page: Number(query.page || 1), pages: 0 };
    if (query.rideType) filter.rideType = query.rideType;
    if (query.vehicleType) filter.vehicleId = { $in: await Vehicle.find({ vehicleType: query.vehicleType }).distinct('_id') };
    if (query.driverRating) filter.driverId = { $in: await DriverProfile.find({ averageRating: { $gte: Number(query.driverRating) } }).distinct('userId') };
    const quality = (distance: string, max: number) => ({ $max: [0, { $subtract: [1, { $divide: [distance, max] }] }] });
    const cosineLat = Math.cos(lat * Math.PI / 180);
    const dx = (destLng - lng) * cosineLat, dy = destLat - lat;
    const rx = { $multiply: [{ $subtract: [{ $arrayElemAt: ['$matchedDrop', 0] }, { $arrayElemAt: ['$matchedPickup', 0] }] }, cosineLat] };
    const ry = { $subtract: [{ $arrayElemAt: ['$matchedDrop', 1] }, { $arrayElemAt: ['$matchedPickup', 1] }] };
    const dot = { $add: [{ $multiply: [dx, rx] }, { $multiply: [dy, ry] }] };
    const norm = { $multiply: [Math.hypot(dx,dy), { $sqrt: { $add: [{ $pow: [rx,2] }, { $pow: [ry,2] }] } }] };
    const prefs = Object.entries({ allowLuggage: query.allowLuggage, helmetAvailable: query.helmetAvailable }).filter(([,v]) => v !== undefined);
    const preferenceScore = prefs.length ? { $divide: [{ $add: prefs.map(([key,value]) => ({ $cond: [{ $eq: ['$' + key, value === 'true'] }, 1, 0] })) }, prefs.length] } : 1;
    const weights = MATCHING.weights;
    const page = Number(query.page || 1), limit = Number(query.limit || 10);
    const pipeline: mongoose.PipelineStage[] = [
      { $match: filter },
      { $set: { waypoints: { $concatArrays: [
        ['$source.location.coordinates'],
        { $map: { input: { $ifNull: ['$intermediateStops', []] }, as: 'stop', in: '$$stop.location.coordinates' } },
        ['$destination.location.coordinates'],
      ] } } },
      { $set: {
        pickupCandidates: { $map: { input: { $range: [0, { $size: '$waypoints' }] }, as: 'index', in: {
          index: '$$index', coordinates: { $arrayElemAt: ['$waypoints', '$$index'] },
          distance: distanceExpression({ $arrayElemAt: ['$waypoints', '$$index'] }, lng, lat),
        } } },
        dropCandidates: { $map: { input: { $range: [0, { $size: '$waypoints' }] }, as: 'index', in: {
          index: '$$index', coordinates: { $arrayElemAt: ['$waypoints', '$$index'] },
          distance: distanceExpression({ $arrayElemAt: ['$waypoints', '$$index'] }, destLng, destLat),
        } } },
      } },
      { $unwind: '$pickupCandidates' },
      { $unwind: '$dropCandidates' },
      { $match: { $expr: { $and: [
        { $lt: ['$pickupCandidates.index', '$dropCandidates.index'] },
        { $lte: ['$pickupCandidates.distance', radius] },
        { $lte: ['$dropCandidates.distance', destRadius] },
      ] } } },
      { $set: { pickupDistance: '$pickupCandidates.distance', destinationDistance: '$dropCandidates.distance',
        matchedPickup: '$pickupCandidates.coordinates', matchedDrop: '$dropCandidates.coordinates',
        pairDistance: { $add: ['$pickupCandidates.distance', '$dropCandidates.distance'] } } },
      { $sort: { pairDistance: 1, 'pickupCandidates.index': 1, 'dropCandidates.index': 1 } },
      { $group: { _id: '$_id', ride: { $first: '$$ROOT' } } },
      { $replaceRoot: { newRoot: '$ride' } },
      { $set: { timeDifferenceMinutes: preferred ? { $divide: [{ $abs: { $subtract: ['$departureTime', preferred] } }, 60000] } : 0,
        routeAlignment: { $cond: [{ $gt: [norm,0] }, { $min: [1, { $divide: [dot,norm] }] }, 0] } } },
      { $match: { routeAlignment: { $gt: 0 } } },
      { $set: { matchScore: { $round: [{ $add: [
        { $multiply: [weights.route, '$routeAlignment'] },
        { $multiply: [weights.pickup, quality('$pickupDistance',radius)] },
        { $multiply: [weights.time, quality('$timeDifferenceMinutes',tolerance)] },
        { $multiply: [weights.destination, quality('$destinationDistance',destRadius)] },
        { $multiply: [weights.preferences, preferenceScore] },
      ] },0] }, remainingSeats: { $subtract: ['$availableSeats','$bookedSeats'] } } },
      { $match: { matchScore: { $gte: MATCHING.minimumScore } } },
      { $sort: { matchScore: -1, timeDifferenceMinutes: 1, pickupDistance: 1, departureTime: 1, _id: 1 } },
      { $facet: { metadata: [{ $count: 'total' }], rides: [{ $skip: (page-1)*limit }, { $limit: limit },
        { $project: Object.fromEntries((publicFields + ' remainingSeats matchScore pickupDistance destinationDistance timeDifferenceMinutes').split(' ').map(key => [key,1])) } ] } },
    ];
    const [result] = await Ride.aggregate(pipeline).option({ maxTimeMS: 10000 });
    await Ride.populate(result.rides, [{ path: 'driverId', select: 'fullName profileImage' }, { path: 'vehicleId', select: vehicleFields }]);
    for (const ride of result.rides) {
      ride.matchLabel = ride.matchScore >= 90 ? 'Excellent Match' : ride.matchScore >= 75 ? 'Very Good Match' : ride.matchScore >= 60 ? 'Good Match' : 'Fair Match';
      ride.pickupDistance = Math.round(ride.pickupDistance);
      ride.destinationDistance = Math.round(ride.destinationDistance);
      ride.matchReasons = ['Pickup is ' + ride.pickupDistance + 'm away', 'Destination is ' + ride.destinationDistance + 'm from your destination',
        preferred ? 'Departure within ' + Math.ceil(ride.timeDifferenceMinutes) + ' minutes of your preferred time' : 'Departs on your selected date',
        ride.remainingSeats + ' seats remaining', 'Pickup precedes drop-off along the ride route'];
    }
    const total = result.metadata[0]?.total || 0;
    const suggestions: any[] = [];
    if (total === 0) {
      if (query.availableSeats && Number(query.availableSeats) > 1) {
        suggestions.push({
          type: 'FEWER_SEATS',
          title: 'Search for fewer seats',
          description: 'Try searching for 1 seat to find single remaining spots',
          criteriaOverride: { availableSeats: '1' },
        });
      }
      if (query.preferredTime && Number(query.timeTolerance || MATCHING.timeToleranceMinutes) < 180) {
        suggestions.push({
          type: 'WIDER_TIME_WINDOW',
          title: 'Widen departure window',
          description: 'Expand your schedule tolerance by +/- 2 hours',
          criteriaOverride: { timeTolerance: '180' },
        });
      }
      if (Number(query.pickupRadius || MATCHING.defaultRadiusMeters) < 5000) {
        suggestions.push({
          type: 'WIDER_WALKING_RADIUS',
          title: 'Expand walking radius',
          description: 'Check pickup points within 5 km of your origin',
          criteriaOverride: { pickupRadius: '5000' },
        });
      }
    }
    return { rides: result.rides as IRide[], total, page, pages: Math.ceil(total / limit), suggestions };
  }

  /**
   * Get My Hosted Rides (for Driver)
   */
  static async getMyRides(driverId: string, status?: string): Promise<IRide[]> {
    await this.requireDriver(driverId);
    if (status && !Object.values(RideStatus).includes(status as RideStatus)) throw new ApiError(400, 'Invalid ride status');
    const filter: any = {
      driverId: new mongoose.Types.ObjectId(driverId),
      isDeleted: false,
    };

    if (status) {
      filter.rideStatus = status;
    }

    const rides = await Ride.find(filter)
      .populate('vehicleId', vehicleFields)
      .sort({ departureTime: -1 });

    return rides;
  }

  /**
   * Architecture Stub Helper: Find Nearby Rides using GeoJSON $near
   * Prepared for future spherical location search without route changes.
   */
  static async findNearbyRides(longitude: number, latitude: number, maxDistanceMeters: number = 5000): Promise<IRide[]> {
    return Ride.find({
      ...await this.publicFilter(),
      'source.location': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [longitude, latitude],
          },
          $maxDistance: maxDistanceMeters,
        },
      },
    }).select(publicFields).populate('driverId', 'fullName profileImage').populate('vehicleId', vehicleFields);
  }

  /**
   * Live Corridor Radar: Uber/Rapido style live available drivers discovery
   * Returns active and scheduled drivers currently on road or available for route corridor matching.
   */
  static async getLiveAvailableDrivers(params: {
    pickupLat?: number;
    pickupLng?: number;
    destLat?: number;
    destLng?: number;
    radius?: number;
    corridor?: string;
  }): Promise<{ drivers: any[]; total: number }> {
    const pickupLat = params.pickupLat !== undefined ? Number(params.pickupLat) : undefined;
    const pickupLng = params.pickupLng !== undefined ? Number(params.pickupLng) : undefined;
    const destLat = params.destLat !== undefined ? Number(params.destLat) : undefined;
    const destLng = params.destLng !== undefined ? Number(params.destLng) : undefined;
    const maxRadiusKm = (params.radius !== undefined ? Number(params.radius) : 15000) / 1000; // default 15km

    const eligibleStatuses = [
      RideStatus.ACTIVE,
      RideStatus.ONGOING,
      RideStatus.DRIVER_EN_ROUTE,
      RideStatus.DRIVER_ARRIVED,
      RideStatus.SCHEDULED,
      RideStatus.UPCOMING,
    ];

    const now = new Date();
    const fourHoursAgo = new Date(now.getTime() - 4 * 3600 * 1000);
    const endOfDay = new Date(now.getTime() + 24 * 3600 * 1000);

    // Reuse the same safety rules as normal search: verified driver + approved vehicle,
    // public visibility, and never expose women-only rides on the open radar.
    const base = await this.publicFilter();
    const filter: any = {
      isDeleted: false,
      rideStatus: { $in: eligibleStatuses },
      departureTime: { $gte: fourHoursAgo, $lte: endOfDay },
      rideVisibility: base.rideVisibility,
      allowWomenOnly: base.allowWomenOnly,
      $expr: base.$expr,
      $and: base.$and,
    };

    const rides = await Ride.find(filter)
      .populate('driverId', 'fullName')
      .populate('vehicleId', 'company model color vehicleType fuelType')
      .sort({ updatedAt: -1 })
      .limit(40);

    const driverIds = rides.map((r) => r.driverId?._id).filter(Boolean);
    const profiles = await DriverProfile.find({ userId: { $in: driverIds } }).select('userId averageRating');
    // averageRating defaults to 5.0, so only profiles with a real review may show a score.
    const reviewed = new Set(
      (await RatingReview.distinct('driverProfileId', { driverProfileId: { $in: profiles.map((p) => p._id) } })).map(String),
    );
    const profileMap = new Map<string, { rating: number | null }>();
    profiles.forEach((p) => {
      profileMap.set(p.userId.toString(), {
        // No ratings yet → null (the UI shows "New"); never invent a score.
        rating: p.averageRating && reviewed.has(String(p._id)) ? p.averageRating : null,
      });
    });

    const drivers: any[] = [];

    for (const r of rides) {
      const driverObj = r.driverId as any;
      const vehicleObj = r.vehicleId as any;
      if (!driverObj) continue;

      let lat: number;
      let lng: number;
      let heading = 0;
      let speed = 0;
      let isLiveGps = false;

      if (r.currentLocation?.location?.coordinates && r.currentLocation.location.coordinates.length === 2) {
        lng = r.currentLocation.location.coordinates[0];
        lat = r.currentLocation.location.coordinates[1];
        heading = r.currentLocation.heading ?? 0;
        speed = r.currentLocation.speed ?? 0;
        isLiveGps = true;
      } else if (r.source?.location?.coordinates && r.source.location.coordinates.length === 2) {
        lng = r.source.location.coordinates[0];
        lat = r.source.location.coordinates[1];
      } else {
        continue;
      }

      let distanceToPickupKm: number | undefined;
      let etaMinutes: number | undefined;

      if (pickupLat !== undefined && pickupLng !== undefined && !isNaN(pickupLat) && !isNaN(pickupLng)) {
        const R = 6371;
        const dLat = ((pickupLat - lat) * Math.PI) / 180;
        const dLon = ((pickupLng - lng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((lat * Math.PI) / 180) *
            Math.cos((pickupLat * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        distanceToPickupKm = +(R * c).toFixed(1);

        if (distanceToPickupKm > maxRadiusKm) {
          continue;
        }

        etaMinutes = Math.max(1, Math.round((distanceToPickupKm / 30) * 60));
      }

      const pData = profileMap.get(driverObj._id.toString());
      const remainingSeats = Math.max(0, r.availableSeats - r.bookedSeats);

      // Privacy: the radar is visible to every student, so never expose phone, licence plate,
      // full name, a permanent driver id, route endpoints (often a home) or an exact position.
      // Phone/plate/route are only shown inside a confirmed booking.
      drivers.push({
        rideId: r._id.toString(),
        driverName: radarDisplayName(driverObj.fullName),
        driverRating: pData?.rating ?? undefined,
        vehicleType: vehicleObj?.vehicleType || 'car',
        vehicleModel: vehicleObj ? `${vehicleObj.company || ''} ${vehicleObj.model || ''}`.trim() : 'Campus Vehicle',
        vehicleColor: vehicleObj?.color || '',
        lat: coarsenCoordinate(lat),
        lng: coarsenCoordinate(lng),
        heading,
        speed,
        isLiveGps,
        availableSeats: remainingSeats,
        pricePerSeat: r.pricePerSeat,
        departureTime: r.departureTime,
        rideStatus: r.rideStatus,
        distanceToPickupKm,
        etaMinutes,
      });
    }

    drivers.sort((a, b) => {
      if (a.distanceToPickupKm !== undefined && b.distanceToPickupKm !== undefined) {
        return a.distanceToPickupKm - b.distanceToPickupKm;
      }
      if (a.isLiveGps && !b.isLiveGps) return -1;
      if (!a.isLiveGps && b.isLiveGps) return 1;
      return 0;
    });

    return { drivers, total: drivers.length };
  }
}
