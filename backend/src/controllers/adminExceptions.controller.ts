import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { AffiliationService } from '../services/affiliation.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';

/** M5 / A4: the reviewer exceptions queue and campus-access decisions (System Admin + Reviewer). */
export class AdminExceptionsController {
  /** GET /api/admin/exceptions?kind=all|id_review|driver_review|affiliation_pending|reupload_required */
  static list = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const result = await AffiliationService.listExceptions({ kind: req.query.kind, page: req.query.page, limit: req.query.limit });
    sendResponse(res, 200, 'Exceptions queue', result);
  });

  /** PUT /api/admin/users/:id/affiliation { campusIds, instituteCode?, reason } */
  static assign = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const result = await AffiliationService.assign(String(req.user!._id), String(req.params.id), req.body ?? {}, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || '',
    });
    sendResponse(res, 200, 'Campus access confirmed', result);
  });

  /** DELETE /api/admin/users/:id/affiliation { reason } - reject a request or withdraw access. */
  static clear = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const result = await AffiliationService.clear(String(req.user!._id), String(req.params.id), req.body ?? {}, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || '',
    });
    sendResponse(res, 200, result.action === 'AFFILIATION_REVOKED' ? 'Campus access withdrawn' : 'Campus access request rejected', result);
  });
}
