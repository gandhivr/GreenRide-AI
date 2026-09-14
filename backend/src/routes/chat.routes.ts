import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { getRideMessages } from '../controllers/chat.controller.js';

const router = Router();

router.get('/rides/:rideId/messages', authenticate, getRideMessages);

export default router;
