import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  processOutbox,
} from '../controllers/notification.controller.js';

const router = Router();

router.get('/notifications', authenticate, getMyNotifications);
router.patch('/notifications/read-all', authenticate, markAllNotificationsAsRead);
router.patch('/notifications/:id/read', authenticate, markNotificationAsRead);
router.delete('/notifications/:id', authenticate, deleteNotification);
router.post('/notifications/outbox/process', authenticate, processOutbox);

export default router;
