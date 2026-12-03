import mongoose from 'mongoose';
import {
  Notification,
  INotification,
  NotificationCategory,
  NotificationChannel,
  NotificationPriority,
  DeliveryStatus,
} from '../models/notification.model.js';
import { User, IUser } from '../models/user.model.js';
import { EmailService } from './email.service.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { getIO } from '../socket.js';

export interface PublishNotificationInput {
  userId: string | mongoose.Types.ObjectId;
  title: string;
  message: string;
  category?: NotificationCategory;
  channels?: NotificationChannel[];
  priority?: NotificationPriority;
  actionUrl?: string;
  dedupKey?: string;
  metadata?: Record<string, any>;
  session?: mongoose.ClientSession;
}

export interface GetNotificationsFilter {
  page?: number;
  limit?: number;
  category?: NotificationCategory;
  isRead?: boolean;
}

/**
 * Redact sensitive data from notification texts and payloads
 * Prevents raw 6-digit OTP codes, passwords, bearer tokens, or full documents from leaking.
 */
export function sanitizeNotificationText(text: string): string {
  if (!text) return '';
  // Redact raw 6-digit OTP occurrences if framed as code or OTP
  let sanitized = text.replace(/(code is\s+)(\d{6})/gi, '$1[REDACTED]');
  sanitized = sanitized.replace(/(OTP is\s+)(\d{6})/gi, '$1[REDACTED]');
  sanitized = sanitized.replace(/\b([a-zA-Z0-9_\-\.]{30,})\b/g, '[REDACTED_SECRET]');
  return sanitized;
}

/**
 * Records that share the Notification collection but are NOT notifications for the user they are
 * stored under. A student-ID submission (STUDENT_VERIFICATION) is a reviewer's work item kept under
 * the STUDENT's id: the student must not list, count, mark or delete it (deleting it took a pending
 * submission out of the reviewer queue). Every query on behalf of the owner goes through ownedBy().
 */
export const REVIEWER_ONLY_NOTIFICATION_TYPES = ['STUDENT_VERIFICATION'] as const;

/** The notifications a user may see and change as their own. */
function ownedBy(userId: string): { userId: mongoose.Types.ObjectId; type: { $nin: string[] } } {
  return { userId: new mongoose.Types.ObjectId(userId), type: { $nin: [...REVIEWER_ONLY_NOTIFICATION_TYPES] } };
}

