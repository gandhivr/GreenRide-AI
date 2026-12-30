import crypto from 'crypto';
import mongoose from 'mongoose';
import { Booking, BookingStatus, IBooking } from '../models/booking.model.js';
import { Ride, RideStatus, IRide } from '../models/ride.model.js';
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { RatingReview } from '../models/ratingReview.model.js';
import { GreenPoints, GreenPointsBalance, GreenPointReason } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Notification } from '../models/notification.model.js';
import { BOARDING_CONFIG, validateBoardingConfig } from '../config/boarding.js';
import { SUSTAINABILITY_CONFIG } from '../config/sustainability.js';
import { canOfferRides } from './accessPolicy.service.js';
import { ApiError } from '../utils/ApiError.util.js';
import { formatIndiaDateTime } from '../utils/time.util.js';
import { logger } from '../config/logger.js';
import { checkTransactionSupport } from '../config/db.js';
import { env } from '../config/env.js';
import { getIO } from '../socket.js';
import { CommuteSession } from '../models/commuteSession.model.js';

/** M6 (6g): a finished or cancelled ride ends the live session riding on it. Never throws. */
async function endLiveSessionForRide(rideId: string, reason: 'ride_completed' | 'ride_cancelled'): Promise<void> {
  const { CommuteSessionService } = await import('./commuteSession.service.js');
  await CommuteSessionService.endForRide(rideId, reason);
}

/** A message for one person: stored inside the transaction, sent to their open app after the commit. */
interface PersonalNotice {
  userId: mongoose.Types.ObjectId;
  type: string;
  title: string;
  message: string;
  actionUrl: string;
}

/** The change is already saved when this runs, so a failing socket is logged and never thrown. */
function emitSafely(send: (io: NonNullable<ReturnType<typeof getIO>>) => void): void {
  try {
    const io = getIO();
    if (io) send(io);
  } catch (err: any) {
    logger.warn(`[RideExecutionService] live update not sent: ${err?.message || err}`);
  }
}

function sendNotice({ userId, ...notice }: PersonalNotice): void {
  emitSafely((io) => {
    io.to(`user:${userId.toString()}`).emit('new_notification', { ...notice, isRead: false, createdAt: new Date() });
  });
}

/** For a ride cancelled without `cancelDriverRide`: close the requests still waiting on it and tell those students. */
export async function closeWaitingRequests(ride: Pick<IRide, '_id' | 'departureTime'>): Promise<void> {
  const waiting = await RideRequest.find({ rideId: ride._id, requestStatus: RequestStatus.PENDING }).select('passengerId');
  for (const request of waiting) {
    const closed = await RideRequest.updateOne(
      { _id: request._id, requestStatus: RequestStatus.PENDING },
      { $set: { requestStatus: RequestStatus.CANCELLED } }
    );
    if (!closed.modifiedCount) continue;
    const notice: PersonalNotice = {
      userId: request.passengerId,
      type: 'RIDE_REQUEST_CANCELLED',
      title: 'Ride cancelled',
      message: `The ride you asked to join (${formatIndiaDateTime(ride.departureTime)}) was cancelled. You can search for another ride.`,
      actionUrl: '/student/bookings',
    };
    await Notification.create([{ ...notice, isRead: false }]);
    sendNotice(notice);
  }
}

