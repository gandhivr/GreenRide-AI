import { Request, Response } from 'express';
import { AdminUsersService } from '../services/adminUsers.service.js';
import { DemoAccountsService } from '../services/demoAccounts.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { sendResponse } from '../utils/response.util.js';

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

export class AdminUsersController {
  /** GET /api/admin/users?q=&role=&status=&page=&limit= */
  static list = catchAsync(async (req: Request, res: Response) => {
    const result = await AdminUsersService.listUsers({
      q: str(req.query.q),
      role: str(req.query.role),
      status: str(req.query.status),
      page: req.query.page,
      limit: req.query.limit,
    });
    sendResponse(res, 200, 'Users', result);
  });

  /** GET /api/admin/users/:id */
  static detail = catchAsync(async (req: Request, res: Response) => {
    const result = await AdminUsersService.getUserDetail(String(req.params.id), effectiveAdminRole(req.user!));
    sendResponse(res, 200, 'User retrieved', result);
  });

  /** GET /api/admin/demo-accounts: which demo/test accounts would be removed. Changes nothing. */
  static demoAccounts = catchAsync(async (req: Request, res: Response) => {
    sendResponse(res, 200, 'Demo accounts', await DemoAccountsService.preview(req.user!._id.toString()));
  });

  /** POST /api/admin/demo-accounts/remove  { ids }  the accounts the admin confirmed in that list */
  static removeDemoAccounts = catchAsync(async (req: Request, res: Response) => {
    const result = await DemoAccountsService.remove(req.user!._id.toString(), req.body?.ids, req.ip);
    sendResponse(res, 200, 'Demo accounts removed', result);
  });
}
