import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth.middleware.js';
import { UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { ApiError } from '../utils/ApiError.util.js';

/**
 * Middleware: requireAdminRole
 * Enforces granular RBAC permissions on admin endpoints.
 * System Admin (SYSTEM_ADMIN) has overarching administrative authority.
 */
export const requireAdminRole = (...allowedRoles: AdminRole[]) => {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication token is required'));
    }

    if (req.user.accountStatus !== AccountStatus.ACTIVE) {
      return next(new ApiError(403, `Account access is ${req.user.accountStatus}`));
    }

    if (req.user.role !== UserRole.ADMIN) {
      return next(new ApiError(403, 'Administrator access required'));
    }

    // Fail closed: enforce least-privilege default if no explicit adminRole is assigned
    const currentRole = effectiveAdminRole(req.user) ?? AdminRole.SUPPORT_OPERATOR;

    // SYSTEM_ADMIN possesses full permission override across all admin roles
    if (currentRole === AdminRole.SYSTEM_ADMIN) {
      return next();
    }

    if (!allowedRoles.includes(currentRole)) {
      return next(
        new ApiError(
          403,
          `Forbidden. Insufficient permissions for role '${currentRole}'. Requires one of: [${allowedRoles.join(', ')}]`
        )
      );
    }

    next();
  };
};
