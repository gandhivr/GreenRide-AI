import { Request, Response } from 'express';
import { AdminRidesService } from '../services/adminRides.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { sendResponse } from '../utils/response.util.js';

export class AdminRidesController {
  /** GET /api/admin/rides/live */
  static live = catchAsync(async (req: Request, res: Response) => {
    const result = await AdminRidesService.listLive(effectiveAdminRole(req.user!));
    sendResponse(res, 200, 'Live rides retrieved', result);
  });

  /** GET /api/admin/rides/:id */
  static detail = catchAsync(async (req: Request, res: Response) => {
    const result = await AdminRidesService.getDetail(
      String(req.params.id),
      effectiveAdminRole(req.user!),
      String(req.user!._id),
      req.ip
    );
    sendResponse(res, 200, 'Ride retrieved', result);
  });
}
