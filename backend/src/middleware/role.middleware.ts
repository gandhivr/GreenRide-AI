import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth.middleware.js';
import { UserRole } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.util.js';

/**
 * Role Authorization Middleware
 * Restricts route access to specified UserRoles.
 */
export const authorizeRoles = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new ApiError(401, 'Authentication required');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new ApiError(
        403,
        `Access denied. Required role: [${allowedRoles.join(', ')}], but your role is ${req.user.role}`
      );
    }

    next();
  };
};