export class NotificationService {
  /**
   * Publish a durable notification to in-app drawer and optional external outbox (Email/SMS).
   * Enforces deduplication, user channel/category preferences, and content redaction.
   */
  static async publishNotification(
    input: PublishNotificationInput
  ): Promise<INotification | null> {
    const targetUserId = new mongoose.Types.ObjectId(input.userId);
    const category = input.category || NotificationCategory.SYSTEM;
    const priority = input.priority || NotificationPriority.MEDIUM;
    const channels = input.channels && input.channels.length > 0
      ? input.channels
      : [NotificationChannel.IN_APP];

    // 1. Content Sanitization Guard
    const cleanTitle = sanitizeNotificationText(input.title);
    const cleanMessage = sanitizeNotificationText(input.message);

    // 2. Deduplication Check
    if (input.dedupKey) {
      const recentWindow = new Date(Date.now() - 15 * 60 * 1000); // 15 minute deduplication window
      const existing = await Notification.findOne({
        userId: targetUserId,
        dedupKey: input.dedupKey,
        createdAt: { $gte: recentWindow },
      });
      if (existing) {
        logger.info(`[Notification] Deduplicated event '${input.dedupKey}' for user ${targetUserId}`);
        return null;
      }
    }

    // 3. User Notification Preferences Check
    const user = await User.findById(targetUserId).select('email notificationPreferences accountStatus isVerified');
    if (!user) {
      throw new ApiError(404, 'Notification recipient not found');
    }

    const prefs = user.notificationPreferences;
    // M7: SAFETY notifications are always created in the app, whatever the in-app switch says.
    const canReceiveInApp = category === NotificationCategory.SAFETY || prefs?.channels?.inApp !== false;
    const canReceiveEmail = prefs?.channels?.email !== false;

    // Check category preferences (SAFETY cannot be disabled for campus protection)
    let categoryAllowed = true;
    if (category !== NotificationCategory.SAFETY && prefs?.categories) {
      if (category === NotificationCategory.RIDE && prefs.categories.rideUpdates === false) categoryAllowed = false;
      if (category === NotificationCategory.COMMUTE && prefs.categories.commuteAlerts === false) categoryAllowed = false;
      if (category === NotificationCategory.SYSTEM && prefs.categories.systemAnnouncements === false) categoryAllowed = false;
    }

    if (!categoryAllowed) {
      logger.info(`[Notification] Suppressed event category '${category}' by user preferences for ${targetUserId}`);
      return null;
    }

    // 4. Create In-App Notification (Primary persistent record)
    let inAppNotification: INotification | null = null;
    if (channels.includes(NotificationChannel.IN_APP) && canReceiveInApp) {
      const docs = await Notification.create(
        [
          {
            userId: targetUserId,
            title: cleanTitle,
            message: cleanMessage,
            category,
            channel: NotificationChannel.IN_APP,
            deliveryStatus: DeliveryStatus.DELIVERED,
            priority,
            actionUrl: input.actionUrl || '',
            dedupKey: input.dedupKey,
            metadata: input.metadata || {},
            sentAt: new Date(),
            deliveredAt: new Date(),
            isRead: false,
          },
        ],
        input.session ? { session: input.session } : undefined
      );
      inAppNotification = docs[0];
      try {
        const io = getIO();
        if (io) {
          io.to(`user:${targetUserId.toString()}`).emit('new_notification', inAppNotification);
        }
      } catch {
        // Socket emission failure is non-blocking
      }
    }

    // 5. Outbox Email Delivery Dispatch
    if (channels.includes(NotificationChannel.EMAIL) && canReceiveEmail && categoryAllowed && user.email) {
      const emailOutbox = await Notification.create(
        [
          {
            userId: targetUserId,
            title: cleanTitle,
            message: cleanMessage,
            category,
            channel: NotificationChannel.EMAIL,
            deliveryStatus: DeliveryStatus.PENDING,
            priority,
            actionUrl: input.actionUrl || '',
            dedupKey: input.dedupKey ? `${input.dedupKey}_email` : undefined,
            metadata: input.metadata || {},
            retryCount: 0,
            maxRetries: 3,
            nextRetryAt: new Date(),
          },
        ],
        input.session ? { session: input.session } : undefined
      );

      // Trigger dispatch asynchronously outside transaction session
      setImmediate(async () => {
        try {
          const sent = await EmailService.sendNotificationEmail(
            user.email,
            cleanTitle,
            cleanMessage,
            input.actionUrl
          );
          if (sent) {
            await Notification.updateOne(
              { _id: emailOutbox[0]._id },
              { $set: { deliveryStatus: DeliveryStatus.SENT, sentAt: new Date() } }
            );
          } else {
            await Notification.updateOne(
              { _id: emailOutbox[0]._id },
              {
                $set: {
                  deliveryStatus: DeliveryStatus.FAILED,
                  retryCount: 1,
                  nextRetryAt: new Date(Date.now() + 60000), // 1 min backoff
                  errorMessage: 'SMTP delivery returned false',
                },
              }
            );
          }
        } catch (err: any) {
          await Notification.updateOne(
            { _id: emailOutbox[0]._id },
            {
              $set: {
                deliveryStatus: DeliveryStatus.FAILED,
                retryCount: 1,
                nextRetryAt: new Date(Date.now() + 60000),
                errorMessage: err.message || 'Email dispatch error',
              },
            }
          );
        }
      });
    }

    return inAppNotification;
  }

