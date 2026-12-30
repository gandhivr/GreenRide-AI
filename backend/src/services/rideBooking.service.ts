import mongoose, { ClientSession } from "mongoose";
import { z } from "zod";
import { Ride, IRide, RideStatus } from "../models/ride.model.js";
import { RideRequest, IRideRequest, RequestStatus } from "../models/rideRequest.model.js";
import { Booking, BookingStatus } from "../models/booking.model.js";
import { User, UserRole } from "../models/user.model.js";
import { DriverProfile } from "../models/driverProfile.model.js";
import { Vehicle } from "../models/vehicle.model.js";
import { Notification } from "../models/notification.model.js";
import { RatingReview } from "../models/ratingReview.model.js";
import { isAccountActive, canOfferRides } from "./accessPolicy.service.js";
import { ApiError } from "../utils/ApiError.util.js";
import { logger } from "../config/logger.js";
import { checkTransactionSupport } from "../config/db.js";
import { env } from "../config/env.js";
import { getIO } from "../socket.js";
import { RideService } from "./ride.service.js";
import { RecurringTemplate, TemplateStatus } from "../models/recurringTemplate.model.js";
import { projectOntoRoute, rideRoute } from "./routeGeometry.js";
import { formatIndiaDateTime } from "../utils/time.util.js";

const seatsSchema = z.object({
  seatsRequested: z.number().int().min(1).max(8),
});
const requestPointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().trim().min(1).max(300).optional(),
});
type RequestPoint = z.infer<typeof requestPointSchema>;
const directRequestSchema = seatsSchema.extend({
  pickupPoint: requestPointSchema.optional(),
  dropPoint: requestPointSchema.optional(),
});
/** Same as the maximum search radius: a request can't be further from the route than search allows. */
const MAX_REQUEST_POINT_OFFSET_M = 10_000;
/** Drivers are asked about a broadcast when their route is this near to the pickup and the drop. */
const BROADCAST_RADIUS_M = 3_000;
const published = [RideStatus.UPCOMING, RideStatus.SCHEDULED];
/** A broadcast may be answered with a ride (or a regular trip) up to this long before or after the wanted time. */
const BROADCAST_WINDOW_MIN = 90;
const nearInTime = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) <= BROADCAST_WINDOW_MIN * 60_000;
const requestFields =
  "rideId driverId passengerId requestStatus pickupPoint dropPoint seatsRequested requestTime departureTime acceptedAt expiresAt aiMatchScore";
const bookingFields =
  "rideId passengerId driverId rideRequestId bookingStatus cancellationReason seatsBooked bookingTime otpVerified boardedAt";
const rideFields =
  "source destination departureTime rideStatus availableSeats bookedSeats driverId vehicleId";
/** Side effects (socket emits) queued inside a transaction and run only after it commits. */
type AfterCommit = Array<() => void>;

const notificationTypes = [
  "RIDE_REQUEST_SUBMITTED",
  "RIDE_REQUEST_RECEIVED",
  "RIDE_REQUEST_ACCEPTED",
  "RIDE_REQUEST_REJECTED",
  "RIDE_REQUEST_CANCELLED",
];

/** What a driver may see about a passenger: the name and whether the student ID was checked (status only). */
const PASSENGER_PUBLIC = "fullName studentVerification.status";
/**
 * What an asked driver may see of a broadcast's pickup or drop before accepting it: the place name.
 * The app's GPS button and map write the exact position into the address, so that part is cut out.
 */
const placeOnly = (point?: { address?: string }) => ({
  address: (point?.address ?? "").replace(/\s*\(\s*-?\d+\.\d+\s*,\s*-?\d+\.\d+\s*\)/g, "").trim() || "nearby",
});

export class RideBookingService {
  static async manifest(userId:string,rideId:string) {
    this.id(rideId);await this.driver(userId);
    if(!await Ride.exists({_id:rideId,driverId:userId}))throw new ApiError(404,'Ride not found');
    // Select the stored flag: OTPVerified is only a virtual alias and virtuals are not serialised,
    // so the manifest used to report nobody as boarded. Both spellings are returned for older clients.
    const bookings = await Booking.find({rideId,driverId:userId})
      .select('passengerId seatsBooked bookingStatus otpVerified boardedAt rideRequestId')
      .populate('passengerId',PASSENGER_PUBLIC)
      .populate('rideRequestId','pickupPoint')
      .sort({_id:1})
      .lean();
    return bookings.map(({rideRequestId,...b}:any)=>{
      const boarded=b.otpVerified===true;
      return {...b,otpVerified:boarded,OTPVerified:boarded,pickupLocation:RideBookingService.pickupForDriver(b.bookingStatus,boarded,rideRequestId?.pickupPoint)};
    });
  }

  /**
   * N63: the driver needs the passenger's own pickup to collect them, and only until then. It is sent
   * while the booking is confirmed and not yet boarded; afterwards (boarded, cancelled, completed,
   * no-show) it is null. Older bookings without a request also get null, never the ride's start.
   */
  private static pickupForDriver(status:string,boarded:boolean,point:any):{address:string;coordinates:[number,number]}|null {
    if(status!==BookingStatus.CONFIRMED||boarded)return null;
    const c=point?.location?.coordinates;
    if(!Array.isArray(c)||c.length!==2||!c.every((n:unknown)=>typeof n==='number'&&Number.isFinite(n)))return null;
    return {address:String(point.address??'Pickup'),coordinates:[c[0],c[1]]};
  }

