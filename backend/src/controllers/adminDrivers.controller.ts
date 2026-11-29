import { Request, Response } from 'express';
import { AdminDriversService } from '../services/adminDrivers.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { sendResponse } from '../utils/response.util.js';

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

export class AdminDriversController {
  /** GET /api/admin/drivers?status=&q=&page=&limit= */
  static list = catchAsync(async (req: Request, res: Response) => {
    const result = await AdminDriversService.listDrivers({
      status: str(req.query.status),
      q: str(req.query.q),
      page: req.query.page,
      limit: req.query.limit,
    }, effectiveAdminRole(req.user!));
    sendResponse(res, 200, 'Drivers retrieved', result);
  });

  /** GET /api/admin/drivers/:userId */
  static detail = catchAsync(async (req: Request, res: Response) => {
    const result = await AdminDriversService.getDriverDetail(String(req.params.userId), effectiveAdminRole(req.user!));
    sendResponse(res, 200, 'Driver retrieved', result);
  });
}
