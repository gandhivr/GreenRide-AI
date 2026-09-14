import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { Notification } from '../models/notification.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * GET /api/notifications
 * Paginated list of user notifications
 */
export const getMyNotifications = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const skip = (page - 1) * limit;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Notification.countDocuments({ userId: user._id }),
    Notification.countDocuments({ userId: user._id, isRead: false }),
  ]);

  sendResponse(res, 200, 'Notifications retrieved successfully', {
    notifications,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      unreadCount,
    },
  });
});

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
export const markNotificationAsRead = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const { id } = req.params;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  const notification = await Notification.findOne({ _id: id, userId: user._id });
  if (!notification) {
    throw new ApiError(404, 'Notification not found or access denied');
  }

  notification.isRead = true;
  await notification.save();

  sendResponse(res, 200, 'Notification marked as read', { notification });
});

/**
 * PATCH /api/notifications/read-all
 * Mark all user notifications as read
 */
export const markAllNotificationsAsRead = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  await Notification.updateMany({ userId: user._id, isRead: false }, { $set: { isRead: true } });

  sendResponse(res, 200, 'All notifications marked as read', { success: true });
});
