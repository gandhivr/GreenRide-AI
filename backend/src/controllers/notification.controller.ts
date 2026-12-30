import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { NotificationService } from '../services/notification.service.js';
import { NotificationCategory } from '../models/notification.model.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';

/**
 * GET /api/notifications
 * Paginated list of user in-app notifications with category filter & unread counts
 */
export const getMyNotifications = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 20));
  const rawCategory = typeof req.query.category === 'string' ? req.query.category : undefined;
  const allowedCategories = Object.values(NotificationCategory) as string[];
  const category =
    rawCategory && allowedCategories.includes(rawCategory)
      ? (rawCategory as NotificationCategory)
      : undefined;
  const isRead = req.query.isRead !== undefined ? req.query.isRead === 'true' : undefined;

  const result = await NotificationService.getNotifications(user._id.toString(), {
    page,
    limit,
    category,
    isRead,
  });

  sendResponse(res, 200, 'Notifications retrieved successfully', {
    ...result,
    unreadCount: result.pagination.unreadCount,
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

  const notification = await NotificationService.markAsRead(user._id.toString(), String(id));
  sendResponse(res, 200, 'Notification marked as read', { notification });
});

/**
 * PATCH /api/notifications/read-all
 * Mark all user notifications as read
 */
export const markAllNotificationsAsRead = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  const result = await NotificationService.markAllAsRead(user._id.toString());
  sendResponse(res, 200, 'All notifications marked as read', { success: true, ...result });
});

/**
 * DELETE /api/notifications/:id
 * Delete / archive single notification with authorization check
 */
export const deleteNotification = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const { id } = req.params;
  if (!user) throw new ApiError(401, 'User is not authenticated');

  await NotificationService.deleteNotification(user._id.toString(), String(id));
  sendResponse(res, 200, 'Notification deleted successfully', { success: true });
});

/**
 * POST /api/notifications/outbox/process
 * Internal/Operator trigger to process pending/retryable outbox notifications
 */
export const processOutbox = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const result = await NotificationService.processOutboxRetries();
  sendResponse(res, 200, 'Outbox retries processed', result);
});
