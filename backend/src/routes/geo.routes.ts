import { Router } from 'express';
import { GeoController } from '../controllers/geo.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { geoSearchSchema, geoReverseSchema, geoRouteSchema } from '../validations/geo.validation.js';

const router = Router();

router.get('/campus', GeoController.campus);
router.get('/search', validate(geoSearchSchema), GeoController.search);
router.get('/reverse', validate(geoReverseSchema), GeoController.reverse);
router.get('/route', validate(geoRouteSchema), GeoController.route);

export default router;
