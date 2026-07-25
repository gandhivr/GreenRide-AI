import { Router } from 'express';
import { StudentMasterController } from '../controllers/studentMaster.controller.js';
import { upload } from '../middleware/upload.middleware.js';

const router = Router();

router.post('/import', upload.single('file'), StudentMasterController.importAttendanceSheet);
router.get('/', StudentMasterController.listStudents);

export default router;