  private static id(value: string) {
    if (!mongoose.isValidObjectId(value))
      throw new ApiError(400, "Invalid identifier");
    return value;
  }
  private static async account(userId: string, session?: ClientSession) {
    const user = await User.findById(userId).session(session || null);
    if (!user || !isAccountActive(user))
      throw new ApiError(403, "An active verified account is required");
    return user;
  }
  private static async driver(userId: string, session?: ClientSession) {
    const user = await this.account(userId, session);
    const profile = await DriverProfile.findOne({ userId }).session(
      session || null,
    );
    if (
      user.role !== UserRole.DRIVER ||
      !profile ||
      !canOfferRides(user, profile.verificationStatus)
    )
      throw new ApiError(403, "Verified driver status is required");
    return profile;
  }
  private static async eligible(ride: IRide, session?: ClientSession) {
    if (
      ride.isDeleted ||
      !published.includes(ride.rideStatus) ||
      ride.departureTime.getTime() <= Date.now() ||
      ride.rideVisibility !== "public" ||
      ride.allowWomenOnly
    )
      throw new ApiError(409, "This ride is no longer available for requests");
    const profile = await this.driver(ride.driverId.toString(), session);
    const vehicle = await Vehicle.findOne({
      _id: ride.vehicleId,
      userId: ride.driverId,
      driverProfileId: profile._id,
      verificationStatus: "approved",
      rcVerificationStatus: "approved",
    }).session(session || null);
    if (!profile._id.equals(ride.driverProfileId) || !vehicle)
      throw new ApiError(409, "This ride is no longer available for requests");
  }
  /**
   * Runs `work` in a transaction. Socket emits must not happen inside `work` (the driver retries
   * the callback on transient errors, and an aborted attempt must not announce anything): push
   * them onto `after`, which runs once, only for the attempt that actually committed.
   */
  private static async transaction<T>(
    work: (session: ClientSession | undefined, after: AfterCommit) => Promise<T>,
  ): Promise<T> {
    // Wait for the unique indexes; index-build failures must never weaken duplicate protection.
    await Promise.all([
      RideRequest.init(),
      Booking.init(),
      Notification.init(),
    ]);

    let after: AfterCommit = [];
    const attempt = (session?: ClientSession) => {
      after = []; // discard effects queued by an earlier, rolled-back attempt
      return work(session, after);
    };
    const committed = (result: T): T => {
      for (const effect of after) {
        try {
          effect();
        } catch (e: any) {
          logger.warn(`[RideBookingService] post-commit notification failed: ${e?.message || e}`);
        }
      }
      return result;
    };

    const supportsTx = await checkTransactionSupport();
    if (!supportsTx) {
      if (env.NODE_ENV !== 'development') {
        logger.error('[RideBookingService] Database transaction unavailable. Operation failed closed.');
        throw new ApiError(503, 'Database transactions are currently unavailable. Multi-document operations require replica set transactions.');
      }
      try {
        return committed(await attempt(undefined));
      } catch (error: any) {
        if (error.code === 11000)
          throw new ApiError(
            409,
            "An active request or booking already exists for this ride",
          );
        throw error;
      }
    }

    try {
      return committed(
        await mongoose.connection.transaction(attempt as (session: ClientSession) => Promise<T>, {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
        }),
      );
    } catch (error: any) {
      if (error.code === 20 || error.code === 263 || (error.errmsg && error.errmsg.includes('Transaction numbers are only allowed'))) {
        if (env.NODE_ENV !== 'development') {
          logger.error('[RideBookingService] Replica set transaction error. Operation failed closed.');
          throw new ApiError(503, 'Database transactions are currently unavailable. Multi-document operations require replica set transactions.');
        }
        logger.warn('[RideBookingService] Replica set transaction unavailable at runtime, falling back to direct execution');
        return committed(await attempt(undefined));
      }
      if (error.code === 11000)
        throw new ApiError(
          409,
          "An active request or booking already exists for this ride",
        );
      throw error;
    }
  }
  private static async notify(
    session: ClientSession | undefined,
    after: AfterCommit,
    userId: mongoose.Types.ObjectId,
    type: string,
    title: string,
    message: string,
    requestId: mongoose.Types.ObjectId,
    driver = false,
  ) {
    const actionUrl = driver ? "/driver/requests" : "/student/bookings";
    await Notification.create(
      [{ userId, type, title, message, actionUrl, metadata: { requestId } }],
      session ? { session } : undefined,
    );
    after.push(() => {
      getIO()?.to(`user:${userId.toString()}`).emit('new_notification', {
        type,
        title,
        message,
        actionUrl,
        isRead: false,
        createdAt: new Date(),
      });
    });
  }
  static async submit(rideId: string, passengerId: string, input: unknown) {
    this.id(rideId);
    const parsed = directRequestSchema.safeParse(input);
    if (!parsed.success)
      throw new ApiError(
        400,
        parsed.error.issues.some((i) => i.path[0] === "seatsRequested")
          ? "Choose between 1 and 8 whole seats"
          : "Pickup and drop must be valid map locations",
      );
    const seats = parsed.data.seatsRequested;
    const requestId = await this.transaction(async (session, after) => {
      await this.account(passengerId, session);
      const ride = await Ride.findOne({
        _id: rideId,
        isDeleted: false,
      }).session(session || null);
      if (!ride) throw new ApiError(404, "Ride not found");
      if (ride.driverId.toString() === passengerId)
        throw new ApiError(400, "You cannot request your own ride");
      await this.eligible(ride, session);
      if (ride.availableSeats - ride.bookedSeats < seats)
        throw new ApiError(409, "Not enough seats remain");
      const { pickupPoint, dropPoint } = this.passengerSegment(ride, parsed.data.pickupPoint, parsed.data.dropPoint);
      if (
        (await RideRequest.exists({
          rideId,
          passengerId,
          requestStatus: {
            $in: [RequestStatus.PENDING, RequestStatus.ACCEPTED],
          },
        }).session(session || null)) ||
        (await Booking.exists({ rideId, passengerId }).session(session || null))
      )
        throw new ApiError(
          409,
          "An active request or booking already exists for this ride",
        );
      // Serialize request creation with edits/cancellation. Pending requests do not consume seats.
      await Ride.updateOne(
        { _id: ride._id },
        { $inc: { __v: 1 } },
        session ? { session } : {},
      );
      const [request] = await RideRequest.create(
        [
          {
            rideId: ride._id,
            passengerId,
            pickupPoint,
            dropPoint,
            seatsRequested: seats,
            requestStatus: RequestStatus.PENDING,
            expiresAt: ride.departureTime,
          },
        ],
        session ? { session } : {},
      );
      await this.notify(
        session,
        after,
        new mongoose.Types.ObjectId(passengerId),
        "RIDE_REQUEST_SUBMITTED",
        "Request submitted",
        "Your request is pending the driver’s decision.",
        request._id,
      );
      await this.notify(
        session,
        after,
        ride.driverId,
        "RIDE_REQUEST_RECEIVED",
        "New ride request",
        `${seats} seat(s) requested on your ride.`,
        request._id,
        true,
      );

      after.push(() => {
        getIO()?.to(`user:${ride.driverId.toString()}`).emit("new_ride_request", {
          requestId: request._id,
          rideId: ride._id,
          pickupLocation: pickupPoint.address,
          dropLocation: dropPoint.address,
          seatsRequested: seats,
          departureTime: ride.departureTime,
          requestTime: request.createdAt,
        });
      });

      return request._id.toString();
    });
    return this.requestResult(requestId);
  }

