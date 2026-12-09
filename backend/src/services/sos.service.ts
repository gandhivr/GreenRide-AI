import mongoose from 'mongoose';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { SOS, ISOS, EmergencyStatus, ActorRole } from '../models/sos.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { User, UserRole, AccountStatus, IUser, AdminRole } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Notification, NotificationPriority } from '../models/notification.model.js';
import { isAccountActive, canOfferRides } from './accessPolicy.service.js';
import { EmailService } from './email.service.js';
import { SOS_CONFIG, sosEnabled, SOS_REMOVED_MESSAGE } from '../config/sos.js';
import { BOARDING_CONFIG } from '../config/boarding.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { TriggerSOSInput } from '../validations/sos.validation.js';

/** Second line of defence behind the route switch: nothing can raise an SOS while it is off. */
function assertSosEnabled(): void {
  if (!sosEnabled()) throw ApiError.withCode(410, SOS_REMOVED_MESSAGE, 'SOS_REMOVED');
}

export interface SOSResult {
  incident: ISOS;
  isDuplicate: boolean;
  smsStatus: string;
}

/** Five attempts in all (backoff 1, 2, 4, 8 min), then "could not be sent". */
const ALERT_EMAIL_MAX_ATTEMPTS = 5;
/**
 * A 'sending' claim older than this has no attempt behind it any more (the process stopped
 * mid-send, or the result could not be written). The slowest provider gives up after 40 s (SMTP).
 */
const ALERT_EMAIL_STALE_SENDING_MS = 2 * 60_000;
/**
 * An alert whose email stage is still unrecorded this long after it was raised will not be recorded
 * by its own alert step any more (that step could not store its delivery evidence), so the retry job
 * sends its first attempt. Only alerts raised within the last day: older unanswered ones are left
 * alone instead of being emailed in a burst.
 */
const ALERT_EMAIL_UNRECORDED_AFTER_MS = ALERT_EMAIL_STALE_SENDING_MS;
const ALERT_EMAIL_UNRECORDED_MAX_AGE_MS = 24 * 60 * 60_000;

