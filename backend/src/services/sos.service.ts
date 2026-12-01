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
import { SOS_CONFIG } from '../config/sos.js';
import { BOARDING_CONFIG } from '../config/boarding.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { TriggerSOSInput } from '../validations/sos.validation.js';

export interface SOSResult {
  incident: ISOS;
  isDuplicate: boolean;
  smsStatus: string;
}

export class SosService {
  /**
   * Authoritative Emergency SOS Trigger
   * Validates actor + ride, enforces 60m pre-ride window to +120m departure window,
   * handles E11000 concurrency, and isolates secondary notification failures so
   * emergency records are NEVER lost.
   */
  static async triggerSOS(user: IUser, rideId: string, input: TriggerSOSInput): Promise<SOSResult> {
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

    await SosService.alertResponders(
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
    await SosService.alertResponders(user, actorRole, incident, where, null);

    return { incident, isDuplicate: false, smsStatus: 'SMS PROVIDER NOT CONFIGURED' };
  }

  /**
   * Secondary alerts for a newly created incident. Each step is isolated so a failure
   * never loses the emergency record that was already saved.
   */
  private static async alertResponders(
    user: IUser,
    actorRole: ActorRole,
    incident: ISOS,
    context: string,
    rideId: string | null
  ): Promise<void> {
    try {
      // Notify actor
      await Notification.create({
        userId: user._id,
        title: 'Emergency SOS Triggered 🚨',
        message: `Your emergency alert has been recorded. Campus security and administrators have been alerted.`,
        type: 'SOS_ALERT',
        priority: NotificationPriority.URGENT,
        isRead: false,
      });
    } catch (notifErr: any) {
      logger.warn(`[SosService] Non-critical user notification creation failed: ${notifErr.message}`);
    }

    try {
      // Notify all campus admins
      const admins = await User.find({ role: UserRole.ADMIN, accountStatus: AccountStatus.ACTIVE }).select('_id');
      for (const admin of admins) {
        await Notification.create({
          userId: admin._id,
          title: '🚨 CRITICAL: Active SOS Emergency Reported',
          message: `Active emergency reported by ${user.fullName} (${actorRole}) ${context}.`,
          type: 'ADMIN_SOS_ALERT',
          priority: NotificationPriority.URGENT,
          isRead: false,
        });
      }
    } catch (adminNotifErr: any) {
      logger.warn(`[SosService] Non-critical admin notification creation failed: ${adminNotifErr.message}`);
    }

    // 10. Non-blocking Secondary Email Alert (Sanitized, no sensitive PII/OTP)
    // Only to an address the operators configured. There is deliberately no fallback address:
    // a placeholder would mail a student's name to a domain nobody here controls.
    const adminEmail = (process.env.ADMIN_ALERT_EMAIL || '').trim();
    if (!adminEmail) {
      logger.warn('[SosService] ADMIN_ALERT_EMAIL is not set; SOS alert email skipped (in-app admin alerts were still sent).');
    }
    try {
      if (adminEmail && EmailService && typeof EmailService.sendEmergencyAlertEmail === 'function') {
        await EmailService.sendEmergencyAlertEmail(
          adminEmail,
          user.fullName,
          actorRole,
          rideId,
          incident.emergencyType
        );
      }
    } catch (emailErr: any) {
      logger.warn(`[SosService] Non-critical secondary email notification failed: ${emailErr.message}`);
    }

    logger.info('[SosService] SMS PROVIDER NOT CONFIGURED');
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

    return incident;
  }

  /**
   * N12: who may read/post in a ride's chat because of an SOS. Safety Operators may read and post,
   * System Admins may read, while an incident on the ride is open or resolved < 24 h ago.
   */
  static async adminIncidentChatAccess(user: IUser, rideId: string): Promise<'none' | 'read' | 'write'> {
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
    const updated = await SOS.findOneAndUpdate(
      { _id: incidentId, emergencyStatus: EmergencyStatus.TRIGGERED },
      {
        $set: {
          emergencyStatus: EmergencyStatus.ACKNOWLEDGED,
          acknowledgedAt: new Date(),
          acknowledgedBy: adminUser._id,
        },
      },
      { new: true }
    );

    if (updated) {
      logger.info(`[SosService] Incident ${incidentId} acknowledged by admin ${adminUser._id}`);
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
    const updated = await SOS.findOneAndUpdate(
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
      },
      { new: true }
    );

    if (updated) {
      logger.info(`[SosService] Incident ${incidentId} resolved as ${targetStatus} by admin ${adminUser._id}`);

      // Notify the original user of resolution
      try {
        await Notification.create({
          userId: updated.userId,
          title: 'Emergency SOS Resolved ✅',
          message: `Your emergency incident has been marked as ${targetStatus.toUpperCase()} by campus administration. Resolution notes: "${resolutionNotes.trim()}"`,
          type: 'SOS_RESOLVED',
          priority: NotificationPriority.HIGH,
          isRead: false,
        });
      } catch (notifErr: any) {
        logger.warn(`[SosService] Non-critical resolution notification creation failed: ${notifErr.message}`);
      }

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
