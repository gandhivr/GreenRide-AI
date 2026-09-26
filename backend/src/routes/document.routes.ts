import { Router } from 'express';
import { DocumentController } from '../controllers/document.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Protected document retrieval route
router.get('/serve', authenticate, DocumentController.serveDocument);

export default router;
