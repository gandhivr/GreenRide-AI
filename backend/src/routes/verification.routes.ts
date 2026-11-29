import { Router } from 'express';
import { VerificationController } from '../controllers/verification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { upload } from '../middleware/upload.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { UserRole, AdminRole } from '../models/user.model.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';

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

// The review queue exposes student ID card images and OCR text: System Admins and
// Verification Reviewers only (owner decision: ID documents are not for other admin roles).
const reviewStudents = requireAdminRole(AdminRole.VERIFICATION_REVIEWER, AdminRole.SYSTEM_ADMIN);
router.get('/pending', authenticate, authorizeRoles(UserRole.ADMIN), reviewStudents, VerificationController.getPendingVerifications);
router.post('/approve/:userId', authenticate, authorizeRoles(UserRole.ADMIN), reviewStudents, VerificationController.approveStudent);
router.post('/reject/:userId', authenticate, authorizeRoles(UserRole.ADMIN), reviewStudents, VerificationController.rejectStudent);

export default router;