function encryptOtp(otp: string, secret: string): string {
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(otp, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptOtp(payload: string, secret: string): string | null {
  try {
    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const key = crypto.createHash('sha256').update(secret).digest();
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const encrypted = Buffer.from(dataHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return decipher.update(encrypted) + decipher.final('utf8');
  } catch {
    return null;
  }
}

type LngLat = [number, number];

/** Road-distance estimate between two [lng, lat] points: haversine x 1.3, at least 1 km. */
export function estimateRoadDistanceKm(a: LngLat, b: LngLat): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  const km = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.max(1, km * 1.3);
}

/** Ride states in which a confirmed passenger may still board (incl. later pickups mid-trip). */
const BOARDABLE_RIDE_STATUSES: RideStatus[] = [
  RideStatus.SCHEDULED,
  RideStatus.UPCOMING,
  RideStatus.DRIVER_EN_ROUTE,
  RideStatus.DRIVER_ARRIVED,
  RideStatus.ONGOING,
  RideStatus.ACTIVE,
];

const coordsOf = (p: any): LngLat | null => {
  const c = p?.location?.coordinates;
  return Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[0], c[1]] : null;
};

export class RideExecutionService {
  /** Driver distance: the ride's stored estimate when positive, else a road estimate of source->destination. */
  static rideDistanceKm(ride: Pick<IRide, 'estimatedDistance' | 'source' | 'destination'>): number {
    if (ride.estimatedDistance && ride.estimatedDistance > 0) return Math.max(1, ride.estimatedDistance);
    const a = coordsOf(ride.source);
    const b = coordsOf(ride.destination);
    return a && b ? estimateRoadDistanceKm(a, b) : 1;
  }

  /** Passenger distance: road estimate of their own pickup->drop when known, else the whole ride's distance. */
  static async passengerDistanceKm(booking: IBooking, ride: IRide, session?: mongoose.ClientSession): Promise<number> {
    if (booking.rideRequestId) {
      const req = await RideRequest.findById(booking.rideRequestId).select('pickupPoint dropPoint').session(session || null);
      const a = coordsOf(req?.pickupPoint);
      const b = coordsOf(req?.dropPoint);
      if (a && b) return estimateRoadDistanceKm(a, b);
    }
    return this.rideDistanceKm(ride);
  }

  /**
   * Race-free Green Points award (idempotent per user+ride+reason). The balance is advanced with an
   * atomic $inc on a per-user balance document, and the ledger row stores the resulting balance.
   * Returns the new balance, or null if this ride was already awarded to the user.
   */
  static async awardGreenPoints(
    userId: mongoose.Types.ObjectId | string,
    rideId: mongoose.Types.ObjectId | string,
    points: number,
    session?: mongoose.ClientSession
  ): Promise<number | null> {
    const opts = session ? { session } : {};
    if (await GreenPoints.exists({ userId, rideId, reason: GreenPointReason.RIDE_COMPLETED }).session(session || null)) {
      return null;
    }
    await GreenPointsBalance.init();
    if (!(await GreenPointsBalance.exists({ userId }).session(session || null))) {
      // Seed from the legacy ledger so existing users keep their balance.
      const last = await GreenPoints.findOne({ userId }).sort({ createdAt: -1 }).session(session || null);
      try {
        await GreenPointsBalance.updateOne({ userId }, { $setOnInsert: { balance: last ? last.currentBalance : 0 } }, { upsert: true, ...opts });
      } catch (e: any) {
        if (e.code !== 11000) throw e; // concurrent upsert won; the doc now exists
      }
    }
    const updated = await GreenPointsBalance.findOneAndUpdate(
      { userId },
      { $inc: { balance: points } },
      { new: true, ...opts }
    );
    const newBalance = updated!.balance;
    await GreenPoints.create([{
      userId,
      earnedPoints: points,
      spentPoints: 0,
      currentBalance: newBalance,
      reason: GreenPointReason.RIDE_COMPLETED,
      rideId,
    }], opts);
    return newBalance;
  }
  /**
   * Helper: Require verified driver
   */
  private static async requireVerifiedDriver(driverId: string) {
    const user = await User.findById(driverId);
    const profile = await DriverProfile.findOne({ userId: driverId });
    if (!user || user.role !== UserRole.DRIVER || !profile || !canOfferRides(user, profile.verificationStatus)) {
      throw new ApiError(403, 'Verified driver status is required for ride execution actions');
    }
    return profile;
  }

  /**
   * Passenger Boarding OTP Generation & Reveal
   * Generates a cryptographically secure 6-digit OTP using HMAC-SHA256.
   * Returns plaintext OTP ONCE in HTTP response body payload. Plaintext is NEVER stored in DB.
   */
  static async generateBoardingOTP(passengerId: string, bookingId: string, options: { forceRegenerate?: boolean } = {}): Promise<{ otp: string; expiresAt: Date }> {
    validateBoardingConfig();

    if (!mongoose.isValidObjectId(bookingId)) {
      throw new ApiError(400, 'Invalid booking ID');
    }

    const booking = await Booking.findOne({ _id: bookingId, passengerId, bookingStatus: BookingStatus.CONFIRMED }).select('+rideOTPHash +rideOTP +rideOTPEncrypted');
    if (!booking) {
      throw new ApiError(404, 'Eligible confirmed booking not found for this passenger');
    }

    const ride = await Ride.findById(booking.rideId);
    if (!ride || ride.rideStatus === RideStatus.CANCELLED || ride.rideStatus === RideStatus.COMPLETED) {
      throw new ApiError(400, 'Associated ride is no longer active');
    }

    const now = Date.now();
    const finalAllowedBoardingTime = ride.departureTime.getTime() + BOARDING_CONFIG.MAXIMUM_BOARDING_WINDOW_MINUTES * 60 * 1000;

    if (now >= finalAllowedBoardingTime) {
      throw new ApiError(400, 'Boarding window for this ride has closed.');
    }

    const secret = BOARDING_CONFIG.BOARDING_OTP_SECRET;

    // 1. If options.forceRegenerate === false, return active unexpired OTP without error
    if (options.forceRegenerate === false && booking.rideOTPEncrypted && booking.otpExpiresAt && new Date(booking.otpExpiresAt).getTime() > now) {
      const existing = decryptOtp(booking.rideOTPEncrypted, secret);
      if (existing) {
        return { otp: existing, expiresAt: booking.otpExpiresAt };
      }
    }

    // 2. Cooldown check: when forceRegenerate is true or default (new generation)
    if (booking.lastOtpGeneratedAt) {
      const timeSinceLast = (now - new Date(booking.lastOtpGeneratedAt).getTime()) / 1000;
      if (timeSinceLast < BOARDING_CONFIG.OTP_REGENERATION_COOLDOWN_SECONDS) {
        const remaining = Math.ceil(BOARDING_CONFIG.OTP_REGENERATION_COOLDOWN_SECONDS - timeSinceLast);
        throw new ApiError(429, `Please wait ${remaining} seconds before regenerating a boarding code.`);
      }
    }

    // Generate 6-digit cryptographic OTP (max 1000000 is exclusive)
    const rawOtp = crypto.randomInt(100000, 1000000).toString();

    const hash = crypto.createHmac('sha256', secret).update(`${booking._id}:${rawOtp}`).digest('hex');

    const expiresAtMs = Math.min(now + BOARDING_CONFIG.OTP_VALIDITY_MINUTES * 60 * 1000, finalAllowedBoardingTime);
    const expiresAt = new Date(expiresAtMs);

    booking.rideOTP = undefined; // CRITICAL: Plaintext is NEVER stored in DB
    booking.rideOTPEncrypted = encryptOtp(rawOtp, secret);
    booking.rideOTPHash = hash;
    booking.otpExpiresAt = expiresAt;
    booking.otpFailedAttempts = 0;
    booking.lastOtpGeneratedAt = new Date(now);
    await booking.save();

    logger.info(`[RideExecutionService] Boarding OTP hash generated for booking ${bookingId}`);
    return { otp: rawOtp, expiresAt };
  }

  /**
   * Driver Passenger OTP Verification
   */
  static async verifyBoardingOTP(driverId: string, bookingId: string, inputOtp: string): Promise<IBooking> {
    validateBoardingConfig();

    if (!mongoose.isValidObjectId(bookingId)) {
      throw new ApiError(400, 'Invalid booking ID');
    }
    if (!inputOtp || typeof inputOtp !== 'string' || inputOtp.trim().length !== 6) {
      throw new ApiError(400, 'A 6-digit numeric boarding code is required');
    }

    const booking = await Booking.findById(bookingId).select('+rideOTPHash');
    if (!booking) {
      throw new ApiError(404, 'Booking not found');
    }

    // Ownership & Auth Check
    if (booking.driverId.toString() !== driverId.toString()) {
      throw new ApiError(403, 'You are not authorized to verify boarding for this booking');
    }

    if (booking.otpVerified) {
      throw new ApiError(400, 'Boarding has already been verified for this passenger');
    }

    // Only a confirmed booking on an active ride can board. A cancelled / no-show / completed
    // booking may still hold an unexpired code hash, which must never bring it back to life.
    if (booking.bookingStatus !== BookingStatus.CONFIRMED) {
      throw new ApiError(409, 'This booking is no longer waiting to board (it was cancelled, completed or marked as not boarded).');
    }
    const boardingRide = await Ride.findById(booking.rideId).select('rideStatus');
    if (!boardingRide || !BOARDABLE_RIDE_STATUSES.includes(boardingRide.rideStatus)) {
      throw new ApiError(409, 'Boarding is only possible while the ride is active.');
    }

    if (!booking.rideOTPHash || !booking.otpExpiresAt) {
      throw new ApiError(400, 'Passenger has not generated a active boarding code yet');
    }

    if ((booking.otpFailedAttempts || 0) >= BOARDING_CONFIG.MAX_FAILED_OTP_ATTEMPTS) {
      throw new ApiError(429, 'Maximum failed boarding attempts reached. Ask passenger to generate a new code.');
    }

    if (Date.now() > new Date(booking.otpExpiresAt).getTime()) {
      throw new ApiError(400, 'Boarding code has expired. Ask passenger to generate a new code.');
    }

    const secret = BOARDING_CONFIG.BOARDING_OTP_SECRET;
    const computedHash = crypto.createHmac('sha256', secret).update(`${booking._id}:${inputOtp.trim()}`).digest('hex');

    const computedBuf = Buffer.from(computedHash, 'hex');
    const storedBuf = Buffer.from(booking.rideOTPHash, 'hex');
    const match = computedBuf.length === storedBuf.length && crypto.timingSafeEqual(computedBuf, storedBuf);

    if (!match) {
      const updated = await Booking.findByIdAndUpdate(
        booking._id,
        { $inc: { otpFailedAttempts: 1 } },
        { new: true },
      );
      if ((updated?.otpFailedAttempts || 0) >= BOARDING_CONFIG.MAX_FAILED_OTP_ATTEMPTS) {
        throw new ApiError(429, 'Maximum failed boarding attempts reached. Ask passenger to generate a new code.');
      }
      throw new ApiError(400, 'Invalid boarding code. Please check and try again.');
    }

    // Success: mark boarded with a conditional update, so a cancellation that lands between the
    // checks above and this write wins cleanly instead of being overwritten.
    const boarded = await Booking.findOneAndUpdate(
      { _id: booking._id, bookingStatus: BookingStatus.CONFIRMED, otpVerified: { $ne: true } },
      {
        $set: { otpVerified: true, bookingStatus: BookingStatus.ONGOING, boardedAt: new Date() },
        $unset: { rideOTPHash: 1, rideOTP: 1, rideOTPEncrypted: 1 }, // single-use code
      },
      { new: true },
    );
    if (!boarded) {
      throw new ApiError(409, 'Boarding could not be confirmed because this booking just changed. Refresh and try again.');
    }

    // Dispatch Notification
    await Notification.create({
      userId: booking.passengerId,
      title: 'Boarding Verified! 🚗',
      message: 'Your boarding code was successfully verified. Have a safe green trip!',
      type: 'BOOKING_UPDATE',
      isRead: false,
    });

    logger.info(`[RideExecutionService] Passenger boarded successfully for booking ${bookingId}`);
    return boarded;
  }

  /**
   * Driver Marks "On The Way" to Pickup Point (DRIVER_EN_ROUTE)
   */
  static async notifyDriverEnRoute(driverId: string, rideId: string): Promise<IRide> {
    await this.requireVerifiedDriver(driverId);

    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found or ownership invalid');
    }

    if (
      ride.rideStatus !== RideStatus.SCHEDULED &&
      ride.rideStatus !== RideStatus.UPCOMING &&
      ride.rideStatus !== RideStatus.DRIVER_EN_ROUTE
    ) {
      throw new ApiError(400, `Cannot mark en route for a ride in status '${ride.rideStatus}'.`);
    }

    ride.rideStatus = RideStatus.DRIVER_EN_ROUTE;
    await ride.save();

    const bookings = await Booking.find({
      rideId: ride._id,
      bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
    });

    for (const b of bookings) {
      await Notification.create({
        userId: b.passengerId,
        title: 'Driver On The Way! 🚗',
        message: `Your driver is en route to pick you up at ${ride.source.address}.`,
        type: 'RIDE_UPDATE',
        data: { rideId: ride._id.toString(), type: 'DRIVER_EN_ROUTE' },
        isRead: false,
      });
    }

    const io = getIO();
    if (io) {
      io.to(`ride:${rideId}`).emit('ride_status_updated', {
        rideId,
        status: RideStatus.DRIVER_EN_ROUTE,
        message: 'Driver is on the way to pickup location.',
      });
      for (const b of bookings) {
        io.to(`user:${b.passengerId.toString()}`).emit('ride_status_updated', {
          rideId,
          status: RideStatus.DRIVER_EN_ROUTE,
          message: 'Driver is on the way to pickup location.',
        });
      }
    }

    logger.info(`[RideExecutionService] Driver marked en-route for ride ${rideId}`);
    return ride;
  }

  /**
   * Driver Starts Ride
   */
  static async startRide(driverId: string, rideId: string): Promise<IRide> {
    await this.requireVerifiedDriver(driverId);

    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found or ownership invalid');
    }

    const validStartStatuses = [
      RideStatus.SCHEDULED,
      RideStatus.UPCOMING,
      RideStatus.DRIVER_EN_ROUTE,
      RideStatus.DRIVER_ARRIVED,
    ];
    if (!validStartStatuses.includes(ride.rideStatus)) {
      throw new ApiError(400, `Cannot start ride in status '${ride.rideStatus}'. Must be scheduled or arrived.`);
    }

    // A trip that already started (driver arrived at a later pickup, then continues) resumes;
    // the departure window only applies to the first start, so it can never expire a trip in progress.
    const resuming = Boolean(ride.startedAt);
    if (!resuming) {
      const now = Date.now();
      const depTime = ride.departureTime.getTime();
      const earlyLimit = depTime - BOARDING_CONFIG.RIDE_START_WINDOW_EARLY_MINUTES * 60 * 1000;
      const lateLimit = depTime + BOARDING_CONFIG.RIDE_START_WINDOW_LATE_MINUTES * 60 * 1000;

      if (now < earlyLimit) {
        throw new ApiError(400, `Too early to start ride. Departure window opens ${BOARDING_CONFIG.RIDE_START_WINDOW_EARLY_MINUTES} minutes before scheduled departure.`);
      }
      if (now > lateLimit) {
        ride.rideStatus = RideStatus.EXPIRED;
        await ride.save();
        throw new ApiError(400, 'Ride departure window has expired.');
      }
      ride.startedAt = new Date();
    }

    ride.rideStatus = RideStatus.ONGOING;
    await ride.save();

    // Starting the trip boards nobody. A passenger is on board only once the driver verifies
    // their boarding code; anyone still CONFIRMED can board at a later pickup and is marked
    // NO_SHOW (no points) if the ride completes before that.
    const bookings = await Booking.find({ rideId: ride._id, bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] } });
    if (!resuming) {
      for (const b of bookings) {
        const boarded = b.bookingStatus === BookingStatus.ONGOING && b.otpVerified === true;
        await Notification.create({
          userId: b.passengerId,
          title: boarded ? 'Ride Started! 🛣️' : 'Your driver has started the trip',
          message: boarded
            ? `Your ride from ${ride.source.address} to ${ride.destination.address} is now ongoing.`
            : 'Show your 6-digit boarding code when the driver reaches your pickup. You are not on board until the driver verifies it.',
          type: 'RIDE_UPDATE',
          isRead: false,
        });
      }
    }

    const io = getIO();
    if (io) {
      io.to(`ride:${rideId}`).emit('ride_status_updated', {
        rideId,
        status: RideStatus.ONGOING,
        message: 'Ride has started and is now ongoing.',
      });
      for (const b of bookings) {
        io.to(`user:${b.passengerId.toString()}`).emit('ride_status_updated', {
          rideId,
          status: RideStatus.ONGOING,
          message: 'Ride has started and is now ongoing.',
        });
      }
    }

    logger.info(`[RideExecutionService] Driver started ride ${rideId}`);
    return ride;
  }

  /**
   * Driver Marks Arrival at Pickup Landmark ("I Have Arrived")
   */
  static async notifyDriverArrival(driverId: string, rideId: string, landmark?: string): Promise<IRide> {
    await this.requireVerifiedDriver(driverId);

    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found or ownership invalid');
    }

    const validArrivalStatuses = [
      RideStatus.SCHEDULED,
      RideStatus.UPCOMING,
      RideStatus.DRIVER_EN_ROUTE,
      RideStatus.ONGOING,
    ];
    if (!validArrivalStatuses.includes(ride.rideStatus)) {
      throw new ApiError(400, `Cannot mark arrival for a ride in status '${ride.rideStatus}'.`);
    }

    ride.isArrived = true;
    ride.arrivedAt = new Date();
    ride.rideStatus = RideStatus.DRIVER_ARRIVED;
    await ride.save();

    // Dispatch notification to all confirmed/active passengers
    const bookings = await Booking.find({
      rideId: ride._id,
      bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
    });

    const landmarkText = landmark ? ` near ${landmark.trim()}` : '';
    for (const b of bookings) {
      await Notification.create({
        userId: b.passengerId,
        title: 'Driver Has Arrived! 📍',
        message: `Your driver has arrived at the pickup point${landmarkText}. Please proceed to board.`,
        type: 'RIDE_UPDATE',
        data: { rideId: ride._id.toString(), type: 'DRIVER_ARRIVED' },
        isRead: false,
      });
    }

    const io = getIO();
    if (io) {
      io.to(`ride:${rideId}`).emit('ride_status_updated', {
        rideId,
        status: RideStatus.DRIVER_ARRIVED,
        landmark: landmark || '',
        message: 'Driver has arrived at the pickup location.',
      });
      for (const b of bookings) {
        io.to(`user:${b.passengerId.toString()}`).emit('ride_status_updated', {
          rideId,
          status: RideStatus.DRIVER_ARRIVED,
          landmark: landmark || '',
          message: 'Driver has arrived at the pickup location.',
        });
      }
    }

    logger.info(`[RideExecutionService] Driver marked arrival for ride ${rideId}`);
    return ride;
  }

  private static async withTransaction<T>(work: (session?: mongoose.ClientSession) => Promise<T>): Promise<T> {
    const supportsTx = await checkTransactionSupport();
    if (!supportsTx) {
      if (env.NODE_ENV !== 'development') {
        logger.error('[RideExecutionService] Database transaction unavailable. Operation failed closed.');
        throw new ApiError(503, 'Database transactions are currently unavailable. Multi-document operations require replica set transactions.');
      }
      return await work(undefined);
    }

    const session = await mongoose.startSession();
    try {
      // Concurrent completions touching the same documents (e.g. a user's balance) raise
      // TransientTransactionError write conflicts; the whole unit of work is safe to retry.
      for (let attempt = 1; ; attempt++) {
        try {
          session.startTransaction();
          const result = await work(session);
          await session.commitTransaction();
          return result;
        } catch (err: any) {
          if (session.inTransaction()) {
            try { await session.abortTransaction(); } catch (_) {}
          }
          const transient = typeof err?.hasErrorLabel === 'function' && err.hasErrorLabel('TransientTransactionError');
          if (!transient || attempt >= 5) throw err;
          await new Promise((r) => setTimeout(r, 25 * attempt + Math.floor(Math.random() * 25)));
        }
      }
    } catch (error: any) {
      if (session.inTransaction()) {
        try { await session.abortTransaction(); } catch (_) {}
      }
      if (error.code === 20 || error.code === 263 || (error.errmsg && error.errmsg.includes('Transaction numbers are only allowed'))) {
        if (env.NODE_ENV !== 'development') {
          logger.error('[RideExecutionService] Replica set transaction error. Operation failed closed.');
          throw new ApiError(503, 'Database transactions are currently unavailable. Multi-document operations require replica set transactions.');
        }
        logger.warn('[RideExecutionService] Replica set transaction unavailable at runtime, falling back to direct execution');
        return await work(undefined);
      }
      throw error;
    } finally {
      session.endSession();
    }
  }

  static async completeRide(driverId: string, rideId: string): Promise<{ ride: IRide; completedBookingsCount: number; noShowCount: number }> {
    await this.requireVerifiedDriver(driverId);

    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    const result = await this.withTransaction(async (session) => {
      const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false }).session(session || null);
      if (!ride) {
        throw new ApiError(404, 'Ride not found');
      }

      if (
        ride.rideStatus !== RideStatus.ONGOING &&
        ride.rideStatus !== RideStatus.ACTIVE &&
        ride.rideStatus !== RideStatus.DRIVER_ARRIVED
      ) {
        throw new ApiError(400, `Cannot complete ride in status '${ride.rideStatus}'. Must be ongoing or arrived.`);
      }

      // 1. Transition Ride Status to COMPLETED
      ride.rideStatus = RideStatus.COMPLETED;
      ride.arrivalTime = new Date();
      await ride.save(session ? { session } : {});

      // 2. Fetch linked bookings
      const bookings = await Booking.find({ rideId: ride._id }).session(session || null);
      let completedBookingsCount = 0;

      const rideDistanceKm = this.rideDistanceKm(ride);

      let noShowCount = 0;
      for (const booking of bookings) {
        // Only a passenger whose boarding code the driver verified is on board. (Older builds moved
        // everyone to ONGOING at start without a code; those bookings are not treated as boarded.)
        const boarded = booking.otpVerified === true && booking.bookingStatus === BookingStatus.ONGOING;
        if (boarded) {
          booking.bookingStatus = BookingStatus.COMPLETED;
          booking.completedTime = new Date();
          await booking.save(session ? { session } : {});
          completedBookingsCount++;

          const distanceKm = await this.passengerDistanceKm(booking, ride, session);
          // Award Passenger Green Points
          const passengerPoints = SUSTAINABILITY_CONFIG.PASSENGER_BASE_POINTS + Math.round(distanceKm * SUSTAINABILITY_CONFIG.POINTS_PER_KM);
          await this.awardGreenPoints(booking.passengerId, ride._id, passengerPoints, session);

          // Calculate Passenger Carbon Saving based on avoided individual commute
          const co2Saved = SUSTAINABILITY_CONFIG.AVOIDED_COMMUTE_EMISSION_FACTOR_KG_CO2_PER_KM * distanceKm * Math.max(1, booking.seatsBooked);
          try {
            await CarbonSaving.create([{
              userId: booking.passengerId,
              rideId: ride._id,
              carbonSaved: Number(co2Saved.toFixed(3)),
              fuelSaved: Number((distanceKm * SUSTAINABILITY_CONFIG.FUEL_SAVED_LITERS_PER_KM).toFixed(2)),
              treesEquivalent: Number((co2Saved / SUSTAINABILITY_CONFIG.TREE_ANNUAL_SEQUESTRATION_KG_CO2).toFixed(3)),
            }], session ? { session } : {});
          } catch (e: any) {
            if (e.code !== 11000) throw e;
          }

          // Notification to Passenger
          await Notification.create([{
            userId: booking.passengerId,
            title: 'Ride Completed! 🎉',
            message: `You completed your trip! You earned +${passengerPoints} Green Points and saved ${co2Saved.toFixed(2)} kg CO₂e. Please rate your driver!`,
            type: 'RIDE_UPDATE',
            isRead: false,
          }], session ? { session } : {});

        } else if (booking.bookingStatus === BookingStatus.CONFIRMED || booking.bookingStatus === BookingStatus.ONGOING) {
          booking.bookingStatus = BookingStatus.NO_SHOW;
          await booking.save(session ? { session } : {});
          noShowCount++;
          await Notification.create([{
            userId: booking.passengerId,
            title: 'Trip closed: you were not marked on board',
            message: 'The driver completed this ride without verifying your boarding code, so no Green Points or carbon savings were recorded for you.',
            type: 'RIDE_UPDATE',
            isRead: false,
          }], session ? { session } : {});
        }
      }

      // 3. Award Driver Green Points — only for a ride that actually carried a verified passenger.
      if (completedBookingsCount > 0) {
        const driverPoints = SUSTAINABILITY_CONFIG.DRIVER_BASE_POINTS + Math.round(rideDistanceKm * SUSTAINABILITY_CONFIG.POINTS_PER_KM * completedBookingsCount);
        await this.awardGreenPoints(ride.driverId, ride._id, driverPoints, session);
      }

      logger.info(`[RideExecutionService] Completed ride ${rideId}: ${completedBookingsCount} boarded, ${noShowCount} not boarded.`);

      const passengerIds = bookings.map((b) => b.passengerId.toString());
      return { ride, completedBookingsCount, noShowCount, passengerIds };
    });

    // Side effects run only after a successful commit (the work callback may be retried).
    const io = getIO();
    if (io) {
      const payload = { rideId, status: RideStatus.COMPLETED, message: 'Ride has been completed safely.' };
      io.to(`ride:${rideId}`).emit('ride_status_updated', payload);
      for (const pid of result.passengerIds) {
        io.to(`user:${pid}`).emit('ride_status_updated', { ...payload });
      }
    }
    await endLiveSessionForRide(rideId, 'ride_completed');

    return { ride: result.ride, completedBookingsCount: result.completedBookingsCount, noShowCount: result.noShowCount };
  }

  /**
   * Passenger Cancels Booking with Exactly-Once Seat Restoration & Atomic Transaction
   */
  static async cancelPassengerBooking(passengerId: string, bookingId: string, cancellationReason?: string): Promise<IBooking> {
    if (!mongoose.isValidObjectId(bookingId)) {
      throw new ApiError(400, 'Invalid booking ID');
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new ApiError(404, 'Booking not found');
    }

    if (booking.passengerId.toString() !== passengerId.toString()) {
      throw new ApiError(403, 'You are not authorized to cancel this booking');
    }

    const ride = await Ride.findById(booking.rideId);
    if (!ride) {
      throw new ApiError(404, 'Associated ride not found');
    }

    if (ride.rideStatus === RideStatus.ONGOING || ride.rideStatus === RideStatus.ACTIVE || ride.rideStatus === RideStatus.COMPLETED) {
      throw new ApiError(400, `Cannot cancel booking after ride has already ${ride.rideStatus === RideStatus.COMPLETED ? 'completed' : 'started'}.`);
    }

    // M6: a live (Ride now) booking departs "now", so the 15-minute cutoff would make it impossible to
    // cancel; it may be cancelled until the passenger boards, and the seat is offered again.
    const liveRequest = booking.rideRequestId
      ? await RideRequest.findOne({ _id: booking.rideRequestId, mode: 'live' }).select('_id').lean()
      : null;
    const isLiveBooking = Boolean(liveRequest) && !booking.otpVerified;

    // Cutoff Check: Must cancel at least 15 minutes before departure
    const now = Date.now();
    const cutoffTime = ride.departureTime.getTime() - BOARDING_CONFIG.PASSENGER_CANCELLATION_CUTOFF_MINUTES * 60 * 1000;
    if (!isLiveBooking && now > cutoffTime) {
      throw new ApiError(400, `Cancellation cutoff period of ${BOARDING_CONFIG.PASSENGER_CANCELLATION_CUTOFF_MINUTES} minutes before departure has passed.`);
    }

    const result = await this.withTransaction(async (session) => {
      // 1. Atomic conditional status update from CONFIRMED -> CANCELLED inside session
      const updatedBooking = await Booking.findOneAndUpdate(
        { _id: bookingId, passengerId, bookingStatus: BookingStatus.CONFIRMED },
        { $set: { bookingStatus: BookingStatus.CANCELLED, cancellationReason: cancellationReason || 'Cancelled by passenger' } },
        { new: true, session: session || null }
      );

      if (!updatedBooking) {
        throw new ApiError(400, 'Booking is already cancelled or ineligible for cancellation');
      }

      // 2. Exactly-Once Seat Restoration inside session
      await Ride.updateOne(
        { _id: ride._id, bookedSeats: { $gte: updatedBooking.seatsBooked } },
        { $inc: { bookedSeats: -updatedBooking.seatsBooked } },
        session ? { session } : {}
      );

      // M6: the live session that took this booking offers the seat again.
      if (isLiveBooking) {
        await CommuteSession.updateOne(
          { rideId: ride._id, status: 'online', seatsBooked: { $gte: updatedBooking.seatsBooked } },
          { $inc: { seatsBooked: -updatedBooking.seatsBooked, version: 1 } },
          session ? { session } : {}
        );
      }

      // 3. Linked Request update inside session
      if (updatedBooking.rideRequestId) {
        await RideRequest.updateOne(
          { _id: updatedBooking.rideRequestId, requestStatus: RequestStatus.ACCEPTED },
          { $set: { requestStatus: RequestStatus.CANCELLED } },
          session ? { session } : {}
        );
      }

      // 4. Dispatch Notifications inside session
      const notice: PersonalNotice = {
        userId: updatedBooking.driverId,
        type: 'BOOKING_UPDATE',
        title: 'Booking Cancelled',
        message: `A passenger has cancelled their booking for your ride on ${formatIndiaDateTime(ride.departureTime)}.`,
        actionUrl: '/driver/manage',
      };
      await Notification.create([{ ...notice, isRead: false }], session ? { session } : {});

      logger.info(`[RideExecutionService] Passenger cancelled booking ${bookingId}, restored ${updatedBooking.seatsBooked} seats.`);
      return { booking: updatedBooking, notice };
    });

    // Side effects run only after a successful commit (the work callback may be retried).
    // The passenger is no longer on this ride, so their open apps stop receiving the driver's position.
    emitSafely((io) => io.in(`user:${passengerId.toString()}`).socketsLeave(`ride:${ride._id.toString()}`));
    sendNotice(result.notice);

    return result.booking;
  }

  /**
   * Driver Cancels Ride with Concurrency & Transaction Integrity
   */
  static async cancelDriverRide(driverId: string, rideId: string, cancellationReason?: string): Promise<IRide> {
    await this.requireVerifiedDriver(driverId);

    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts) {
      attempts++;
      try {
        // `notices` is null when the ride was already cancelled: then nobody is told again.
        const result = await this.withTransaction(async (session): Promise<{ ride: IRide; notices: PersonalNotice[] | null }> => {
          const ride = await Ride.findOne({ _id: rideId, driverId, isDeleted: false }).session(session || null);
          if (!ride) {
            const check = await Ride.findOne({ _id: rideId, driverId }).session(session || null);
            if (check && check.rideStatus === RideStatus.CANCELLED) {
              return { ride: check, notices: null };
            }
            throw new ApiError(404, 'Ride not found');
          }

          if (ride.rideStatus === RideStatus.COMPLETED) {
            throw new ApiError(400, 'Cannot cancel a completed ride');
          }
          if (ride.rideStatus === RideStatus.CANCELLED) {
            return { ride, notices: null };
          }

          ride.rideStatus = RideStatus.CANCELLED;
          ride.bookedSeats = 0;
          await ride.save(session ? { session } : {});

          const activeBookings = await Booking.find({
            rideId: ride._id,
            bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING] },
          }).session(session || null);

          const when = formatIndiaDateTime(ride.departureTime);
          const notices = new Map<string, PersonalNotice>(); // one per person

          for (const b of activeBookings) {
            b.bookingStatus = BookingStatus.CANCELLED;
            b.cancellationReason = cancellationReason || 'Cancelled by driver';
            await b.save(session ? { session } : {});

            if (b.rideRequestId) {
              await RideRequest.updateOne(
                { _id: b.rideRequestId },
                { $set: { requestStatus: RequestStatus.CANCELLED } },
                session ? { session } : {}
              );
            }

            notices.set(b.passengerId.toString(), {
              userId: b.passengerId,
              type: 'RIDE_UPDATE',
              title: 'Ride Cancelled by Driver ⚠️',
              message: `Your ride scheduled for ${when} was cancelled by the driver.`,
              actionUrl: '/student/bookings',
            });
          }

          // Students still waiting for this driver's answer will not get one: close their requests too.
          const waiting = await RideRequest.find({ rideId: ride._id, requestStatus: RequestStatus.PENDING })
            .select('passengerId')
            .session(session || null);
          await RideRequest.updateMany(
            { _id: { $in: waiting.map((r) => r._id) }, requestStatus: RequestStatus.PENDING },
            { $set: { requestStatus: RequestStatus.CANCELLED } },
            session ? { session } : {}
          );
          for (const r of waiting) {
            if (notices.has(r.passengerId.toString())) continue;
            notices.set(r.passengerId.toString(), {
              userId: r.passengerId,
              type: 'RIDE_REQUEST_CANCELLED',
              title: 'Ride cancelled by the driver',
              message: `The driver cancelled the ride you asked to join (${when}). You can search for another ride.`,
              actionUrl: '/student/bookings',
            });
          }

          for (const notice of notices.values()) {
            await Notification.create([{ ...notice, isRead: false }], session ? { session } : {});
          }

          logger.info(`[RideExecutionService] Driver cancelled ride ${rideId}`);
          return { ride, notices: [...notices.values()] };
        });

        // Side effects run only after a successful commit (the work callback may be retried).
        if (result.notices) {
          // The ride room only: the people told below would otherwise see two pop-ups.
          emitSafely((io) => {
            io.to(`ride:${rideId}`).emit('ride_status_updated', {
              rideId,
              status: RideStatus.CANCELLED,
              message: 'The driver cancelled this ride.',
            });
          });
          result.notices.forEach(sendNotice);
        }
        await endLiveSessionForRide(rideId, 'ride_cancelled');
        return result.ride;
      } catch (error: any) {
        if (error instanceof ApiError && error.statusCode === 503) {
          throw error;
        }
        const isWriteConflict = error?.message?.includes('Write conflict') || error?.hasErrorLabel?.('TransientTransactionError');
        if (isWriteConflict && attempts < maxAttempts) {
          await new Promise((r) => setTimeout(r, 50 * attempts));
          continue;
        }
        const check = await Ride.findById(rideId);
        if (check && check.rideStatus === RideStatus.CANCELLED) {
          return check;
        }
        throw error;
      }
    }
    throw new ApiError(500, 'Failed to cancel ride due to concurrent updates.');
  }

  /**
   * Submit Passenger -> Driver Rating & Review
   */
  static async submitRating(passengerId: string, bookingId: string, rating: number, comment?: string, tags?: string[]): Promise<any> {
    if (!mongoose.isValidObjectId(bookingId)) {
      throw new ApiError(400, 'Invalid booking ID');
    }
    if (!rating || typeof rating !== 'number' || rating < 1 || rating > 5 || !Number.isInteger(rating)) {
      throw new ApiError(400, 'Rating must be an integer between 1 and 5 stars');
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      throw new ApiError(404, 'Booking not found');
    }

    if (booking.passengerId.toString() !== passengerId.toString()) {
      throw new ApiError(403, 'You are not authorized to rate this booking');
    }

    if (booking.bookingStatus !== BookingStatus.COMPLETED) {
      throw new ApiError(400, 'Ratings can only be submitted for completed rides');
    }

    // Single Review per booking guaranteed by unique compound index { rideId: 1, passengerId: 1 }
    const existing = await RatingReview.findOne({ rideId: booking.rideId, passengerId });
    if (existing) {
      throw new ApiError(400, 'You have already submitted a rating for this ride');
    }

    const reviewDoc = await RatingReview.create({
      rideId: booking.rideId,
      driverId: booking.driverId,
      driverProfileId: booking.driverProfileId,
      passengerId,
      rating,
      review: (comment || '').trim().slice(0, 500),
      tags: tags || [],
    });

    // Update Driver Profile Aggregate Rating safely
    if (booking.driverProfileId) {
      const stats = await RatingReview.aggregate([
        { $match: { driverProfileId: booking.driverProfileId } },
        { $group: { _id: null, avgRating: { $avg: '$rating' }, totalCount: { $sum: 1 } } }
      ]);
      if (stats.length > 0) {
        await DriverProfile.updateOne(
          { _id: booking.driverProfileId },
          { $set: { averageRating: Number(stats[0].avgRating.toFixed(2)), totalRatings: stats[0].totalCount } }
        );
      }
    }

    logger.info(`[RideExecutionService] Rating ${rating} submitted for booking ${bookingId}`);
    return reviewDoc;
  }

  /**
   * Get User Green Points Balance & History
   */
  static async getMyGreenPoints(userId: string) {
    const latest = await GreenPoints.findOne({ userId }).sort({ createdAt: -1 });
    const balanceDoc = await GreenPointsBalance.findOne({ userId });
    const history = await GreenPoints.find({ userId }).sort({ createdAt: -1 }).limit(50);
    return {
      currentBalance: balanceDoc ? balanceDoc.balance : latest ? latest.currentBalance : 0,
      totalEarned: history.reduce((acc, h) => acc + h.earnedPoints, 0),
      history,
    };
  }

  /**
   * Get User Carbon Savings Stats
   */
  static async getMyCarbonSavings(userId: string) {
    const records = await CarbonSaving.find({ userId });
    const totalCarbonSavedKg = records.reduce((acc, r) => acc + r.carbonSaved, 0);
    const totalFuelSavedLiters = records.reduce((acc, r) => acc + r.fuelSaved, 0);
    const totalTreesEquivalent = records.reduce((acc, r) => acc + r.treesEquivalent, 0);

    return {
      totalCarbonSavedKg: Number(totalCarbonSavedKg.toFixed(2)),
      totalFuelSavedLiters: Number(totalFuelSavedLiters.toFixed(2)),
      totalTreesEquivalent: Number(totalTreesEquivalent.toFixed(2)),
      recordsCount: records.length,
      history: records,
    };
  }
}
