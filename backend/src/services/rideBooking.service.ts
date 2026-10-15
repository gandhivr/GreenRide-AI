import mongoose, { ClientSession } from "mongoose";
import { z } from "zod";
import { Ride, IRide, RideStatus } from "../models/ride.model.js";
import { RideRequest, RequestStatus } from "../models/rideRequest.model.js";
import { Booking, BookingStatus } from "../models/booking.model.js";
import { User, UserRole } from "../models/user.model.js";
import { DriverProfile } from "../models/driverProfile.model.js";
import { Vehicle } from "../models/vehicle.model.js";
import { Notification } from "../models/notification.model.js";
import { isAccountActive, canOfferRides } from "./accessPolicy.service.js";
import { ApiError } from "../utils/ApiError.util.js";
import { logger } from "../config/logger.js";
import { checkTransactionSupport } from "../config/db.js";
import { env } from "../config/env.js";

const seatsSchema = z.object({
  seatsRequested: z.number().int().min(1).max(8),
});
const published = [RideStatus.UPCOMING, RideStatus.SCHEDULED];
const requestFields =
  "rideId passengerId requestStatus pickupPoint dropPoint seatsRequested requestTime acceptedAt expiresAt";
const bookingFields =
  "rideId passengerId driverId rideRequestId bookingStatus seatsBooked bookingTime otpVerified boardedAt";
const rideFields =
  "source destination departureTime rideStatus availableSeats bookedSeats driverId vehicleId";
const notificationTypes = [
  "RIDE_REQUEST_SUBMITTED",
  "RIDE_REQUEST_RECEIVED",
  "RIDE_REQUEST_ACCEPTED",
  "RIDE_REQUEST_REJECTED",
  "RIDE_REQUEST_CANCELLED",
];

