import { Router } from 'express';
import { StudentMasterController } from '../controllers/studentMaster.controller.js';
import { upload } from '../middleware/upload.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { UserRole } from '../models/user.model.js';

const router = Router();
router.use(authenticate, authorizeRoles(UserRole.ADMIN));

router.post('/import', upload.single('file'), StudentMasterController.importAttendanceSheet);
router.get('/', StudentMasterController.listStudents);

export default router;
