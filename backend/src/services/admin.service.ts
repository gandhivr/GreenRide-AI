import mongoose from 'mongoose';
import { User, IUser, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { AuditLog, IAuditLog } from '../models/auditLog.model.js';
import { SupportCase, ISupportCase, CaseStatus, CasePriority, CaseCategory } from '../models/supportCase.model.js';
import { Announcement, AnnouncementRateBucket, ICampusAnnouncement, AnnouncementAudience, AnnouncementStatus } from '../models/announcement.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { getIO } from '../socket.js';
import { sanitizeNotificationText } from './notification.service.js';
import { audiencesForRole } from './announcementFanout.service.js';
import { closeWaitingRequests } from './rideExecution.service.js';

export interface AuditLogOptions {
  adminId: string | mongoose.Types.ObjectId;
  action: string;
  targetType: 'USER' | 'DRIVER' | 'VEHICLE' | 'RIDE' | 'SOS' | 'SUPPORT_CASE' | 'ANNOUNCEMENT' | 'SYSTEM';
  targetId?: string;
  reason?: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

const HOUR_MS = 60 * 60 * 1000;

export class AdminService {
  /**
   * End every live socket of a user whose sessions were just revoked (suspend, block, reactivate,
   * admin-role change, two-factor reset and re-enrolment all bump tokenVersion). HTTP already rejects
   * their old token on the next request; this closes open real-time connections too (chat, live
   * location, notifications).
   */
  static endLiveSessions(userId: string): void {
    try {
      getIO()?.in(`user:${userId}`).disconnectSockets(true);
    } catch (err: any) {
      logger.warn(`[AdminService] could not disconnect live sessions for ${userId}: ${err?.message || err}`);
    }
  }

  /**
   * M6 6g: end the driver's live commute session, if any, so no new offer reaches them. Passengers who
   * already booked keep their booking and the ride. Never throws.
   */
  private static async endLiveCommute(userId: string, reason: 'suspended' | 'driver_revoked'): Promise<void> {
    const { CommuteSessionService } = await import('./commuteSession.service.js');
    await CommuteSessionService.endForUser(userId, reason);
  }

  /**
   * Log an immutable administrative action
   */
  static async logAction(options: AuditLogOptions): Promise<IAuditLog> {
    const log = await AuditLog.create({
      adminId: new mongoose.Types.ObjectId(options.adminId),
      action: options.action,
      targetType: options.targetType,
      targetId: options.targetId,
      reason: options.reason || '',
      metadata: options.metadata || {},
      ipAddress: options.ipAddress || '',
      userAgent: options.userAgent || '',
    });
    logger.info(`[Audit] ${options.action} on ${options.targetType}:${options.targetId || ''} by Admin ${options.adminId}`);
    return log;
  }

  /**
   * Guards shared by suspend/block: only a system admin may act on another administrator,
   * and the last active system admin can never be locked out.
   */
  private static async assertCanModerate(actorId: string, target: IUser, verb: string): Promise<void> {
    if (target.role !== UserRole.ADMIN) return;
    const actor = await User.findById(actorId).select('role adminRole');
    if (!actor || effectiveAdminRole(actor) !== AdminRole.SYSTEM_ADMIN) {
      throw new ApiError(403, `Only a system administrator can ${verb} another administrator`);
    }
    if (effectiveAdminRole(target) === AdminRole.SYSTEM_ADMIN && target.accountStatus === AccountStatus.ACTIVE) {
      const activeSystemAdmins = await User.countDocuments({
        role: UserRole.ADMIN,
        adminRole: AdminRole.SYSTEM_ADMIN,
        accountStatus: AccountStatus.ACTIVE,
      });
      if (activeSystemAdmins <= 1) {
        throw new ApiError(409, `Cannot ${verb} the last active system administrator`);
      }
    }
  }

  /**
   * S4: a System Admin turns off another administrator's two-factor (lost device). The target is
   * signed out everywhere and must enrol again at next sign-in (when MFA is required). Audited.
   */
  static async resetAdminMfa(adminId: string, userId: string, reason: string, ipAddress?: string): Promise<IUser> {
    if (!reason || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific reason (minimum 5 characters) is required to reset two-factor');
    }
    if (userId === adminId) {
      // Self-service path (review #5): works for a lone System Admin too.
      throw new ApiError(400, 'You cannot reset your own two-factor. Sign in with a recovery code, then choose "Set up a new authenticator".');
    }
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');
    if (user.role !== UserRole.ADMIN) throw new ApiError(400, 'Only administrator accounts use two-factor sign-in');
    await this.assertCanModerate(adminId, user, 'reset two-factor for');
    const wasEnabled = !!user.mfaEnabled;
    await User.updateOne(
      { _id: user._id },
      {
        $set: { mfaEnabled: false, mfaAttempts: 0, sessionsRevokedAt: new Date() },
        $unset: { mfaSecret: 1, mfaRecoveryCodes: 1, mfaPendingSecret: 1, mfaPendingRecoveryCodes: 1, mfaLastUsedStep: 1, mfaLockoutUntil: 1, refreshToken: 1 },
        $inc: { tokenVersion: 1 },
      }
    );
    this.endLiveSessions(user._id.toString());
    await this.logAction({
      adminId,
      action: 'ADMIN_MFA_RESET',
      targetType: 'USER',
      targetId: user._id.toString(),
      reason: reason.trim(),
      metadata: { wasEnabled },
      ipAddress,
    });
    return (await User.findById(user._id))!;
  }

  /**
   * N4: correct the name on an identity-linked account (the owner cannot change it themselves).
   * Needs a reason; recorded in the audit log with the old and new name.
   */
  static async correctUserName(adminId: string, userId: string, fullName: string, reason: string, ipAddress?: string): Promise<IUser> {
    const name = typeof fullName === 'string' ? fullName.trim().replace(/\s+/g, ' ') : '';
    if (name.length < 2 || name.length > 100) throw new ApiError(400, 'Enter the corrected full name (2-100 characters)');
    if (!reason || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific reason (minimum 5 characters) is required to correct a name');
    }
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');
    if (user._id.toString() === adminId) throw new ApiError(400, 'Another administrator must correct your own name');
    await this.assertCanModerate(adminId, user, 'rename');
    const previousName = user.fullName;
    if (previousName === name) throw new ApiError(400, 'That is already the name on the account');
    user.fullName = name;
    await user.save();
    await this.logAction({
      adminId,
      action: 'USER_NAME_CORRECTED',
      targetType: 'USER',
      targetId: user._id.toString(),
      reason: reason.trim(),
      metadata: { previousName, newName: name },
      ipAddress,
    });
    return user;
  }

  /**
   * Suspend a user account with mandatory reason and immediate session invalidation
   */
  static async suspendUser(
    adminId: string,
    userId: string,
    reason: string,
    ipAddress?: string
  ): Promise<IUser> {
    if (!reason || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific justification reason (minimum 5 characters) is required for suspension');
    }
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');
    if (user._id.toString() === adminId) {
      throw new ApiError(400, 'Administrators cannot suspend their own account');
    }
    await this.assertCanModerate(adminId, user, 'suspend');

    const previousStatus = user.accountStatus;
    user.accountStatus = AccountStatus.SUSPENDED;
    user.sessionsRevokedAt = new Date();
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    this.endLiveSessions(user._id.toString());
    await this.endLiveCommute(user._id.toString(), 'suspended');

    await this.logAction({
      adminId,
      action: 'USER_SUSPENDED',
      targetType: 'USER',
      targetId: user._id.toString(),
      reason,
      metadata: { previousStatus, newStatus: AccountStatus.SUSPENDED },
      ipAddress,
    });

    return user;
  }

  /**
   * Reactivate a suspended or blocked user account
   */
  static async reactivateUser(
    adminId: string,
    userId: string,
    reason: string,
    ipAddress?: string
  ): Promise<IUser> {
    if (!reason || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific justification reason (minimum 5 characters) is required for reactivation');
    }
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');

    const previousStatus = user.accountStatus;
    user.accountStatus = AccountStatus.ACTIVE;
    user.sessionsRevokedAt = new Date();
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    this.endLiveSessions(user._id.toString());

    await this.logAction({
      adminId,
      action: 'USER_REACTIVATED',
      targetType: 'USER',
      targetId: user._id.toString(),
      reason,
      metadata: { previousStatus, newStatus: AccountStatus.ACTIVE },
      ipAddress,
    });

    return user;
  }

  /**
   * Block a user account permanently
   */
  static async blockUser(
    adminId: string,
    userId: string,
    reason: string,
    ipAddress?: string
  ): Promise<IUser> {
    if (!reason || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific justification reason (minimum 5 characters) is required for blocking');
    }
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User not found');
    if (user._id.toString() === adminId) {
      throw new ApiError(400, 'Administrators cannot block their own account');
    }
    await this.assertCanModerate(adminId, user, 'block');

    const previousStatus = user.accountStatus;
    user.accountStatus = AccountStatus.BLOCKED;
    user.sessionsRevokedAt = new Date();
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    this.endLiveSessions(user._id.toString());
    await this.endLiveCommute(user._id.toString(), 'suspended');

    await this.logAction({
      adminId,
      action: 'USER_BLOCKED',
      targetType: 'USER',
      targetId: user._id.toString(),
      reason,
      metadata: { previousStatus, newStatus: AccountStatus.BLOCKED },
      ipAddress,
    });

    return user;
  }

  /**
   * Revoke verified driver eligibility
   */
  static async revokeDriverEligibility(
    adminId: string,
    driverUserId: string,
    reason: string,
    ipAddress?: string
  ): Promise<{ profile: any; cancelledUpcomingRides: number }> {
    if (!reason || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific justification reason (minimum 5 characters) is required to revoke driver eligibility');
    }

    const profile = await DriverProfile.findOne({ userId: driverUserId });
    if (!profile) throw new ApiError(404, 'Driver profile not found');

    if (profile.verificationStatus !== VerificationLifecycleStatus.VERIFIED) {
      throw new ApiError(409, 'Only a currently verified driver can have eligibility revoked');
    }

    const previousStatus = profile.verificationStatus;
    profile.verificationStatus = VerificationLifecycleStatus.REJECTED;
    profile.rejectionReason = reason;
    profile.revokedAt = new Date();
    profile.revokedBy = new mongoose.Types.ObjectId(adminId);
    await profile.save();
    // M6 6g: first end the live session (its open offer is withdrawn, an unbooked live ride removed).
    await this.endLiveCommute(driverUserId, 'driver_revoked');

    // Cancel unbooked upcoming rides hosted by this driver
    const unbooked = {
      driverId: driverUserId,
      rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
      bookedSeats: 0,
    };
    const unbookedRides = await Ride.find(unbooked).select('departureTime');
    const updateResult = await Ride.updateMany(
      unbooked,
      {
        $set: {
          rideStatus: RideStatus.CANCELLED,
          cancellationReason: 'Driver verification status revoked by campus administration: ' + reason,
        },
      }
    );
    for (const ride of unbookedRides) await closeWaitingRequests(ride);

    await this.logAction({
      adminId,
      action: 'DRIVER_ELIGIBILITY_REVOKED',
      targetType: 'DRIVER',
      targetId: driverUserId,
      reason,
      metadata: {
        previousStatus,
        newStatus: VerificationLifecycleStatus.REJECTED,
        cancelledUpcomingRides: updateResult.modifiedCount,
      },
      ipAddress,
    });

    return { profile, cancelledUpcomingRides: updateResult.modifiedCount };
  }

  /**
   * Assign or update admin RBAC role (SYSTEM_ADMIN only)
   */
  static async setAdminRole(
    adminId: string,
    targetUserId: string,
    newAdminRole: AdminRole,
    reason: string,
    ipAddress?: string
  ): Promise<IUser> {
    if (!Object.values(AdminRole).includes(newAdminRole)) {
      throw new ApiError(400, 'Invalid admin role');
    }
    if (typeof reason !== 'string' || reason.trim().length < 5) {
      throw new ApiError(400, 'A specific justification reason (minimum 5 characters) is required to change an admin role');
    }
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) throw new ApiError(404, 'Target user not found');
    if (targetUser.role !== UserRole.ADMIN) {
      throw new ApiError(400, 'Role assignment is only applicable to administrator accounts');
    }
    if (targetUser._id.toString() === adminId && newAdminRole !== effectiveAdminRole(targetUser)) {
      throw new ApiError(400, 'Administrators cannot change their own admin role');
    }
    if (effectiveAdminRole(targetUser) === AdminRole.SYSTEM_ADMIN && newAdminRole !== AdminRole.SYSTEM_ADMIN) {
      // Demoting a system admin: never leave the platform without an active one.
      await this.assertCanModerate(adminId, targetUser, 'demote');
    }

    const previousRole = targetUser.adminRole;
    targetUser.adminRole = newAdminRole;
    targetUser.sessionsRevokedAt = new Date();
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
    await targetUser.save();
    this.endLiveSessions(targetUser._id.toString());

    await this.logAction({
      adminId,
      action: 'ADMIN_ROLE_UPDATED',
      targetType: 'USER',
      targetId: targetUser._id.toString(),
      reason,
      metadata: { previousRole, newRole: newAdminRole },
      ipAddress,
    });

    return targetUser;
  }

  /**
   * Retrieve immutable audit logs (Access is itself audited)
   */
  static async getAuditLogs(
    adminId: string,
    query: {
      action?: string;
      targetType?: string;
      targetId?: string;
      page?: number;
      limit?: number;
    },
    ipAddress?: string
  ): Promise<{ logs: IAuditLog[]; total: number; page: number; pages: number }> {
    const filter: Record<string, any> = {};
    if (typeof query.action === 'string' && query.action.trim()) filter.action = query.action.trim();
    if (typeof query.targetType === 'string' && query.targetType.trim()) filter.targetType = query.targetType.trim();
    if (typeof query.targetId === 'string' && mongoose.isValidObjectId(query.targetId)) filter.targetId = query.targetId;

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('adminId', 'fullName email role adminRole')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      AuditLog.countDocuments(filter),
    ]);

    // Audit the audit log retrieval
    await this.logAction({
      adminId,
      action: 'AUDIT_LOGS_ACCESSED',
      targetType: 'SYSTEM',
      reason: 'Administrative inspection of audit logs',
      metadata: { filter, page, limit, returnedCount: logs.length },
      ipAddress,
    });

    return {
      logs,
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  // --- SUPPORT CASES ---

  /**
   * Submit a user report / support ticket
   */
  static async createSupportCase(
    reporterId: string,
    data: {
      reportedUserId?: string;
      rideId?: string;
      bookingId?: string;
      category: CaseCategory;
      description: string;
      evidenceUrls?: string[];
      priority?: CasePriority;
    }
  ): Promise<ISupportCase> {
    if (!data.description || data.description.trim().length < 10) {
      throw new ApiError(400, 'Description must be at least 10 characters');
    }
    const caseNumber = `CASE-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
    const supportCase = await SupportCase.create({
      caseNumber,
      reporterId: new mongoose.Types.ObjectId(reporterId),
      reportedUserId: data.reportedUserId ? new mongoose.Types.ObjectId(data.reportedUserId) : undefined,
      rideId: data.rideId ? new mongoose.Types.ObjectId(data.rideId) : undefined,
      bookingId: data.bookingId ? new mongoose.Types.ObjectId(data.bookingId) : undefined,
      category: data.category,
      description: data.description.trim(),
      evidenceUrls: data.evidenceUrls || [],
      priority: data.priority || CasePriority.MEDIUM,
      status: CaseStatus.OPEN,
    });
    logger.info(`[Support] Case ${caseNumber} created by user ${reporterId}`);
    return supportCase;
  }

  /**
   * List support cases with filters
   */
  static async getSupportCases(
    query: {
      status?: CaseStatus;
      category?: CaseCategory;
      priority?: CasePriority;
      page?: number;
      limit?: number;
    }
  ): Promise<{ cases: ISupportCase[]; total: number; page: number; pages: number }> {
    const filter: Record<string, any> = {};
    if (typeof query.status === 'string' && (Object.values(CaseStatus) as string[]).includes(query.status)) {
      filter.status = query.status;
    }
    if (typeof query.category === 'string' && (Object.values(CaseCategory) as string[]).includes(query.category)) {
      filter.category = query.category;
    }
    if (typeof query.priority === 'string' && (Object.values(CasePriority) as string[]).includes(query.priority)) {
      filter.priority = query.priority;
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));

    const [cases, total] = await Promise.all([
      SupportCase.find(filter)
        .populate('reporterId', 'fullName email')
        .populate('reportedUserId', 'fullName email role')
        .populate('assignedTo', 'fullName email adminRole')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      SupportCase.countDocuments(filter),
    ]);

    return { cases, total, page, pages: Math.ceil(total / limit) };
  }

  /**
   * Update support case status, notes, or resolution
   */
  static async updateSupportCase(
    adminId: string,
    caseId: string,
    data: {
      status?: CaseStatus;
      priority?: CasePriority;
      assignedTo?: string;
      internalNotes?: string;
      resolutionNotes?: string;
    },
    ipAddress?: string
  ): Promise<ISupportCase> {
    const supportCase = await SupportCase.findById(caseId);
    if (!supportCase) throw new ApiError(404, 'Support case not found');

    if (data.status) supportCase.status = data.status;
    if (data.priority) supportCase.priority = data.priority;
    if (data.assignedTo) supportCase.assignedTo = new mongoose.Types.ObjectId(data.assignedTo);
    if (data.internalNotes) supportCase.internalNotes = data.internalNotes;
    if (data.resolutionNotes) supportCase.resolutionNotes = data.resolutionNotes;

    if (data.status === CaseStatus.RESOLVED || data.status === CaseStatus.DISMISSED) {
      supportCase.resolvedAt = new Date();
      supportCase.resolvedBy = new mongoose.Types.ObjectId(adminId);
    }

    await supportCase.save();

    await this.logAction({
      adminId,
      action: 'SUPPORT_CASE_UPDATED',
      targetType: 'SUPPORT_CASE',
      targetId: supportCase._id.toString(),
      reason: `Case updated to status ${supportCase.status}`,
      metadata: { caseNumber: supportCase.caseNumber, status: supportCase.status },
      ipAddress,
    });

    return supportCase;
  }

  // --- ANNOUNCEMENTS ---

  static readonly ANNOUNCEMENT_HOURLY_LIMIT = 10;

  /**
   * Create an announcement (input already validated by the controller). Delivery is queued
   * separately by the caller so the HTTP response is not blocked by fan-out.
   */
  static async createAnnouncement(
    authorId: string,
    data: { title: string; body: string; audience: AnnouncementAudience; expiresAt?: Date },
    ipAddress?: string
  ): Promise<ICampusAnnouncement> {
    const author = new mongoose.Types.ObjectId(authorId);
    const bucketFilter = { authorId: author, hourBucket: Math.floor(Date.now() / HOUR_MS) };
    const bumpBucket = () =>
      AnnouncementRateBucket.findOneAndUpdate(
        bucketFilter,
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucketFilter.hourBucket + 2) * HOUR_MS) } },
        { upsert: true, new: true }
      );
    let bucket;
    try {
      bucket = await bumpBucket();
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // lost the concurrent upsert race; the doc exists now
      bucket = await bumpBucket();
    }
    if (!bucket || bucket.count > this.ANNOUNCEMENT_HOURLY_LIMIT) {
      throw new ApiError(429, `Announcement limit reached (${this.ANNOUNCEMENT_HOURLY_LIMIT} per hour). Try again later.`);
    }

    let announcement: ICampusAnnouncement;
    try {
      announcement = await Announcement.create({
        title: sanitizeNotificationText(data.title.trim()),
        body: sanitizeNotificationText(data.body.trim()),
        targetAudience: data.audience,
        status: AnnouncementStatus.PUBLISHED,
        authorId: author,
        publishedAt: new Date(),
        expiresAt: data.expiresAt,
        fanoutStatus: 'pending',
        deliveredCount: 0,
      });
    } catch (err) {
      // Give the slot back so a failed insert does not eat the author's quota.
      await AnnouncementRateBucket.updateOne(bucketFilter, { $inc: { count: -1 } }).catch(() => undefined);
      throw err;
    }

    await this.logAction({
      adminId: authorId,
      action: 'ANNOUNCEMENT_CREATED',
      targetType: 'ANNOUNCEMENT',
      targetId: announcement._id.toString(),
      reason: 'Campus announcement published',
      metadata: { title: announcement.title, audience: announcement.targetAudience },
      ipAddress,
    });

    return announcement;
  }

  /** Admin list: everything including archived/expired, with delivery stats. */
  static async listAnnouncementsForAdmin(): Promise<ICampusAnnouncement[]> {
    return Announcement.find({})
      .populate('authorId', 'fullName role')
      .sort({ publishedAt: -1 })
      .limit(100);
  }

  /**
   * End-user view: only active (published, not archived, not expired) announcements for the
   * viewer's role. Author details are never exposed.
   */
  static async getAnnouncementsForRole(role: string): Promise<ICampusAnnouncement[]> {
    const now = new Date();
    const filter: Record<string, any> = {
      status: AnnouncementStatus.PUBLISHED,
      archivedAt: { $exists: false },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
    };
    const audiences = audiencesForRole(role);
    if (audiences) filter.targetAudience = { $in: audiences };

    return Announcement.find(filter)
      .select('-authorId -fanoutStatus -deliveredCount -fanoutAttempts -fanoutHeartbeatAt -capped')
      .sort({ publishedAt: -1 })
      .limit(50);
  }

  /**
   * Archive an announcement. Already-delivered notification copies are intentionally left alone.
   */
  static async archiveAnnouncement(
    adminId: string,
    announcementId: string,
    ipAddress?: string
  ): Promise<ICampusAnnouncement> {
    if (!mongoose.isValidObjectId(announcementId)) throw new ApiError(404, 'Announcement not found');
    const announcement = await Announcement.findById(announcementId);
    if (!announcement) throw new ApiError(404, 'Announcement not found');

    if (!announcement.archivedAt) {
      announcement.status = AnnouncementStatus.ARCHIVED;
      announcement.archivedAt = new Date();
      await announcement.save();

      await this.logAction({
        adminId,
        action: 'ANNOUNCEMENT_ARCHIVED',
        targetType: 'ANNOUNCEMENT',
        targetId: announcement._id.toString(),
        reason: 'Announcement archived',
        ipAddress,
      });
    }

    return announcement;
  }
}