export class SosService {
  /**
   * Authoritative Emergency SOS Trigger
   * Validates actor + ride, enforces 60m pre-ride window to +120m departure window,
   * handles E11000 concurrency, and isolates secondary notification failures so
   * emergency records are NEVER lost.
   */
  static async triggerSOS(user: IUser, rideId: string, input: TriggerSOSInput): Promise<SOSResult> {
    assertSosEnabled();
    // 1. Account Active & Verified Check
    if (!isAccountActive(user)) {
      throw new ApiError(403, `Account is ${user.accountStatus}. Active account is required to trigger SOS.`);
    }

    if (!mongoose.isValidObjectId(rideId)) {
      throw new ApiError(400, 'Invalid ride ID');
    }

    // 2. Fetch Ride & Check Existence
    const ride = await Ride.findOne({ _id: rideId, isDeleted: false });
    if (!ride) {
      throw new ApiError(404, 'Ride not found');
    }

    // 3. Reject Terminal / Ineligible Ride Statuses
    const terminalStatuses: RideStatus[] = [RideStatus.CANCELLED, RideStatus.COMPLETED, RideStatus.EXPIRED];
    if (terminalStatuses.includes(ride.rideStatus)) {
      throw new ApiError(400, `Cannot trigger SOS for a ride in status '${ride.rideStatus}'`);
    }

    // 4. Server-Side Pre-Ride Time Window
    // Scheduled/upcoming rides can only trigger SOS within [departureTime - 60m, departureTime + 120m]
    const isPreRide = ride.rideStatus === RideStatus.SCHEDULED || ride.rideStatus === RideStatus.UPCOMING;
    if (isPreRide) {
      const now = Date.now();
      const preRideEarliestTime = ride.departureTime.getTime() - SOS_CONFIG.SOS_PRE_RIDE_WINDOW_MINUTES * 60 * 1000;
      const preRideLatestTime = ride.departureTime.getTime() + BOARDING_CONFIG.RIDE_START_WINDOW_LATE_MINUTES * 60 * 1000;
      if (now < preRideEarliestTime) {
        throw new ApiError(
          400,
          `Too early to trigger active-ride SOS. Emergency window opens ${SOS_CONFIG.SOS_PRE_RIDE_WINDOW_MINUTES} minutes prior to departure.`
        );
      }
      if (now > preRideLatestTime) {
        throw new ApiError(
          400,
          `Ride departure window has expired (${BOARDING_CONFIG.RIDE_START_WINDOW_LATE_MINUTES} minutes past scheduled departure). Cannot trigger active-ride SOS.`
        );
      }
    }

    // 5. Derive Actor Role Authoritatively on Backend
    let actorRole: ActorRole;
    const isOwningDriver = ride.driverId.toString() === user._id.toString();

    if (isOwningDriver) {
      // Driver must have a verified DriverProfile
      const profile = await DriverProfile.findOne({ userId: user._id });
      if (!profile || profile.verificationStatus !== VerificationLifecycleStatus.VERIFIED || !canOfferRides(user, profile.verificationStatus)) {
        throw new ApiError(403, 'Verified driver profile is required to trigger driver SOS on this ride');
      }
      actorRole = 'driver';
    } else {
      // Passenger: must hold a confirmed or ongoing booking for this ride
      const booking = await Booking.findOne({ rideId: ride._id, passengerId: user._id });
      if (!booking) {
        throw new ApiError(403, 'You do not have a booking for this ride');
      }
      const eligibleBookingStatuses: BookingStatus[] = [BookingStatus.CONFIRMED, BookingStatus.ONGOING];
      if (!eligibleBookingStatuses.includes(booking.bookingStatus)) {
        throw new ApiError(403, `Cannot trigger SOS with booking in status '${booking.bookingStatus}'`);
      }
      actorRole = 'passenger';
    }

    // 6. Fast Lookup for Existing Active Incident
    const activeFilter = {
      rideId: ride._id,
      userId: user._id,
      emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] },
    };

    const existingActive = await SOS.findOne(activeFilter);
    if (existingActive) {
      return {
        incident: existingActive,
        isDuplicate: true,
        smsStatus: 'SMS PROVIDER NOT CONFIGURED',
      };
    }

    // 7. Format Location Snapshot (if coordinates provided)
    let currentLocation: any = undefined;
    if (input.latitude !== undefined && input.longitude !== undefined) {
      currentLocation = {
        address: input.address || (actorRole === 'driver' ? ride.source.address : 'Emergency GPS Location'),
        location: {
          type: 'Point',
          coordinates: [input.longitude, input.latitude], // GeoJSON order: [lng, lat]
        },
      };
    }

    // 8. Atomic Insert with Concurrency E11000 Protection
    let incident: ISOS;
    try {
      incident = await SOS.create({
        userId: user._id,
        rideId: ride._id,
        actorRole,
        emergencyType: input.emergencyType || 'other',
        currentLocation,
        accuracyMeters: input.accuracyMeters,
        emergencyMessage: input.message || 'EMERGENCY: Immediate assistance required!',
        emergencyStatus: EmergencyStatus.TRIGGERED,
      });
    } catch (err: any) {
      // Catch MongoDB duplicate key error from partial unique index
      if (err.code === 11000 || (err.name === 'MongoServerError' && err.code === 11000)) {
        const concurrentActive = await SOS.findOne(activeFilter);
        if (concurrentActive) {
          return {
            incident: concurrentActive,
            isDuplicate: true,
            smsStatus: 'SMS PROVIDER NOT CONFIGURED',
          };
        }
      }
      throw err;
    }

    logger.info(`[SosService] Emergency SOS triggered successfully! Incident ID: ${incident._id} by ${actorRole} ${user._id}`);

    incident = await SosService.alertResponders(
      user,
      actorRole,
      incident,
      `on ride from ${ride.source.address} to ${ride.destination.address}`,
      ride._id.toString()
    );

    return {
      incident,
      isDuplicate: false,
      smsStatus: 'SMS PROVIDER NOT CONFIGURED',
    };
  }

  /**
   * Emergency SOS with no ride attached (e.g. a student on campus or walking to a pickup).
   * Any active student or driver may raise it. At most one active standalone alert per user;
   * repeat taps return the existing incident. Alerts go out exactly like ride SOS.
   */
  static async triggerStandaloneSOS(user: IUser, input: TriggerSOSInput): Promise<SOSResult> {
    assertSosEnabled();
    if (!isAccountActive(user)) {
      throw new ApiError(403, `Account is ${user.accountStatus}. Active account is required to trigger SOS.`);
    }
    if (user.role === UserRole.ADMIN) {
      throw new ApiError(403, 'Admins cannot raise a personal SOS from the safety console');
    }

    const actorRole: ActorRole = user.role === UserRole.DRIVER ? 'driver' : 'passenger';
    const activeFilter = {
      rideId: null,
      userId: user._id,
      emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] },
    };

    const existingActive = await SOS.findOne(activeFilter);
    if (existingActive) {
      return { incident: existingActive, isDuplicate: true, smsStatus: 'SMS PROVIDER NOT CONFIGURED' };
    }

    let currentLocation: any = undefined;
    if (input.latitude !== undefined && input.longitude !== undefined) {
      currentLocation = {
        address: input.address || 'Emergency GPS Location',
        location: { type: 'Point', coordinates: [input.longitude, input.latitude] },
      };
    }

    let incident: ISOS;
    try {
      incident = await SOS.create({
        userId: user._id,
        actorRole,
        emergencyType: input.emergencyType || 'other',
        currentLocation,
        accuracyMeters: input.accuracyMeters,
        emergencyMessage: input.message || 'EMERGENCY: Immediate assistance required!',
        emergencyStatus: EmergencyStatus.TRIGGERED,
      });
    } catch (err: any) {
      // The partial unique index on (rideId, userId) also covers rideId = null, so a
      // concurrent double tap lands here; return the incident the other request created.
      if (err.code === 11000) {
        const concurrentActive = await SOS.findOne(activeFilter);
        if (concurrentActive) {
          return { incident: concurrentActive, isDuplicate: true, smsStatus: 'SMS PROVIDER NOT CONFIGURED' };
        }
      }
      throw err;
    }

    logger.info(`[SosService] Standalone SOS triggered. Incident ID: ${incident._id} by ${actorRole} ${user._id}`);

    const where = currentLocation ? 'with a GPS location (no ride attached)' : 'with no ride and no GPS location';
    incident = await SosService.alertResponders(user, actorRole, incident, where, null);

    return { incident, isDuplicate: false, smsStatus: 'SMS PROVIDER NOT CONFIGURED' };
  }

  /**
   * Secondary alerts for a newly created incident (M4). Each step is isolated so a failure never
   * loses the emergency record, and each records its own evidence on the incident:
   *  - in-app alerts to Safety Operators and System Admins only (the roles that handle SOS);
   *  - a live push to those of them who have the app open (counted);
   *  - the alert email's real outcome (accepted / simulated / failed -> retried / not configured).
   */
  private static async alertResponders(
    user: IUser,
    actorRole: ActorRole,
    incident: ISOS,
    context: string,
    rideId: string | null
  ): Promise<ISOS> {
    const now = new Date();
    const delivery: any = {
      staffNotified: { count: 0, at: now },
      liveDelivered: { count: 0, at: now },
      email: { status: 'not_configured', attempts: 0 },
    };

    let staff: { _id: mongoose.Types.ObjectId }[] = [];
    try {
      staff = await User.find({
        role: UserRole.ADMIN,
        accountStatus: AccountStatus.ACTIVE,
        adminRole: { $in: [AdminRole.SAFETY_OPERATOR, AdminRole.SYSTEM_ADMIN] },
      }).select('_id');
    } catch (err: any) {
      logger.warn(`[SosService] could not list safety staff: ${err.message}`);
    }
    for (const admin of staff) {
      try {
        await Notification.create({
          userId: admin._id,
          title: '🚨 Open SOS alert',
          message: `SOS raised by ${user.fullName} (${actorRole}) ${context}. Open the SOS page to acknowledge it.`,
          type: 'ADMIN_SOS_ALERT',
          priority: NotificationPriority.URGENT,
          isRead: false,
        });
        delivery.staffNotified.count += 1;
      } catch (err: any) {
        logger.warn(`[SosService] staff notification failed: ${err.message}`);
      }
    }

    try {
      const { getIO } = await import('../socket.js');
      const io = getIO();
      if (io) {
        for (const admin of staff) {
          const room = `user:${admin._id}`;
          const sockets = await io.in(room).fetchSockets();
          if (sockets.length) {
            io.to(room).emit('sos_alert', {
              incidentId: incident._id.toString(),
              actorRole,
              emergencyType: incident.emergencyType,
              createdAt: incident.createdAt,
            });
            delivery.liveDelivered.count += 1;
          }
        }
      }
    } catch (err: any) {
      logger.warn(`[SosService] live push failed: ${err.message}`);
    }

    // Email only to an address the operators configured; no fallback address. It is sent in the
    // background (review #25): the reporter's confirmation never waits on a mail provider.
    const adminEmail = (process.env.ADMIN_ALERT_EMAIL || '').trim();
    if (!adminEmail) {
      logger.warn('[SosService] ADMIN_ALERT_EMAIL is not set; SOS alert email not configured (in-app alerts still sent).');
    } else {
      delivery.email = { status: 'sending', attempts: 0, claimedAt: new Date() };
    }
    delivery.recordedAt = new Date();

    try {
      await Notification.create({
        userId: user._id,
        title: 'SOS alert recorded',
        message:
          delivery.staffNotified.count > 0
            ? `Sent to ${delivery.staffNotified.count} GreenRide safety staff. If you are in danger, call 112.`
            : 'Recorded, but no safety staff account can receive it yet. Call 112.',
        type: 'SOS_ALERT',
        priority: NotificationPriority.URGENT,
        isRead: false,
      });
    } catch (notifErr: any) {
      logger.warn(`[SosService] Non-critical user notification creation failed: ${notifErr.message}`);
    }

    logger.info('[SosService] SMS PROVIDER NOT CONFIGURED');
    let updated: ISOS | null = null;
    let emailClaimed = false;
    try {
      // The email stage is written only while nothing has recorded it: if this write comes so late
      // that the retry job already took the email over, that job's attempt is the only one.
      updated = await SOS.findOneAndUpdate(
        { _id: incident._id, 'delivery.email.status': null },
        { $set: { delivery }, $inc: { statusVersion: 1 } },
        { new: true }
      );
      emailClaimed = !!updated;
      if (!updated) {
        updated = await SOS.findByIdAndUpdate(
          incident._id,
          {
            $set: {
              'delivery.recordedAt': delivery.recordedAt,
              'delivery.staffNotified': delivery.staffNotified,
              'delivery.liveDelivered': delivery.liveDelivered,
            },
            $inc: { statusVersion: 1 },
          },
          { new: true }
        );
      }
    } catch (err: any) {
      logger.warn(`[SosService] could not record delivery evidence: ${err.message}`);
    }
    await SosService.emitStatus(updated);
    // The email is sent only once its 'sending' claim is stored, so its result always has a record
    // to land on. If the claim could not be stored, the retry job sends it later (unrecorded stage).
    if (adminEmail && emailClaimed) {
      void SosService.sendAlertEmail(String(incident._id), adminEmail, user.fullName, actorRole, rideId, incident.emergencyType, 1);
    }
    return updated || incident;
  }

  /** One alert-email attempt; records the provider's real answer and pushes it to the reporter. */
  private static async sendAlertEmail(
    incidentId: string,
    to: string,
    actorName: string,
    actorRole: string,
    rideId: string | null,
    emergencyType: string,
    attempt: number
  ): Promise<void> {
    try {
      const result: { status: 'simulated' | 'accepted' | 'failed'; messageId?: string; error?: string } = await EmailService.sendEmergencyAlert(
        to,
        actorName,
        actorRole,
        rideId,
        emergencyType
      ).catch((err: any) => ({ status: 'failed' as const, error: String(err?.message || err) }));
      const at = new Date();
      const email: any = { status: result.status, at, attempts: attempt };
      if (result.messageId) email.messageId = result.messageId;
      const failed = result.status === 'failed';
      if (failed) {
        email.lastError = result.error;
        if (attempt >= ALERT_EMAIL_MAX_ATTEMPTS) email.status = 'gave_up';
        else email.nextAttemptAt = new Date(Date.now() + 60_000 * 2 ** (attempt - 1));
      }
      // Review #23: write only over this attempt's own claim. If staff answered meanwhile ('stopped')
      // or a stale claim was reclaimed (attempts moved on), a failure changes nothing; an email the
      // provider really took is still recorded.
      const thisAttempt = { _id: incidentId, 'delivery.email.attempts': attempt - 1 };
      let updated = await SOS.findOneAndUpdate(
        failed
          ? { ...thisAttempt, 'delivery.email.status': 'sending', emergencyStatus: EmergencyStatus.TRIGGERED }
          : { ...thisAttempt, 'delivery.email.status': { $in: ['sending', 'stopped'] } },
        { $set: { 'delivery.email': email }, $inc: { statusVersion: 1 } },
        { new: true }
      );
      if (!updated && failed) {
        // Staff answered before this attempt was even recorded: no retry will run, so never say "retrying".
        updated = await SOS.findOneAndUpdate(
          { ...thisAttempt, 'delivery.email.status': 'sending' },
          { $set: { 'delivery.email': { status: 'stopped', at, attempts: attempt, lastError: result.error } }, $inc: { statusVersion: 1 } },
          { new: true }
        );
      }
      if (!updated) {
        logger.info(`[SosService] alert email attempt ${attempt} for ${incidentId} ended after its status moved on; result not applied`);
        return;
      }
      await SosService.emitStatus(updated);
    } catch (err: any) {
      logger.warn(`[SosService] alert email step failed: ${err?.message || err}`);
    }
  }

  /** What the person who raised the alert may see (no staff names, no internal errors). */
  static forReporter(incident: ISOS | null) {
    if (!incident) return null;
    const d: any = (incident as any).delivery || {};
    return {
      _id: incident._id.toString(),
      rideId: incident.rideId ? String((incident.rideId as any)._id || incident.rideId) : undefined,
      actorRole: incident.actorRole,
      emergencyType: incident.emergencyType,
      emergencyStatus: incident.emergencyStatus,
      currentLocation: incident.currentLocation,
      accuracyMeters: incident.accuracyMeters,
      createdAt: incident.createdAt,
      acknowledgedAt: incident.acknowledgedAt,
      resolvedAt: incident.resolvedAt,
      // Higher = newer: the page never replaces a newer pushed state with an older response.
      version: (incident as any).statusVersion ?? 0,
      delivery: {
        recordedAt: d.recordedAt,
        staffNotified: { count: d.staffNotified?.count ?? 0, at: d.staffNotified?.at },
        liveDelivered: { count: d.liveDelivered?.count ?? 0, at: d.liveDelivered?.at },
        // Before the staff alerts are recorded nothing was tried yet, so there is no email verdict (review #26).
        email: {
          status: d.email?.status || (d.recordedAt ? 'not_configured' : undefined),
          at: d.email?.at,
          attempts: d.email?.attempts ?? 0,
        },
      },
    };
  }

  /** Pushes the reporter's view of the incident to them (every stage change). */
  static async emitStatus(incident: ISOS | null): Promise<void> {
    if (!incident) return;
    try {
      const { getIO } = await import('../socket.js');
      const ownerId = String((incident.userId as any)?._id || incident.userId);
      getIO()?.to(`user:${ownerId}`).emit('sos_status_updated', SosService.forReporter(incident));
    } catch (err: any) {
      logger.warn(`[SosService] status push failed: ${err.message}`);
    }
  }

  /**
   * The user's open alert, or else one closed in the last 24 h (so a reload shows its outcome).
   * An open alert always comes first: a newer closed one never hides it (review #27).
   */
  static async getMine(user: IUser) {
    const open = await SOS.findOne({
      userId: user._id,
      emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] },
    }).sort({ createdAt: -1 });
    if (open) return SosService.forReporter(open);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const closed = await SOS.findOne({ userId: user._id, resolvedAt: { $gte: since } }).sort({ createdAt: -1 });
    return SosService.forReporter(closed);
  }

  private static retryRunning = false;

  /**
   * A 'sending' claim with no attempt behind it any more (the process stopped mid-send, or the result
   * could not be written) counts as a failed attempt, so it is retried and the page never says
   * "Sending..." forever. Alerts staff already answered are marked 'stopped' instead.
   */
  private static async reclaimStaleSends(now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - ALERT_EMAIL_STALE_SENDING_MS);
    const stale = await SOS.find({
      'delivery.email.status': 'sending',
      $or: [
        { 'delivery.email.claimedAt': { $lte: cutoff } },
        // Claims written before claimedAt was recorded.
        { 'delivery.email.claimedAt': { $exists: false }, createdAt: { $lte: cutoff } },
      ],
    });
    for (const incident of stale) {
      const attempts = ((incident as any).delivery?.email?.attempts ?? 0) + 1;
      const lastError = 'No result was recorded for this attempt (interrupted)';
      const email: any =
        incident.emergencyStatus !== EmergencyStatus.TRIGGERED
          ? { status: 'stopped', at: new Date(), attempts, lastError }
          : attempts >= ALERT_EMAIL_MAX_ATTEMPTS
          ? { status: 'gave_up', at: new Date(), attempts, lastError }
          : { status: 'failed', at: new Date(), attempts, lastError, nextAttemptAt: now };
      const updated = await SOS.findOneAndUpdate(
        { _id: incident._id, 'delivery.email.status': 'sending', 'delivery.email.attempts': attempts - 1 },
        { $set: { 'delivery.email': email }, $inc: { statusVersion: 1 } },
        { new: true }
      );
      if (updated) await SosService.emitStatus(updated);
    }
  }

  /**
   * Retries failed alert emails (backoff 1, 2, 4, 8 min; 5 attempts in all) for alerts staff have not
   * answered yet, and sends the first attempt for any whose email stage was never recorded. Each
   * incident is claimed atomically before sending, so overlapping runs or instances never send twice.
   * Returns how many were tried.
   */
  static async retryFailedAlertEmails(now = new Date()): Promise<number> {
    if (!sosEnabled()) return 0; // SOS is off (college decision, 9 Dec 2026): no alert email goes out
    if (SosService.retryRunning) return 0;
    SosService.retryRunning = true;
    try {
      await SosService.reclaimStaleSends(now);
      const adminEmail = (process.env.ADMIN_ALERT_EMAIL || '').trim();
      if (!adminEmail) {
        // Nowhere to send any more: say so instead of "retrying" forever.
        await SOS.updateMany(
          { 'delivery.email.status': 'failed' },
          { $set: { 'delivery.email.status': 'gave_up' }, $unset: { 'delivery.email.nextAttemptAt': '' }, $inc: { statusVersion: 1 } }
        );
        return 0;
      }
      let tried = 0;
      // Unanswered alerts whose email stage was never recorded (their alert step could not store the
      // claim, so it sent nothing): the first attempt is claimed and sent here, and its result recorded.
      const unrecorded = await SOS.find({
        emergencyStatus: EmergencyStatus.TRIGGERED,
        'delivery.email.status': null,
        createdAt: {
          $lte: new Date(now.getTime() - ALERT_EMAIL_UNRECORDED_AFTER_MS),
          $gte: new Date(now.getTime() - ALERT_EMAIL_UNRECORDED_MAX_AGE_MS),
        },
      }).populate('userId', 'fullName');
      for (const incident of unrecorded) {
        const claimed = await SOS.findOneAndUpdate(
          { _id: incident._id, emergencyStatus: EmergencyStatus.TRIGGERED, 'delivery.email.status': null },
          { $set: { 'delivery.email': { status: 'sending', attempts: 0, claimedAt: new Date() } }, $inc: { statusVersion: 1 } },
          { new: true }
        );
        if (!claimed) continue;
        tried += 1;
        const owner: any = incident.userId;
        await SosService.sendAlertEmail(
          String(incident._id),
          adminEmail,
          owner?.fullName || 'GreenRide user',
          incident.actorRole,
          incident.rideId ? String(incident.rideId) : null,
          incident.emergencyType,
          1
        );
      }
      const due = await SOS.find({
        emergencyStatus: EmergencyStatus.TRIGGERED,
        'delivery.email.status': 'failed',
        'delivery.email.nextAttemptAt': { $lte: now },
      }).populate('userId', 'fullName');
      for (const incident of due) {
        const prev = (incident as any).delivery?.email || {};
        const claimed = await SOS.findOneAndUpdate(
          { _id: incident._id, 'delivery.email.status': 'failed', 'delivery.email.attempts': prev.attempts ?? 0 },
          { $set: { 'delivery.email.status': 'sending', 'delivery.email.claimedAt': new Date() }, $inc: { statusVersion: 1 } },
          { new: true }
        );
        if (!claimed) continue;
        tried += 1;
        const owner: any = incident.userId;
        await SosService.sendAlertEmail(
          String(incident._id),
          adminEmail,
          owner?.fullName || 'GreenRide user',
          incident.actorRole,
          incident.rideId ? String(incident.rideId) : null,
          incident.emergencyType,
          (prev.attempts ?? 0) + 1
        );
      }
      return tried;
    } finally {
      SosService.retryRunning = false;
    }
  }

  /**
   * Admin: List Active (Non-Terminal) Emergency Incidents with Pagination & Sorting
   */
  static async getActiveIncidents(page = 1, limit = SOS_CONFIG.DEFAULT_ADMIN_PAGE_LIMIT) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(SOS_CONFIG.MAX_ADMIN_PAGE_LIMIT, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const query = {
      emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] },
    };

    const [totalCount, incidents] = await Promise.all([
      SOS.countDocuments(query),
      SOS.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .populate('userId', 'fullName email phone profileImage')
        .populate({
          path: 'rideId',
          select: 'source destination departureTime driverId vehicleId rideStatus',
          populate: { path: 'driverId', select: 'fullName email phone' },
        })
        .populate('acknowledgedBy', 'fullName email'),
    ]);

    return {
      incidents,
      pagination: {
        page: safePage,
        limit: safeLimit,
        totalCount,
        totalPages: Math.ceil(totalCount / safeLimit) || 1,
      },
    };
  }

  /**
   * Retrieve Single Incident with Strict Role-Based Authorization
   * Only Admin or the incident owner can access. Prevents IDOR and public coordinate leaks.
   */
  static async getIncidentById(user: IUser, incidentId: string): Promise<ISOS> {
    if (!mongoose.isValidObjectId(incidentId)) {
      throw new ApiError(400, 'Invalid incident ID');
    }

    const incident = await SOS.findById(incidentId)
      .populate('userId', 'fullName email phone')
      .populate({
        path: 'rideId',
        select: 'source destination departureTime driverId vehicleId rideStatus',
        populate: { path: 'driverId', select: 'fullName email phone' },
      })
      .populate('acknowledgedBy', 'fullName')
      .populate('resolvedBy', 'fullName');

    if (!incident) {
      throw new ApiError(404, 'SOS incident not found');
    }

    const isOwner = incident.userId && (incident.userId._id ? incident.userId._id.toString() : incident.userId.toString()) === user._id.toString();
    const adminRole = effectiveAdminRole(user);
    const isSafetyAdmin = adminRole === AdminRole.SAFETY_OPERATOR || adminRole === AdminRole.SYSTEM_ADMIN;

    if (!isOwner && !isSafetyAdmin) {
      throw new ApiError(403, 'Only Safety Operators and System Admins can open emergency incidents');
    }
    // The reporter never sees staff names or internal mail errors (review #17).
    if (!isSafetyAdmin) return SosService.forReporter(incident) as any;

    return incident;
  }

  /**
   * N12: who may read/post in a ride's chat because of an SOS. Safety Operators may read and post,
   * System Admins may read, while an incident on the ride is open or resolved < 24 h ago.
   */
  static async adminIncidentChatAccess(user: IUser, rideId: string): Promise<'none' | 'read' | 'write'> {
    // SOS is off (college decision, 9 Dec 2026): an old incident no longer opens a ride's private chat.
    if (!sosEnabled()) return 'none';
    const adminRole = effectiveAdminRole(user);
    if (adminRole !== AdminRole.SAFETY_OPERATOR && adminRole !== AdminRole.SYSTEM_ADMIN) return 'none';
    if (!mongoose.isValidObjectId(rideId)) return 'none';
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const incident = await SOS.exists({
      rideId,
      $or: [
        { emergencyStatus: { $nin: [EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM] } },
        { resolvedAt: { $gte: since } },
      ],
    });
    if (!incident) return 'none';
    return adminRole === AdminRole.SAFETY_OPERATOR ? 'write' : 'read';
  }

  /**
   * Admin: Acknowledge Active Incident
   * Transitions TRIGGERED -> ACKNOWLEDGED atomically. Rejects illegal transitions.
   */
  static async acknowledgeIncident(adminUser: IUser, incidentId: string): Promise<ISOS> {
    if (!mongoose.isValidObjectId(incidentId)) {
      throw new ApiError(400, 'Invalid incident ID');
    }

    // Atomic conditional transition from TRIGGERED -> ACKNOWLEDGED
    let updated = await SOS.findOneAndUpdate(
      { _id: incidentId, emergencyStatus: EmergencyStatus.TRIGGERED },
      {
        $set: {
          emergencyStatus: EmergencyStatus.ACKNOWLEDGED,
          acknowledgedAt: new Date(),
          acknowledgedBy: adminUser._id,
        },
        $inc: { statusVersion: 1 },
      },
      { new: true }
    );

    if (updated) {
      logger.info(`[SosService] Incident ${incidentId} acknowledged by admin ${adminUser._id}`);
      await SOS.updateOne(
        { _id: updated._id, 'delivery.email.status': { $in: ['failed', 'sending'] } },
        {
          $set: { 'delivery.email.status': 'stopped' },
          $unset: { 'delivery.email.nextAttemptAt': '', 'delivery.email.claimedAt': '' },
          $inc: { statusVersion: 1 },
        }
      );
      updated = (await SOS.findById(updated._id)) || updated;
      try {
        await Notification.create({
          userId: updated.userId,
          title: 'Your SOS was acknowledged',
          message: 'GreenRide safety staff have seen your alert. If you are in danger, keep calling 112.',
          type: 'SOS_ALERT',
          priority: NotificationPriority.HIGH,
          isRead: false,
        });
      } catch (notifErr: any) {
        logger.warn(`[SosService] acknowledgement notification failed: ${notifErr.message}`);
      }
      await SosService.emitStatus(updated);
      return updated;
    }

    // If not updated, verify existing state for clear error reporting
    const existing = await SOS.findById(incidentId);
    if (!existing) {
      throw new ApiError(404, 'SOS incident not found');
    }

    if (existing.emergencyStatus === EmergencyStatus.ACKNOWLEDGED) {
      return existing; // Idempotent success
    }

    if ([EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM].includes(existing.emergencyStatus)) {
      throw new ApiError(400, `Cannot acknowledge an already terminal incident in status '${existing.emergencyStatus}'`);
    }

    throw new ApiError(400, `Illegal transition: cannot acknowledge incident from status '${existing.emergencyStatus}'`);
  }

  /**
   * Admin: Resolve Active Incident
   * Transitions TRIGGERED/ACKNOWLEDGED -> RESOLVED or FALSE_ALARM. Retains complete audit trail.
   */
  static async resolveIncident(
    adminUser: IUser,
    incidentId: string,
    resolutionNotes: string,
    targetStatus: EmergencyStatus = EmergencyStatus.RESOLVED
  ): Promise<ISOS> {
    if (!mongoose.isValidObjectId(incidentId)) {
      throw new ApiError(400, 'Invalid incident ID');
    }

    if (![EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM].includes(targetStatus)) {
      throw new ApiError(400, `Invalid resolution target status: ${targetStatus}`);
    }

    // Atomic conditional transition from non-terminal -> terminal
    let updated = await SOS.findOneAndUpdate(
      {
        _id: incidentId,
        emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] },
      },
      {
        $set: {
          emergencyStatus: targetStatus,
          resolvedAt: new Date(),
          resolvedBy: adminUser._id,
          resolutionNotes: resolutionNotes.trim(),
        },
        $inc: { statusVersion: 1 },
      },
      { new: true }
    );

    if (updated) {
      logger.info(`[SosService] Incident ${incidentId} resolved as ${targetStatus} by admin ${adminUser._id}`);
      await SOS.updateOne(
        { _id: updated._id, 'delivery.email.status': { $in: ['failed', 'sending'] } },
        {
          $set: { 'delivery.email.status': 'stopped' },
          $unset: { 'delivery.email.nextAttemptAt': '', 'delivery.email.claimedAt': '' },
          $inc: { statusVersion: 1 },
        }
      );
      updated = (await SOS.findById(updated._id)) || updated;

      // Notify the original user of resolution
      try {
        await Notification.create({
          userId: updated.userId,
          title: 'Emergency SOS Resolved ✅',
          message: `Your SOS alert was closed as ${targetStatus === EmergencyStatus.FALSE_ALARM ? 'a false alarm' : 'resolved'} by GreenRide safety staff. Notes: "${resolutionNotes.trim()}"`,
          type: 'SOS_RESOLVED',
          priority: NotificationPriority.HIGH,
          isRead: false,
        });
      } catch (notifErr: any) {
        logger.warn(`[SosService] Non-critical resolution notification creation failed: ${notifErr.message}`);
      }
      await SosService.emitStatus(updated);

      return updated;
    }

    // If not updated, verify existing state
    const existing = await SOS.findById(incidentId);
    if (!existing) {
      throw new ApiError(404, 'SOS incident not found');
    }

    if ([EmergencyStatus.RESOLVED, EmergencyStatus.FALSE_ALARM].includes(existing.emergencyStatus)) {
      throw new ApiError(400, `Incident has already been resolved with status '${existing.emergencyStatus}'`);
    }

    throw new ApiError(400, `Illegal transition: cannot resolve incident from status '${existing.emergencyStatus}'`);
  }
}
