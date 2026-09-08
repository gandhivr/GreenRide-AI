import { Router } from 'express';
import { VerificationController } from '../controllers/verification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { UserRole } from '../models/user.model.js';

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

router.get('/pending', authenticate, authorizeRoles(UserRole.ADMIN), VerificationController.getPendingVerifications);
router.post('/approve/:userId', authenticate, authorizeRoles(UserRole.ADMIN), VerificationController.approveStudent);
router.post('/reject/:userId', authenticate, authorizeRoles(UserRole.ADMIN), VerificationController.rejectStudent);

export default router;
