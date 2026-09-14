import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { getLeaderboard, getAchievements } from '../controllers/leaderboard.controller.js';

const router = Router();

router.get('/leaderboard', authenticate, getLeaderboard);
router.get('/achievements', authenticate, getAchievements);

export default router;
