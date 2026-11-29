import mongoose from 'mongoose';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { Announcement, AnnouncementAudience, AnnouncementStatus } from '../models/announcement.model.js';
import {
  Notification,
  NotificationCategory,
  NotificationChannel,
  DeliveryStatus,
  NotificationPriority,
} from '../models/notification.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { getIO } from '../socket.js';
import { logger } from '../config/logger.js';

export const FANOUT_BATCH_SIZE = 500;
export const FANOUT_HARD_CAP = 20_000;
export const FANOUT_MAX_ATTEMPTS = 3;
export const FANOUT_RESUME_PER_TICK = 3;

/** Read at call time so tests can lower it via ANNOUNCEMENT_FANOUT_CAP. */
export function fanoutCap(): number {
  const n = Number(process.env.ANNOUNCEMENT_FANOUT_CAP);
  return Number.isInteger(n) && n > 0 ? n : FANOUT_HARD_CAP;
}
export const FANOUT_STUCK_MS = 2 * 60 * 1000;

const ACTION_URL_BY_ROLE: Record<string, string> = {
  [UserRole.STUDENT]: '/student/notifications',
  [UserRole.DRIVER]: '/driver/notifications',
};

/** Roles that receive an announcement for a given audience. */
export function rolesForAudience(audience: AnnouncementAudience | string): UserRole[] {
  switch (audience) {
    case AnnouncementAudience.STUDENTS:
      return [UserRole.STUDENT];
    case AnnouncementAudience.DRIVERS:
      return [UserRole.DRIVER];
    default:
      return [UserRole.STUDENT, UserRole.DRIVER];
  }
}

/** Audiences an end user with `role` may read; null means unrestricted (admins). */
export function audiencesForRole(role: string): AnnouncementAudience[] | null {
  if (role === UserRole.STUDENT) return [AnnouncementAudience.STUDENTS, AnnouncementAudience.ALL];
  if (role === UserRole.DRIVER) return [AnnouncementAudience.DRIVERS, AnnouncementAudience.ALL];
  return null;
}

async function audit(announcement: any, action: string, metadata: Record<string, unknown>) {
  await AuditLog.create({
    adminId: announcement.authorId,
    action,
    targetType: 'ANNOUNCEMENT',
    targetId: announcement._id.toString(),
    reason: 'Announcement fan-out',
    metadata,
  });
}

/**
 * Deliver an announcement as in-app notifications. Idempotent: the unique partial index on
 * {announcementId, userId} turns re-runs into no-ops. Returns the stored delivered count.
 */
export async function fanOutAnnouncement(announcementId: string | mongoose.Types.ObjectId): Promise<number> {
  const announcement = await Announcement.findById(announcementId);
  if (!announcement) return 0;

  const cap = fanoutCap();
  let capped = false;
  await Announcement.updateOne(
    { _id: announcement._id },
    { $inc: { fanoutAttempts: 1 }, $set: { fanoutHeartbeatAt: new Date() } },
    { timestamps: false }
  );

  try {
    const now = new Date();
    const inactive =
      announcement.status === AnnouncementStatus.ARCHIVED ||
      !!announcement.archivedAt ||
      (!!announcement.expiresAt && announcement.expiresAt <= now);

    if (!inactive) {
      const filter = {
        role: { $in: rolesForAudience(announcement.targetAudience) },
        isVerified: true,
        accountStatus: AccountStatus.ACTIVE,
        'notificationPreferences.categories.systemAnnouncements': { $ne: false },
        'notificationPreferences.channels.inApp': { $ne: false },
      };
      const base = {
        category: NotificationCategory.SYSTEM,
        type: 'ANNOUNCEMENT',
        notificationType: 'ANNOUNCEMENT',
        channel: NotificationChannel.IN_APP,
        deliveryStatus: DeliveryStatus.DELIVERED,
        priority: NotificationPriority.MEDIUM,
        title: announcement.title,
        message: announcement.body,
        announcementId: announcement._id,
        metadata: { announcementId: announcement._id.toString() },
        sentAt: now,
        deliveredAt: now,
        isRead: false,
      };

      let processed = 0;
      let batch: { _id: mongoose.Types.ObjectId; role: string }[] = [];

      const flush = async () => {
        if (batch.length === 0) return;
        const current = batch;
        batch = [];
        const docs = current.map((u) => ({
          ...base,
          userId: u._id,
          actionUrl: ACTION_URL_BY_ROLE[u.role] || '/',
        }));
        let inserted: { _id: any; userId: any }[];
        try {
          inserted = (await Notification.insertMany(docs, { ordered: false })) as any[];
        } catch (err: any) {
          // Duplicate keys (already delivered) are expected on re-runs; anything else is a real failure.
          const writeErrors: any[] = err?.writeErrors || [];
          const onlyDuplicates =
            writeErrors.length > 0
              ? writeErrors.every((w) => (w.err?.code ?? w.code) === 11000)
              : err?.code === 11000;
          if (!onlyDuplicates) throw err;
          inserted = err.insertedDocs || [];
        }
        // Heartbeat so a slow fan-out is never mistaken for a stuck one.
        await Announcement.updateOne({ _id: announcement._id }, { $set: { fanoutHeartbeatAt: new Date() } }, { timestamps: false });
        const io = getIO();
        if (io) {
          // One emit per recipient so each carries its own real notification _id.
          for (const n of inserted) {
            io.to(`user:${n.userId.toString()}`).emit('new_notification', {
              _id: n._id.toString(),
              announcementId: announcement._id.toString(),
              type: 'ANNOUNCEMENT',
              category: NotificationCategory.SYSTEM,
              title: announcement.title,
              message: announcement.body,
              priority: NotificationPriority.MEDIUM,
              isRead: false,
              createdAt: now.toISOString(),
            });
          }
        }
      };

      const cursor = User.find(filter).select('_id role').lean().cursor();
      for await (const u of cursor) {
        if (processed >= cap) {
          capped = true;
          logger.warn(`[Announcement] fan-out hit cap ${cap} for ${announcement._id}`);
          break;
        }
        batch.push(u as any);
        processed++;
        if (batch.length >= FANOUT_BATCH_SIZE) await flush();
      }
      await flush();
    }

    const deliveredCount = await Notification.countDocuments({ announcementId: announcement._id });
    await Announcement.updateOne({ _id: announcement._id }, { $set: { deliveredCount, fanoutStatus: 'done', capped } });
    await audit(announcement, 'ANNOUNCEMENT_FANOUT_COMPLETED', { deliveredCount, skipped: inactive, capped, cap });
    return deliveredCount;
  } catch (err: any) {
    logger.error(`[Announcement] fan-out failed for ${announcement._id}: ${err?.message || err}`);
    await Announcement.updateOne({ _id: announcement._id }, { $set: { fanoutStatus: 'failed', fanoutHeartbeatAt: new Date() } }).catch(
      () => undefined
    );
    return 0;
  }
}