  /**
   * The passenger's own pickup/drop on this ride. Clients that send nothing keep the legacy
   * behaviour (whole ride). Sent points must lie near the route, pickup before drop.
   */
  private static passengerSegment(ride: IRide, pickup?: RequestPoint, drop?: RequestPoint, maxOffsetM = MAX_REQUEST_POINT_OFFSET_M) {
    const route = rideRoute(ride as any);
    const place = (p: RequestPoint | undefined, fallback: any, label: string) => {
      if (!p) return { point: fallback, along: null as number | null };
      const proj = projectOntoRoute(route, [p.longitude, p.latitude]);
      if (!proj || proj.offsetM > maxOffsetM)
        throw new ApiError(400, `Your ${label} is too far from this ride's route. Search again from a nearer point.`);
      return { point: this.toGeoPoint(p), along: proj.alongM };
    };
    const a = place(pickup, ride.source, "pickup");
    const b = place(drop, ride.destination, "drop");
    if (a.along !== null && b.along !== null && a.along >= b.along)
      throw new ApiError(400, "This ride travels the other way: your pickup must come before your drop on its route.");
    return { pickupPoint: a.point, dropPoint: b.point };
  }

  /** YYYY-MM-DD of the given instant in India Standard Time (UTC+05:30), matching RideService search. */
  private static istDate(d: Date): string {
    return new Date(d.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
  }

  /** Normalise a point from either { latitude, longitude } or GeoJSON into the stored GeoJSON shape. */
  private static toGeoPoint(point: any): any {
    if (!point || point.location?.coordinates) return point;
    const lat = Number(point.latitude);
    const lng = Number(point.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return point;
    return {
      address: String(point.address || 'Selected location').slice(0, 300),
      location: { type: 'Point', coordinates: [lng, lat] },
    };
  }

  /**
   * Verified, active drivers with an ACTIVE recurring commute template whose start/end are within
   * `radiusMeters` of the requested pickup/drop (either direction, to cover evening return trips).
   */
  private static async findCorridorDrivers(
    pickup: [number, number],
    drop: [number, number],
    departure: Date,
    passengerId: string,
    radiusMeters = BROADCAST_RADIUS_M,
  ): Promise<string[]> {
    const radius = radiusMeters / 6378100;
    const near = (field: string, c: [number, number]) => ({
      [field]: { $geoWithin: { $centerSphere: [c, radius] } },
    });
    const istWeekday = new Date(departure.getTime() + 330 * 60 * 1000).getUTCDay();
    const templates = await RecurringTemplate.find({
      status: TemplateStatus.ACTIVE,
      driverId: { $ne: new mongoose.Types.ObjectId(passengerId) },
      daysOfWeek: istWeekday,
      startDate: { $lte: departure },
      endDate: { $gte: departure },
      $or: [
        { $and: [near("source.location", pickup), near("destination.location", drop)] },
        { $and: [near("source.location", drop), near("destination.location", pickup)] },
      ],
    }).select("driverId vehicleId departureTime returnDepartureTime");

    // Time-of-day window (IST): the outbound or the return time must be within +-90 minutes.
    const toMinutes = (hhmm?: string) => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const istNow = new Date(departure.getTime() + 330 * 60 * 1000);
    const requestMinutes = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
    const withinWindow = (hhmm?: string) => {
      const mins = toMinutes(hhmm);
      if (mins === null) return false;
      const diff = Math.abs(mins - requestMinutes);
      return Math.min(diff, 1440 - diff) <= BROADCAST_WINDOW_MIN;
    };
    const timeMatched = templates.filter((t) => withinWindow(t.departureTime) || withinWindow(t.returnDepartureTime));
    const driverIds = [...new Set(timeMatched.map((t) => t.driverId.toString()))];
    if (driverIds.length === 0) return [];

    const [users, profiles] = await Promise.all([
      User.find({ _id: { $in: driverIds } }),
      DriverProfile.find({ userId: { $in: driverIds } }),
    ]);
    const profileByUser = new Map(profiles.map((p) => [p.userId.toString(), p]));
    const eligible: string[] = [];
    for (const u of users) {
      const profile = profileByUser.get(u._id.toString());
      if (u.role === UserRole.DRIVER && isAccountActive(u) && profile && canOfferRides(u, profile.verificationStatus)) {
        eligible.push(u._id.toString());
      }
    }
    return eligible;
  }

  static async submitBroadcastRequest(passengerId: string, input: any) {
    const seats = input.seatsRequested && Number(input.seatsRequested) >= 1 ? Number(input.seatsRequested) : 1;
    if (seats > 8) throw new ApiError(400, "Choose between 1 and 8 seats");

    // The mobile app sends { address, latitude, longitude } while the model stores GeoJSON
    // ({ location: { type: 'Point', coordinates: [lng, lat] } }). Accept both shapes —
    // previously every broadcast from the app failed with 400.
    input.pickupPoint = RideBookingService.toGeoPoint(input.pickupPoint);
    input.dropPoint = RideBookingService.toGeoPoint(input.dropPoint);
    if (!input.departureDate && input.departureTime) {
      const dt = new Date(input.departureTime);
      if (!isNaN(dt.getTime())) input.departureDate = RideBookingService.istDate(dt);
    }

    if (!input.pickupPoint?.location?.coordinates || !input.dropPoint?.location?.coordinates) {
      throw new ApiError(400, "Valid pickup and drop coordinates are required");
    }

    const pCoords = input.pickupPoint.location.coordinates;
    const dCoords = input.dropPoint.location.coordinates;
    if (pCoords[0] === dCoords[0] && pCoords[1] === dCoords[1]) {
      throw new ApiError(400, "Pickup and destination must be different");
    }

    const user = await User.findById(passengerId);
    if (!user || !isAccountActive(user)) {
      throw new ApiError(403, "An active verified student account is required");
    }

    // Nobody answered in time: close it, or it would block this student for good.
    await RideRequest.updateMany(
      { passengerId, requestStatus: RequestStatus.BROADCASTING, mode: { $ne: "live" }, expiresAt: { $lte: new Date() } },
      { $set: { requestStatus: RequestStatus.EXPIRED } },
    );
    // A request still waiting on a cancelled or departed ride can never be answered, so it is not active.
    const waitingRideIds = await RideRequest.find({ passengerId, requestStatus: RequestStatus.PENDING }).distinct("rideId");
    const activeExisting =
      (await RideRequest.exists({ passengerId, requestStatus: RequestStatus.BROADCASTING })) ||
      (await Ride.exists({
        _id: { $in: waitingRideIds },
        isDeleted: false,
        rideStatus: { $in: published },
        departureTime: { $gt: new Date() },
      }));
    if (activeExisting) {
      throw new ApiError(409, "You already have an active ride request in progress");
    }

    // Ride search interprets dates as campus (IST) days, so "today" must be the IST date too
    // (a UTC date is "yesterday" between 00:00 and 05:30 IST).
    const departureDate = input.departureDate || RideBookingService.istDate(new Date());
    const travelTime = input.departureTime ? new Date(input.departureTime) : undefined;
    const wanted = travelTime && !isNaN(travelTime.getTime()) ? travelTime : undefined;
    const searchResult = await RideService.searchRides({
      sourceLng: String(pCoords[0]),
      sourceLat: String(pCoords[1]),
      destinationLng: String(dCoords[0]),
      destinationLat: String(dCoords[1]),
      departureDate,
      availableSeats: String(seats),
      pickupRadius: String(input.pickupRadius || BROADCAST_RADIUS_M),
      destinationRadius: String(input.destinationRadius || BROADCAST_RADIUS_M),
      limit: "50",
    });

    // The search covers the whole day. Ask only drivers who leave around the wanted time, never the
    // student themselves, and not for a ride this student has already booked once (even a cancelled
    // booking cannot be made again).
    const inTime: any[] = (searchResult.rides || []).filter(
      (r: any) =>
        String(r.driverId?._id || r.driverId) !== String(passengerId) &&
        (!wanted || nearInTime(new Date(r.departureTime), wanted)),
    );
    const bookedBefore = await this.ridesBookedBefore(passengerId, inTime.map((r) => r._id));
    const foundRides = inTime.filter((r) => !bookedBefore.has(String(r._id))).slice(0, 10);
    let candidateRides: any[] = foundRides.map((r: any) => r._id);
    let eligibleDrivers: string[] = [...new Set(foundRides.map((r: any) => ((r.driverId as any)?._id || r.driverId).toString()))];
    const matchScore: number = foundRides.length ? (foundRides[0] as any).matchScore || 85 : 70;

    if (foundRides.length === 0) {
      // No published ride yet: fall back to verified drivers who regularly travel this corridor
      // (active recurring commute template). They can publish a ride and then accept the request.
      eligibleDrivers = await RideBookingService.findCorridorDrivers(
        pCoords as [number, number],
        dCoords as [number, number],
        wanted ?? new Date(),
        passengerId,
      );
      candidateRides = [];
      if (eligibleDrivers.length === 0) {
        throw new ApiError(404, "No nearby eligible drivers found currently serving this corridor. Try searching scheduled campus rides.");
      }
    }

    const [request] = await RideRequest.create([
      {
        passengerId,
        ...(wanted ? { departureTime: wanted } : {}),
        pickupPoint: input.pickupPoint,
        dropPoint: input.dropPoint,
        seatsRequested: seats,
        requestStatus: RequestStatus.BROADCASTING,
        eligibleDrivers: eligibleDrivers.map((id) => new mongoose.Types.ObjectId(id)),
        candidateRides,
        aiMatchScore: matchScore,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    ]);

    const io = getIO();
    for (const dId of eligibleDrivers) {
      const emits: AfterCommit = [];
      await this.notify(
        undefined,
        emits,
        new mongoose.Types.ObjectId(dId),
        "RIDE_REQUEST_RECEIVED",
        "New Ride Request Nearby! 🚗",
        `${seats} passenger(s) requesting pickup at ${placeOnly(input.pickupPoint).address}.`,
        request._id,
        true,
      );
      for (const emit of emits) emit();

      if (io) {
        io.to(`user:${dId}`).emit("new_ride_request", {
          requestId: request._id,
          pickupLocation: placeOnly(input.pickupPoint).address,
          dropLocation: placeOnly(input.dropPoint).address,
          seatsRequested: seats,
          requestTime: request.createdAt,
          matchScore,
        });
      }
    }

    return this.requestResult(request._id.toString());
  }
  private static async requestResult(id: string) {
    return RideRequest.findById(id)
      .select(requestFields)
      .populate("passengerId", PASSENGER_PUBLIC)
      .populate({
        path: "rideId",
        select: rideFields,
        populate: [
          { path: "driverId", select: "fullName" },
          { path: "vehicleId", select: "company model" },
        ],
      });
  }
  /** Rides on which this student has a booking, also a cancelled one: a ride can be booked only once. */
  private static async ridesBookedBefore(
    passengerId: string | mongoose.Types.ObjectId,
    rideIds: unknown[],
    session?: ClientSession,
  ): Promise<Set<string>> {
    const ids = await Booking.distinct("rideId", { passengerId, rideId: { $in: rideIds } }).session(session || null);
    return new Set(ids.map(String));
  }

  /**
   * The driver's ride that fits a broadcast request: open, enough free seats, pickup before drop on
   * its route and near to it, not booked by this student before and, when the travel time is known,
   * around that time (the closest one). Without a travel time, rides found for the student come first. A ride the
   * driver names is the only one considered.
   */
  private static async rideForBroadcast(
    request: IRideRequest,
    driverId: string,
    chosenRideId: string | undefined,
    session?: ClientSession,
  ): Promise<IRide | null> {
    const rides = await Ride.find({
      ...(chosenRideId ? { _id: this.id(chosenRideId) } : {}),
      driverId,
      isDeleted: false,
      rideStatus: { $in: published },
      departureTime: { $gt: new Date() },
      rideVisibility: "public",
      allowWomenOnly: { $ne: true },
    })
      .sort({ departureTime: 1 })
      .session(session || null);
    const wanted = request.departureTime;
    const point = ({ location }: { location: { coordinates: number[] } }): RequestPoint => ({
      longitude: location.coordinates[0],
      latitude: location.coordinates[1],
    });
    const bookedBefore = await this.ridesBookedBefore(request.passengerId, rides.map((r) => r._id), session);
    const found = new Set((request.candidateRides || []).map(String));
    const fits = rides.filter((ride) => {
      if (ride.availableSeats - ride.bookedSeats < request.seatsRequested) return false;
      if (bookedBefore.has(String(ride._id))) return false;
      if (wanted && !nearInTime(ride.departureTime, wanted)) return false;
      // The student's search, or the driver, already chose this one.
      const chosen = chosenRideId || found.has(String(ride._id));
      try {
        this.passengerSegment(ride, point(request.pickupPoint), point(request.dropPoint), chosen ? undefined : BROADCAST_RADIUS_M);
        return true;
      } catch {
        return false;
      }
    });
    if (wanted) {
      const gap = (ride: IRide) => Math.abs(ride.departureTime.getTime() - wanted.getTime());
      return fits.sort((a, b) => gap(a) - gap(b))[0] ?? null;
    }
    return fits.find((ride) => found.has(String(ride._id))) ?? fits[0] ?? null;
  }

  /** One asked driver declines a broadcast. It stays open for the others; after the last one it is closed. */
  private static async declineBroadcast(
    request: IRideRequest,
    driverId: string,
    session: ClientSession | undefined,
    after: AfterCommit,
  ) {
    if (!(request.eligibleDrivers || []).some((d) => d.toString() === driverId))
      throw new ApiError(403, "You are not eligible to reject this broadcast request");
    const options = session ? { session } : {};
    // Pull this driver from eligibleDrivers rather than globally cancelling the broadcast for all drivers.
    await RideRequest.updateOne(
      { _id: request._id, requestStatus: RequestStatus.BROADCASTING },
      { $pull: { eligibleDrivers: new mongoose.Types.ObjectId(driverId) } },
      options,
    );
    const closed = await RideRequest.updateOne(
      { _id: request._id, requestStatus: RequestStatus.BROADCASTING, eligibleDrivers: { $size: 0 } },
      { $set: { requestStatus: RequestStatus.REJECTED } },
      options,
    );
    if (closed.modifiedCount)
      await this.notify(
        session,
        after,
        request.passengerId,
        "RIDE_REQUEST_REJECTED",
        "No driver available",
        "None of the drivers we asked can take this trip. You can search again.",
        request._id as mongoose.Types.ObjectId,
      );
  }

  static async decide(
    id: string,
    driverId: string,
    action: "accept" | "reject",
    optionalRideId?: string,
  ) {
    this.id(id);
    // M6: a live request is answered through the caller's own offer (never an arbitrary ride).
    const live = await RideRequest.findById(id).select("mode offers").lean();
    if (live?.mode === "live") {
      const { LiveDispatchService } = await import("./liveDispatch.service.js");
      const mine = (live.offers ?? []).find((o: any) => String(o.driverId) === driverId);
      if (!mine) throw ApiError.withCode(404, "Offer not found", "OFFER_NOT_FOUND");
      return action === "accept"
        ? LiveDispatchService.accept(driverId, id, String(mine._id))
        : LiveDispatchService.decline(driverId, id, String(mine._id));
    }
    const bookingId = await this.transaction(async (session, after) => {
      await this.driver(driverId, session);
      const request = await RideRequest.findById(id).session(session || null);
      if (!request) throw new ApiError(404, "Request not found");
      if (action === "accept" && request.passengerId.toString() === driverId)
        throw new ApiError(400, "You cannot accept your own request");

      // Fast check: If already accepted, reject conflicting driver immediately with 409
      if (action === "accept" && request.requestStatus === RequestStatus.ACCEPTED) {
        if (!request.driverId || request.driverId.toString() !== driverId) {
          throw new ApiError(
            409,
            "This request has already been accepted by another driver or is no longer open",
          );
        }
        // Winning driver retry path
        const existing = await Booking.findOne({
          rideRequestId: request._id,
          driverId,
        }).session(session || null);
        if (existing) {
          return existing._id.toString();
        }

        // Atomically lock this accepted request by bumping updatedAt BEFORE creating the booking.
        // This guarantees that any concurrent sweeper with stale updatedAt will fail its CAS check.
        const lockedRequest = await RideRequest.findOneAndUpdate(
          {
            _id: request._id,
            requestStatus: RequestStatus.ACCEPTED,
            driverId: new mongoose.Types.ObjectId(driverId),
          },
          { $set: { updatedAt: new Date() } },
          { session: session || null, new: true }
        );

        if (lockedRequest) {
          // Self-healing recovery: Driver claimed request, but server crashed before Booking was created
          const targetRideId = request.rideId || optionalRideId;
          const rideDoc = await Ride.findOne({ _id: targetRideId, driverId }).session(session || null);
          if (rideDoc) {
            const confirmedBookings = await Booking.find({ rideId: rideDoc._id, bookingStatus: BookingStatus.CONFIRMED }).session(session || null);
            const actualBooked = confirmedBookings.reduce((sum, b) => sum + b.seatsBooked, 0);
            if ((rideDoc.availableSeats - actualBooked) < request.seatsRequested) {
              throw new ApiError(409, "Insufficient seats remaining on this ride to complete recovery.");
            }
            if (rideDoc.bookedSeats < actualBooked + request.seatsRequested) {
              await Ride.updateOne({ _id: rideDoc._id }, { $set: { bookedSeats: actualBooked + request.seatsRequested } }, session ? { session } : {});
            }
            const [healedBooking] = await Booking.create([
              {
                rideId: rideDoc._id,
                passengerId: request.passengerId,
                driverId: rideDoc.driverId,
                driverProfileId: rideDoc.driverProfileId,
                rideRequestId: request._id,
                seatsBooked: request.seatsRequested,
                bookingStatus: BookingStatus.CONFIRMED,
              },
            ], session ? { session } : {});
            logger.info(`[RideBookingService] Self-healed interrupted booking ${healedBooking._id} for request ${request._id}`);
            return healedBooking._id.toString();
          }
          throw new ApiError(404, "No active ride offer found for this driver to complete recovery");
        }
        // If lockedRequest was null, the sweeper concurrently reverted the request to BROADCASTING.
        // Fall through to the atomic claim block below to cleanly accept from BROADCASTING without failing!
      }

      const isBroadcast = request.requestStatus === RequestStatus.BROADCASTING;
      if (isBroadcast && action === "reject") {
        await this.declineBroadcast(request, driverId, session, after);
        return null;
      }
      if (isBroadcast) {
        if (request.expiresAt && request.expiresAt.getTime() <= Date.now())
          throw new ApiError(409, "This request has expired. The student can send a new one.");
        if (!(request.eligibleDrivers || []).some((d) => d.toString() === driverId))
          throw new ApiError(409, "This request has already been accepted by another driver or is no longer open");
      } else if (!request.rideId) {
        // Only an open broadcast has no ride: this one was closed before a driver took it.
        throw new ApiError(409, "This request is no longer open");
      }

      // Resolve ride: a direct request has its own; for a broadcast take the driver's fitting ride
      const ride = request.rideId
        ? await Ride.findOne({ _id: request.rideId, driverId, isDeleted: false }).session(session || null)
        : await this.rideForBroadcast(request, driverId, optionalRideId, session);

      if (!ride)
        throw new ApiError(
          404,
          request.rideId
            ? "No active ride offer found for this driver to accept the request"
            : "Publish a ride for this route first, then accept this request.",
        );

      if (action === "reject") {
        if (request.requestStatus !== RequestStatus.PENDING)
          throw new ApiError(409, "This request has already been resolved");

        await Ride.updateOne(
          { _id: ride._id },
          { $inc: { __v: 1 } },
          session ? { session } : {},
        );
        request.requestStatus = RequestStatus.REJECTED;
        await request.save(session ? { session } : {});
        await this.notify(
          session,
          after,
          request.passengerId,
          "RIDE_REQUEST_REJECTED",
          "Request rejected",
          "The driver declined your request. You can search for another ride.",
          request._id,
        );
        return null;
      }

      // CRITICAL CONCURRENCY: First valid driver acceptance wins atomically!
      // For BROADCASTING requests, enforce that the accepting driver is in eligibleDrivers (H1).
      const claimFilter: Record<string, unknown> = {
        _id: id,
        $or: [
          { requestStatus: RequestStatus.PENDING, rideId: ride._id },
          {
            requestStatus: RequestStatus.BROADCASTING,
            eligibleDrivers: new mongoose.Types.ObjectId(driverId),
            expiresAt: { $not: { $lte: new Date() } },
          },
        ],
      };
      const claimed = await RideRequest.findOneAndUpdate(
        claimFilter,
        {
          $set: {
            requestStatus: RequestStatus.ACCEPTED,
            driverId: new mongoose.Types.ObjectId(driverId),
            rideId: ride._id,
            acceptedAt: new Date(),
          },
          $inc: { __v: 1 },
        },
        { session: session || null, new: true }
      );

      if (!claimed) {
        throw new ApiError(409, "This request has already been accepted by another driver or is no longer open");
      }

      await this.eligible(ride, session);
      await this.account(claimed.passengerId.toString(), session);

      // Both the capacity predicate and the write are executed atomically inside the transaction.
      const reserved = await Ride.findOneAndUpdate(
        {
          _id: ride._id,
          driverId,
          isDeleted: false,
          rideStatus: { $in: published },
          departureTime: { $gt: new Date() },
          $expr: {
            $gte: [
              { $subtract: ["$availableSeats", "$bookedSeats"] },
              claimed.seatsRequested,
            ],
          },
        },
        { $inc: { bookedSeats: claimed.seatsRequested, __v: 1 } },
        { session: session || null, new: true },
      );

      if (!reserved) {
        // Rollback claim if driver lacks capacity
        await RideRequest.updateOne(
          { _id: id, requestStatus: RequestStatus.ACCEPTED },
          { $set: { requestStatus: RequestStatus.PENDING }, $unset: { driverId: 1, acceptedAt: 1 } },
          session ? { session } : {}
        );
        throw new ApiError(
          409,
          "Not enough seats remain or the ride is no longer available",
        );
      }

      const [booking] = await Booking.create(
        [
          {
            rideId: ride._id,
            passengerId: claimed.passengerId,
            driverId: ride.driverId,
            driverProfileId: ride.driverProfileId,
            rideRequestId: claimed._id,
            seatsBooked: claimed.seatsRequested,
            bookingStatus: BookingStatus.CONFIRMED,
          },
        ],
        session ? { session } : {},
      );

      await this.notify(
        session,
        after,
        claimed.passengerId,
        "RIDE_REQUEST_ACCEPTED",
        "Booking confirmed",
        `${claimed.seatsRequested} seat(s) confirmed for your ride on ${formatIndiaDateTime(ride.departureTime)}.`,
        claimed._id,
      );

      // Realtime broadcast to the passenger, the winning driver and other drivers — after commit.
      after.push(() => {
        const io = getIO();
        if (!io) return;
        io.to(`user:${claimed.passengerId.toString()}`).emit("ride_accepted", {
          requestId: claimed._id,
          bookingId: booking._id,
          driverId: ride.driverId,
          rideId: ride._id,
          seatsBooked: claimed.seatsRequested,
        });

        io.to(`user:${driverId}`).emit("request_assigned", {
          requestId: claimed._id,
          bookingId: booking._id,
          rideId: ride._id,
          seatsBooked: claimed.seatsRequested,
        });

        for (const otherDId of claimed.eligibleDrivers || []) {
          if (otherDId.toString() !== driverId) {
            io.to(`user:${otherDId.toString()}`).emit("request_claimed", {
              requestId: claimed._id,
              message: "This ride request has been accepted by another driver.",
            });
          }
        }
      });

      return booking._id.toString();
    });
    const result = await this.requestResult(id);
    return {
      // No ride: the driver declined a broadcast, so its exact points are not theirs to see.
      request:
        result && !result.rideId
          ? { ...result.toObject(), pickupPoint: placeOnly(result.pickupPoint), dropPoint: placeOnly(result.dropPoint) }
          : result,
      booking: bookingId
        ? await Booking.findById(bookingId).select(bookingFields)
        : null,
    };
  }
  static async cancel(id: string, passengerId: string) {
    this.id(id);
    // M6: a live request withdraws every open offer and frees the contacted drivers.
    const live = await RideRequest.findOne({ _id: id, passengerId }).select("mode").lean();
    if (live?.mode === "live") {
      const { LiveDispatchService } = await import("./liveDispatch.service.js");
      return LiveDispatchService.cancel(passengerId, id);
    }
    await this.transaction(async (session, after) => {
      await this.account(passengerId, session);
      const request = await RideRequest.findOne({
        _id: id,
        passengerId,
      }).session(session || null);
      if (!request) throw new ApiError(404, "Request not found");
      if (
        request.requestStatus !== RequestStatus.PENDING &&
        request.requestStatus !== RequestStatus.BROADCASTING
      ) {
        if (request.requestStatus === RequestStatus.ACCEPTED) {
          throw new ApiError(
            409,
            "This request has already been accepted. To cancel your confirmed ride, please use the cancel booking option.",
          );
        }
        throw new ApiError(
          409,
          `Request in '${request.requestStatus}' status cannot be cancelled.`,
        );
      }
      request.requestStatus = RequestStatus.CANCELLED;
      await request.save(session ? { session } : {});

      // Realtime notification to all eligible drivers to close the broadcast prompt — after commit.
      const eligibleDrivers = [...(request.eligibleDrivers || [])];
      after.push(() => {
        for (const dId of eligibleDrivers) {
          getIO()?.to(`user:${dId.toString()}`).emit("request_cancelled", {
            requestId: request._id,
            message: "The passenger cancelled this ride request.",
          });
        }
      });

      if (request.rideId) {
        const ride = await Ride.findById(request.rideId).session(session || null);
        if (ride)
          await this.notify(
            session,
            after,
            ride.driverId,
            "RIDE_REQUEST_CANCELLED",
            "Request cancelled",
            "The passenger cancelled this request.",
            request._id,
            true,
          );
      }
    });
    return this.requestResult(id);
  }

  /**
   * Durable Crash Recovery: Reconciles any orphaned ACCEPTED requests where
   * a server crash occurred before booking creation could finish.
   * Uses atomic CAS concurrency control to ensure multi-instance safety.
   */
  static async reconcileOrphanedRequests(maxAgeMs = 15000): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeMs);
    const orphaned = await RideRequest.find({
      requestStatus: RequestStatus.ACCEPTED,
      updatedAt: { $lt: cutoff },
      // M6: a live accept creates its booking in the same transaction, so it is never orphaned,
      // and it must never be reopened into the legacy broadcast flow.
      mode: { $ne: "live" },
    });

    let recovered = 0;
    for (const req of orphaned) {
      const booking = await Booking.findOne({ rideRequestId: req._id });
      if (!booking) {
        logger.warn(`[Crash Recovery] Found orphaned accepted request ${req._id} without a booking. Reconciling...`);
        // Atomic CAS claim: only revert if still ACCEPTED and not concurrently modified by winning driver retry
        const claimedForRecovery = await RideRequest.findOneAndUpdate(
          {
            _id: req._id,
            requestStatus: RequestStatus.ACCEPTED,
            updatedAt: req.updatedAt,
          },
          {
            $set: {
              requestStatus: RequestStatus.BROADCASTING,
              updatedAt: new Date(),
            },
            $unset: {
              driverId: 1,
              rideId: 1,
              acceptedAt: 1,
            },
          },
          { new: true }
        );

        if (!claimedForRecovery) {
          logger.info(`[Crash Recovery] Request ${req._id} was concurrently modified or recovered by retry. Skipping.`);
          continue;
        }

        // Post-claim verification: ensure no booking was concurrently written
        const postBooking = await Booking.findOne({ rideRequestId: req._id });
        if (postBooking) {
          await RideRequest.updateOne(
            { _id: req._id },
            {
              $set: {
                requestStatus: RequestStatus.ACCEPTED,
                driverId: postBooking.driverId,
                rideId: postBooking.rideId,
                updatedAt: new Date(),
              },
            }
          );
          logger.info(`[Crash Recovery] Request ${req._id} already has confirmed booking ${postBooking._id}. Re-affirmed ACCEPTED.`);
          continue;
        }

        if (req.rideId) {
          const activeBookings = await Booking.find({
            rideId: req.rideId,
            bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
          });
          const trueBooked = activeBookings.reduce((sum, b) => sum + b.seatsBooked, 0);
          await Ride.updateOne({ _id: req.rideId }, { $set: { bookedSeats: trueBooked } });
        }
        recovered++;
        logger.info(`[Crash Recovery] Reverted request ${req._id} to BROADCASTING and restored seat count.`);
      }
    }
    return recovered;
  }
  private static page(query: unknown) {
    const parsed = z
      .object({
        page: z.coerce.number().int().min(1).max(1000000).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
      })
      .safeParse(query);
    if (!parsed.success) throw new ApiError(400, "Invalid pagination");
    return parsed.data;
  }
  static async requests(
    userId: string,
    incoming: boolean,
    query: unknown,
    rideId?: string,
  ): Promise<{
    requests: Record<string, unknown>[];
    total: number;
    page: number;
    pages: number;
  }> {
    const { page, limit } = this.page(query);
    await this.account(userId);
    let filter: Record<string, unknown> = { passengerId: userId };
    if (incoming) {
      await this.driver(userId);
      if (
        rideId &&
        !(await Ride.exists({ _id: this.id(rideId), driverId: userId }))
      )
        throw new ApiError(404, "Ride not found");
      filter = rideId
        ? { rideId }
        : {
            $or: [
              { rideId: { $in: await Ride.find({ driverId: userId }).distinct("_id") } },
              // Open broadcasts this driver was asked about: they have no ride yet.
              {
                requestStatus: RequestStatus.BROADCASTING,
                eligibleDrivers: userId,
                mode: { $ne: "live" },
                expiresAt: { $gt: new Date() },
              },
            ],
          };
    }
    const requests = await RideRequest.find(filter)
      .select(`${requestFields} mode`)
      .populate("passengerId", PASSENGER_PUBLIC)
      .populate({
        path: "rideId",
        select: rideFields,
        populate: [
          { path: "driverId", select: "fullName" },
          { path: "vehicleId", select: "company model" },
        ],
      })
      .sort({ requestTime: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();
    const total = await RideRequest.countDocuments(filter);
    return {
      requests: requests.map(({ mode, ...request }) => {
        const ride = request.rideId as any;
        const stale =
          request.requestStatus === RequestStatus.PENDING &&
          (!ride ||
            !published.includes(ride.rideStatus) ||
            new Date(ride.departureTime).getTime() <= Date.now());

        let effectiveStatus: string = request.requestStatus;
        if (stale) {
          effectiveStatus =
            ride?.rideStatus === RideStatus.CANCELLED
              ? RequestStatus.CANCELLED
              : RequestStatus.EXPIRED;
        } else if (
          request.requestStatus === RequestStatus.BROADCASTING &&
          mode !== "live" &&
          request.expiresAt &&
          new Date(request.expiresAt).getTime() <= Date.now()
        ) {
          effectiveStatus = RequestStatus.EXPIRED;
        } else if (request.requestStatus === RequestStatus.ACCEPTED) {
          if (ride?.rideStatus === RideStatus.COMPLETED) {
            effectiveStatus = "completed";
          } else if (ride?.rideStatus === RideStatus.CANCELLED) {
            effectiveStatus = RequestStatus.CANCELLED;
          } else if (ride?.rideStatus === RideStatus.ONGOING) {
            effectiveStatus = "ongoing";
          }
        }

        const notAccepted = incoming && request.requestStatus === RequestStatus.BROADCASTING;
        return {
          ...request,
          ...(notAccepted && { pickupPoint: placeOnly(request.pickupPoint), dropPoint: placeOnly(request.dropPoint) }),
          effectiveStatus,
        };
      }),
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }
  static async bookings(userId: string, query: unknown) {
    await this.account(userId);
    const { page, limit } = this.page(query);
    const filter = { passengerId: userId };
    const bookings = await Booking.find(filter)
      .select(bookingFields)
      .populate("driverId", "fullName")
      .populate({
        path: "rideId",
        select: rideFields,
        populate: { path: "vehicleId", select: "company model" },
      })
      .sort({ bookingTime: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit);
    const total = await Booking.countDocuments(filter);
    const rideIds = bookings.map((b: any) => b.rideId?._id).filter(Boolean);
    const rated = new Set(
      (await RatingReview.distinct("rideId", { passengerId: userId, rideId: { $in: rideIds } })).map(String),
    );
    const mappedBookings = bookings.map((b: any) => {
      const doc = b.toObject ? b.toObject() : b;
      const ride = doc.rideId;
      let bookingStatus = doc.bookingStatus;
      // A passenger who was not on board stays "no_show": they got no points and cannot rate the driver.
      if (
        ride?.rideStatus === RideStatus.COMPLETED &&
        bookingStatus !== BookingStatus.CANCELLED &&
        bookingStatus !== BookingStatus.NO_SHOW
      ) {
        bookingStatus = BookingStatus.COMPLETED;
      }
      return {
        ...doc,
        bookingStatus,
        rated: Boolean(ride) && rated.has(String(ride._id)),
      };
    });
    return { bookings: mappedBookings, total, page, pages: Math.ceil(total / limit) };
  }
  static async notifications(userId: string) {
    await this.account(userId);
    return Notification.find({ userId, type: { $in: notificationTypes } })
      .select("type title message isRead actionUrl createdAt")
      .sort({ createdAt: -1 })
      .limit(20);
  }
}
