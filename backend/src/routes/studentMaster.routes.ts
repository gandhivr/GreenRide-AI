import { Router } from 'express';
import { StudentMasterController } from '../controllers/studentMaster.controller.js';
import { upload } from '../middleware/upload.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { UserRole, AdminRole } from '../models/user.model.js';
import { requireAdminRole } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate, authorizeRoles(UserRole.ADMIN));

// N12: the roster is personal data - System Admins import it; reviewers may look students up.
router.post('/import', requireAdminRole(AdminRole.SYSTEM_ADMIN), upload.single('file'), StudentMasterController.importAttendanceSheet);
router.get('/', requireAdminRole(AdminRole.SYSTEM_ADMIN, AdminRole.VERIFICATION_REVIEWER), StudentMasterController.listStudents);

export default router;