/** Fire-and-forget scheduling used right after the 201 response. */
export function queueAnnouncementFanout(announcementId: string): void {
  setImmediate(() => {
    fanOutAnnouncement(announcementId).catch((err) =>
      logger.error(`[Announcement] fan-out crashed: ${err?.message || err}`)
    );
  });
}

/**
 * Atomically claim up to `max` announcements that need (re)delivery: 'pending' with a stale heartbeat
 * (crash / restart) or 'failed' with attempts left (retried after the same back-off). The heartbeat falls
 * back to updatedAt for rows that never recorded one.
 */
export async function claimStuckFanouts(now = new Date(), max = FANOUT_RESUME_PER_TICK): Promise<string[]> {
  const cutoff = new Date(now.getTime() - FANOUT_STUCK_MS);
  const stale = {
    $or: [{ fanoutHeartbeatAt: { $lt: cutoff } }, { fanoutHeartbeatAt: null, updatedAt: { $lt: cutoff } }],
  };
  const claimed: string[] = [];
  for (let i = 0; i < max; i++) {
    const a = await Announcement.findOneAndUpdate(
      {
        $and: [
          stale,
          {
            $or: [
              { fanoutStatus: 'pending' },
              { fanoutStatus: 'failed', fanoutAttempts: { $lt: FANOUT_MAX_ATTEMPTS } },
            ],
          },
        ],
      },
      { $set: { fanoutStatus: 'pending', fanoutHeartbeatAt: new Date() } },
      { sort: { updatedAt: 1 }, new: true, timestamps: false }
    );
    if (!a) break;
    claimed.push(a._id.toString());
  }
  return claimed;
}

/** Claim stuck fan-outs and run them to completion. Returns how many were resumed. */
export async function resumeStuckFanouts(now = new Date(), max = FANOUT_RESUME_PER_TICK): Promise<number> {
  const ids = await claimStuckFanouts(now, max);
  for (const id of ids) await fanOutAnnouncement(id);
  return ids.length;
}

/** Claim stuck fan-outs and run them detached so the caller (cron tick) is never blocked by delivery. */
export async function resumeStuckFanoutsInBackground(now = new Date(), max = FANOUT_RESUME_PER_TICK): Promise<number> {
  const ids = await claimStuckFanouts(now, max);
  for (const id of ids) {
    fanOutAnnouncement(id).catch((err) => logger.error(`[Announcement] resumed fan-out crashed: ${err?.message || err}`));
  }
  return ids.length;
}

/** Delete UNREAD delivered copies of announcements that have expired. Read copies are kept. */
export async function cleanupExpiredAnnouncementNotifications(now = new Date()): Promise<number> {
  const expiredIds = await Announcement.find({ expiresAt: { $lte: now } }).distinct('_id');
  if (expiredIds.length === 0) return 0;
  const res = await Notification.deleteMany({ announcementId: { $in: expiredIds }, isRead: false });
  return res.deletedCount ?? 0;
}
