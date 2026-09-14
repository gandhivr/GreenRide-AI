import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '../controllers/notification.controller.js';

const router = Router();

router.get('/notifications', authenticate, getMyNotifications);
router.patch('/notifications/read-all', authenticate, markAllNotificationsAsRead);
router.patch('/notifications/:id/read', authenticate, markNotificationAsRead);

export default router;
