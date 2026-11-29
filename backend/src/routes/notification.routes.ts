import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { AdminRole } from '../models/user.model.js';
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
// Operational job trigger — system admins only (any student could previously spam email/SMS retries).
router.post('/notifications/outbox/process', authenticate, requireAdminRole(AdminRole.SYSTEM_ADMIN), processOutbox);

export default router;