  /**
   * Process pending or retryable outbox notification records with exponential backoff
   */
  static async processOutboxRetries(): Promise<{ processed: number; succeeded: number; failed: number }> {
    const now = new Date();
    const pendingItems = await Notification.find({
      channel: NotificationChannel.EMAIL,
      deliveryStatus: { $in: [DeliveryStatus.PENDING, DeliveryStatus.FAILED] },
      $or: [{ nextRetryAt: { $lte: now } }, { nextRetryAt: { $exists: false } }],
      retryCount: { $lt: 3 },
    })
      .populate('userId', 'email')
      .limit(50);

    let succeeded = 0;
    let failed = 0;

    for (const item of pendingItems) {
      const recipientEmail = (item.userId as any)?.email;
      if (!recipientEmail) {
        item.deliveryStatus = DeliveryStatus.TERMINAL_FAILURE;
        item.errorMessage = 'Recipient user has no valid email';
        await item.save();
        failed++;
        continue;
      }

      try {
        const sent = await EmailService.sendNotificationEmail(
          recipientEmail,
          item.title,
          item.message,
          item.actionUrl
        );

        if (sent) {
          item.deliveryStatus = DeliveryStatus.SENT;
          item.sentAt = new Date();
          item.errorMessage = '';
          await item.save();
          succeeded++;
        } else {
          item.retryCount = (item.retryCount || 0) + 1;
          if (item.retryCount >= item.maxRetries) {
            item.deliveryStatus = DeliveryStatus.TERMINAL_FAILURE;
            item.errorMessage = 'Exceeded maximum retries';
          } else {
            item.deliveryStatus = DeliveryStatus.FAILED;
            item.nextRetryAt = new Date(Date.now() + Math.pow(2, item.retryCount) * 60000);
            item.errorMessage = 'SMTP dispatch failed on retry';
          }
          await item.save();
          failed++;
        }
      } catch (err: any) {
        item.retryCount = (item.retryCount || 0) + 1;
        if (item.retryCount >= item.maxRetries) {
          item.deliveryStatus = DeliveryStatus.TERMINAL_FAILURE;
          item.errorMessage = err.message || 'Exceeded maximum retries';
        } else {
          item.deliveryStatus = DeliveryStatus.FAILED;
          item.nextRetryAt = new Date(Date.now() + Math.pow(2, item.retryCount) * 60000);
          item.errorMessage = err.message || 'Retry dispatch exception';
        }
        await item.save();
        failed++;
      }
    }

    return { processed: pendingItems.length, succeeded, failed };
  }

  /**
   * Get user notifications with filtering and unread count
   */
  static async getNotifications(
    userId: string,
    filters: GetNotificationsFilter = {}
  ): Promise<{
    notifications: INotification[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      pages: number;
      unreadCount: number;
    };
  }> {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(50, Math.max(1, filters.limit || 20));
    const skip = (page - 1) * limit;

    const query: Record<string, any> = {
      ...ownedBy(userId),
      channel: NotificationChannel.IN_APP, // Drawer only displays in-app channel
    };

    if (filters.category) {
      query.category = filters.category;
    }

    if (filters.isRead !== undefined) {
      query.isRead = filters.isRead;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(query),
      Notification.countDocuments({
        ...ownedBy(userId),
        channel: NotificationChannel.IN_APP,
        isRead: false,
      }),
    ]);

    return {
      notifications,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
        unreadCount,
      },
    };
  }

  /**
   * Mark single notification as read
   */
  static async markAsRead(userId: string, notificationId: string): Promise<INotification> {
    if (!mongoose.isValidObjectId(notificationId)) {
      throw new ApiError(400, 'Invalid notification ID');
    }

    const notification = await Notification.findOne({ _id: notificationId, ...ownedBy(userId) });

    if (!notification) {
      throw new ApiError(404, 'Notification not found or access denied');
    }

    notification.isRead = true;
    notification.readAt = new Date();
    await notification.save();

    return notification;
  }

  /**
   * Mark all notifications as read for a user
   */
  static async markAllAsRead(userId: string): Promise<{ modifiedCount: number }> {
    const res = await Notification.updateMany(
      {
        ...ownedBy(userId),
        channel: NotificationChannel.IN_APP,
        isRead: false,
      },
      {
        $set: {
          isRead: true,
          readAt: new Date(),
        },
      }
    );

    return { modifiedCount: res.modifiedCount };
  }

  /**
   * Delete / Archive a notification with strict ownership verification
   */
  static async deleteNotification(userId: string, notificationId: string): Promise<boolean> {
    if (!mongoose.isValidObjectId(notificationId)) {
      throw new ApiError(400, 'Invalid notification ID');
    }

    const res = await Notification.deleteOne({ _id: notificationId, ...ownedBy(userId) });

    if (res.deletedCount === 0) {
      throw new ApiError(404, 'Notification not found or access denied');
    }

    return true;
  }
}
