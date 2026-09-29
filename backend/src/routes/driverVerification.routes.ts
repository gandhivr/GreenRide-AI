import { Router } from 'express';
import { DriverVerificationController } from '../controllers/driverVerification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { upload } from '../middleware/upload.middleware.js';
import { UserRole } from '../models/user.model.js';

const router = Router();

// Multi-file upload middleware helper for front & back documents
const multiDocUpload = upload.fields([
  { name: 'front', maxCount: 1 },
  { name: 'back', maxCount: 1 },
  { name: 'idCardFront', maxCount: 1 },
  { name: 'idCardBack', maxCount: 1 },
  { name: 'licenseFront', maxCount: 1 },
  { name: 'licenseBack', maxCount: 1 },
  { name: 'rcFront', maxCount: 1 },
  { name: 'rcBack', maxCount: 1 },
]);

/**
 * Driver Verification Flow Routes
 */
router.post('/student-id', authenticate, multiDocUpload, DriverVerificationController.uploadStudentId);
router.post('/student-id/confirm', authenticate, DriverVerificationController.confirmStudentId);

router.post('/license', authenticate, multiDocUpload, DriverVerificationController.uploadLicense);
router.post('/license/confirm', authenticate, DriverVerificationController.confirmLicense);

router.post('/rc', authenticate, multiDocUpload, DriverVerificationController.uploadRc);
router.post('/rc/confirm', authenticate, DriverVerificationController.confirmRc);

router.post('/submit', authenticate, DriverVerificationController.submitVerification);
router.get('/status', authenticate, DriverVerificationController.getStatus);
router.get('/details', authenticate, DriverVerificationController.getDetails);

import { requireAdminRole } from '../middleware/rbac.middleware.js';
import { AdminRole } from '../models/user.model.js';

router.get(
  '/admin/pending',
  authenticate,
  requireAdminRole(AdminRole.VERIFICATION_REVIEWER, AdminRole.SYSTEM_ADMIN),
  DriverVerificationController.getAdminPendingVerifications
);

router.post(
  '/admin/review',
  authenticate,
  requireAdminRole(AdminRole.VERIFICATION_REVIEWER, AdminRole.SYSTEM_ADMIN),
  DriverVerificationController.reviewDriverVerification
);

export default router;
