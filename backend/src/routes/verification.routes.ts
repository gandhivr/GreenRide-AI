import { Router } from 'express';
import { VerificationController } from '../controllers/verification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = Router();

router.post(
  '/upload-id',
  authenticate,
  upload.fields([
    { name: 'front', maxCount: 1 },
    { name: 'back', maxCount: 1 },
    { name: 'idCardFront', maxCount: 1 },
    { name: 'idCardBack', maxCount: 1 },
  ]),
  VerificationController.uploadIdCard
);

router.get('/pending', VerificationController.getPendingVerifications);
router.post('/approve/:userId', VerificationController.approveStudent);
router.post('/reject/:userId', VerificationController.rejectStudent);

export default router;