export class RideBookingService {
  static async manifest(userId:string,rideId:string) {
    this.id(rideId);await this.driver(userId);
    if(!await Ride.exists({_id:rideId,driverId:userId}))throw new ApiError(404,'Ride not found');
    return Booking.find({rideId,driverId:userId}).select('passengerId seatsBooked bookingStatus OTPVerified boardedAt').populate('passengerId','fullName').sort({_id:1});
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
  private static async transaction<T>(
    work: (session?: ClientSession) => Promise<T>,
  ): Promise<T> {
    // Wait for the unique indexes; index-build failures must never weaken duplicate protection.
    await Promise.all([
      RideRequest.init(),
      Booking.init(),
      Notification.init(),
    ]);

    const supportsTx = await checkTransactionSupport();
    if (!supportsTx) {
      if (env.NODE_ENV !== 'development') {
        logger.error('[RideBookingService] Database transaction unavailable. Operation failed closed.');
        throw new ApiError(503, 'Database transactions are currently unavailable. Multi-document operations require replica set transactions.');
      }
      try {
        return await work(undefined);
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
      return await mongoose.connection.transaction(work as (session: ClientSession) => Promise<T>, {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      });
    } catch (error: any) {
      if (error.code === 20 || error.code === 263 || (error.errmsg && error.errmsg.includes('Transaction numbers are only allowed'))) {
        if (env.NODE_ENV !== 'development') {
          logger.error('[RideBookingService] Replica set transaction error. Operation failed closed.');
          throw new ApiError(503, 'Database transactions are currently unavailable. Multi-document operations require replica set transactions.');
        }
        logger.warn('[RideBookingService] Replica set transaction unavailable at runtime, falling back to direct execution');
        return await work(undefined);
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
    userId: mongoose.Types.ObjectId,
    type: string,
    title: string,
    message: string,
    requestId: mongoose.Types.ObjectId,
    driver = false,
  ) {
    await Notification.create(
      [
        {
          userId,
          type,
          title,
          message,
          actionUrl: driver ? "/driver/requests" : "/student/bookings",
          metadata: { requestId },
        },
      ],
      session ? { session } : undefined,
    );
  }
  static async submit(rideId: string, passengerId: string, input: unknown) {
    this.id(rideId);
    const parsed = seatsSchema.safeParse(input);
    if (!parsed.success)
      throw new ApiError(400, "Choose between 1 and 8 whole seats");
    const seats = parsed.data.seatsRequested;
    const requestId = await this.transaction(async (session) => {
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
            pickupPoint: ride.source,
            dropPoint: ride.destination,
            seatsRequested: seats,
            requestStatus: RequestStatus.PENDING,
            expiresAt: ride.departureTime,
          },
        ],
        session ? { session } : {},
      );
      await this.notify(
        session,
        new mongoose.Types.ObjectId(passengerId),
        "RIDE_REQUEST_SUBMITTED",
        "Request submitted",
        "Your request is pending the driver’s decision.",
        request._id,
      );
      await this.notify(
        session,
        ride.driverId,
        "RIDE_REQUEST_RECEIVED",
        "New ride request",
        `${seats} seat(s) requested on your ride.`,
        request._id,
        true,
      );
      return request._id.toString();
    });
    return this.requestResult(requestId);
  }
  private static async requestResult(id: string) {
    return RideRequest.findById(id)
      .select(requestFields)
      .populate("passengerId", "fullName")
      .populate({
        path: "rideId",
        select: rideFields,
        populate: [
          { path: "driverId", select: "fullName" },
          { path: "vehicleId", select: "company model" },
        ],
      });
  }
  static async decide(
    id: string,
    driverId: string,
    action: "accept" | "reject",
  ) {
    this.id(id);
    const bookingId = await this.transaction(async (session) => {
      await this.driver(driverId, session);
      const request = await RideRequest.findById(id).session(session || null);
      if (!request) throw new ApiError(404, "Request not found");
      const ride = await Ride.findOne({
        _id: request.rideId,
        driverId,
        isDeleted: false,
      }).session(session || null);
      if (!ride) throw new ApiError(404, "Request not found");
      if (
        action === "accept" &&
        request.requestStatus === RequestStatus.ACCEPTED
      ) {
        const existing = await Booking.findOne({
          rideRequestId: request._id,
          driverId,
        }).session(session || null);
        if (!existing)
          throw new ApiError(
            409,
            "Booking needs review. Please contact support",
          );
        return existing._id.toString();
      }
      if (request.requestStatus !== RequestStatus.PENDING)
        throw new ApiError(409, "This request has already been resolved");
      await this.eligible(ride, session);
      if (action === "reject") {
        await Ride.updateOne(
          { _id: ride._id },
          { $inc: { __v: 1 } },
          session ? { session } : {},
        );
        request.requestStatus = RequestStatus.REJECTED;
        await request.save(session ? { session } : {});
        await this.notify(
          session,
          request.passengerId,
          "RIDE_REQUEST_REJECTED",
          "Request rejected",
          "The driver declined your request. You can search for another ride.",
          request._id,
        );
        return null;
      }
      await this.account(request.passengerId.toString(), session);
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
              request.seatsRequested,
            ],
          },
        },
        { $inc: { bookedSeats: request.seatsRequested, __v: 1 } },
        { session: session || null, new: true },
      );
      if (!reserved)
        throw new ApiError(
          409,
          "Not enough seats remain or the ride is no longer available",
        );
      request.requestStatus = RequestStatus.ACCEPTED;
      request.acceptedAt = new Date();
      await request.save(session ? { session } : {});
      const [booking] = await Booking.create(
        [
          {
            rideId: ride._id,
            passengerId: request.passengerId,
            driverId: ride.driverId,
            driverProfileId: ride.driverProfileId,
            rideRequestId: request._id,
            seatsBooked: request.seatsRequested,
            bookingStatus: BookingStatus.CONFIRMED,
          },
        ],
        session ? { session } : {},
      );
      await this.notify(
        session,
        request.passengerId,
        "RIDE_REQUEST_ACCEPTED",
        "Booking confirmed",
        `${request.seatsRequested} seat(s) confirmed for your ride.`,
        request._id,
      );
      return booking._id.toString();
    });
    return {
      request: await this.requestResult(id),
      booking: bookingId
        ? await Booking.findById(bookingId).select(bookingFields)
        : null,
    };
  }
  static async cancel(id: string, passengerId: string) {
    this.id(id);
    await this.transaction(async (session) => {
      await this.account(passengerId, session);
      const request = await RideRequest.findOne({
        _id: id,
        passengerId,
      }).session(session || null);
      if (!request) throw new ApiError(404, "Request not found");
      if (request.requestStatus !== RequestStatus.PENDING)
        throw new ApiError(
          409,
          "Only pending requests can be cancelled. Confirmed booking cancellation is not available yet",
        );
      request.requestStatus = RequestStatus.CANCELLED;
      await request.save(session ? { session } : {});
      const ride = await Ride.findById(request.rideId).session(session || null);
      if (ride)
        await this.notify(
          session,
          ride.driverId,
          "RIDE_REQUEST_CANCELLED",
          "Request cancelled",
          "The passenger cancelled a pending request.",
          request._id,
          true,
        );
    });
    return this.requestResult(id);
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
      filter = {
        rideId: rideId || {
          $in: await Ride.find({ driverId: userId }).distinct("_id"),
        },
      };
    }
    const requests = await RideRequest.find(filter)
      .select(requestFields)
      .populate("passengerId", "fullName")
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
      requests: requests.map((request) => {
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
        } else if (request.requestStatus === RequestStatus.ACCEPTED) {
          if (ride?.rideStatus === RideStatus.COMPLETED) {
            effectiveStatus = "completed";
          } else if (ride?.rideStatus === RideStatus.CANCELLED) {
            effectiveStatus = RequestStatus.CANCELLED;
          } else if (ride?.rideStatus === RideStatus.ONGOING) {
            effectiveStatus = "ongoing";
          }
        }

        return {
          ...request,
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
    const mappedBookings = bookings.map((b: any) => {
      const doc = b.toObject ? b.toObject() : b;
      const ride = doc.rideId;
      let bookingStatus = doc.bookingStatus;
      if (ride?.rideStatus === RideStatus.COMPLETED && bookingStatus !== BookingStatus.CANCELLED) {
        bookingStatus = BookingStatus.COMPLETED;
      }
      return {
        ...doc,
        bookingStatus,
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
