import mongoose from 'mongoose';
import { User, IUser, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { AuditLog, IAuditLog } from '../models/auditLog.model.js';
import { SupportCase, ISupportCase, CaseStatus, CasePriority, CaseCategory } from '../models/supportCase.model.js';
import { Announcement, ICampusAnnouncement, AnnouncementAudience, AnnouncementStatus } from '../models/announcement.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';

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

export class AdminService {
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

    // Cancel unbooked upcoming rides hosted by this driver
    const updateResult = await Ride.updateMany(
      {
        driverId: driverUserId,
        rideStatus: { $in: [RideStatus.UPCOMING, RideStatus.SCHEDULED] },
        bookedSeats: 0,
      },
      {
        $set: {
          rideStatus: RideStatus.CANCELLED,
          cancellationReason: 'Driver verification status revoked by campus administration: ' + reason,
        },
      }
    );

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
    if (query.action) filter.action = query.action;
    if (query.targetType) filter.targetType = query.targetType;
    if (query.targetId) filter.targetId = query.targetId;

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
    if (query.status) filter.status = query.status;
    if (query.category) filter.category = query.category;
    if (query.priority) filter.priority = query.priority;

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

  /**
   * Create an announcement
   */
  static async createAnnouncement(
    authorId: string,
    data: {
      title: string;
      body: string;
      targetAudience?: AnnouncementAudience;
      status?: AnnouncementStatus;
      expiresAt?: Date;
    },
    ipAddress?: string
  ): Promise<ICampusAnnouncement> {
    if (!data.title || data.title.trim().length < 3) {
      throw new ApiError(400, 'Title must be at least 3 characters');
    }
    if (!data.body || data.body.trim().length < 5) {
      throw new ApiError(400, 'Body must be at least 5 characters');
    }

    const announcement = await Announcement.create({
      title: data.title.trim(),
      body: data.body.trim(),
      targetAudience: data.targetAudience || AnnouncementAudience.ALL,
      status: data.status || AnnouncementStatus.PUBLISHED,
      authorId: new mongoose.Types.ObjectId(authorId),
      publishedAt: new Date(),
      expiresAt: data.expiresAt,
    });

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

  /**
   * List announcements (Public / Authenticated query for active announcements)
   */
  static async getAnnouncements(
    targetAudience?: string,
    includeDrafts = false
  ): Promise<ICampusAnnouncement[]> {
    const filter: Record<string, any> = {};

    if (!includeDrafts) {
      filter.status = AnnouncementStatus.PUBLISHED;
      filter.$or = [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }];
    }

    if (targetAudience && targetAudience !== AnnouncementAudience.ALL) {
      filter.targetAudience = { $in: [targetAudience, AnnouncementAudience.ALL] };
    }

    return Announcement.find(filter)
      .populate('authorId', 'fullName role')
      .sort({ publishedAt: -1 })
      .limit(50);
  }

  /**
   * Archive or delete an announcement
   */
  static async archiveAnnouncement(
    adminId: string,
    announcementId: string,
    ipAddress?: string
  ): Promise<ICampusAnnouncement> {
    const announcement = await Announcement.findById(announcementId);
    if (!announcement) throw new ApiError(404, 'Announcement not found');

    announcement.status = AnnouncementStatus.ARCHIVED;
    await announcement.save();

    await this.logAction({
      adminId,
      action: 'ANNOUNCEMENT_ARCHIVED',
      targetType: 'ANNOUNCEMENT',
      targetId: announcement._id.toString(),
      reason: 'Announcement archived',
      ipAddress,
    });

    return announcement;
  }
}
