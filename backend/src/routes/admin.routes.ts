import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { UserRole } from '../models/user.model.js';
import { getAdminAnalytics } from '../controllers/analytics.controller.js';

const router = Router();

router.get('/admin/analytics', authenticate, authorize(UserRole.ADMIN), getAdminAnalytics);

export default router;
