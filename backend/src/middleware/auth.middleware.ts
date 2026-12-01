import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError.util.js';
import { verifyAccessToken } from '../utils/jwt.util.js';
import { User, UserRole, IUser } from '../models/user.model.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { isAccountActive } from '../services/accessPolicy.service.js';
import { mustEnrollMfa } from '../services/mfa.service.js';

/** The only calls an admin who still has to set up two-factor may make (S4). */
const MFA_ENROLMENT_PATHS = new Set(['/api/admin/mfa/setup', '/api/auth/me']);

export interface AuthenticatedRequest extends Request {
  user?: IUser;
}

export const authenticate = catchAsync(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    let token: string | undefined;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return next(new ApiError(401, 'Authentication token is required'));
    }

    try {
      const decoded = verifyAccessToken(token);

      if (decoded.isMfaPending) {
        return next(new ApiError(401, 'MFA verification is pending. Please complete two-factor authentication.'));
      }

      const user = await User.findById(decoded.userId);

      if (!user) {
        return next(new ApiError(401, 'User belonging to this token no longer exists'));
      }

      if (!user.isVerified) {
        return next(new ApiError(403, 'Email verification is required before accessing GreenRide'));
      }

      if (!isAccountActive(user)) {
        return next(new ApiError(403, `Account access is ${user.accountStatus}`));
      }

      if (user.mfaEnabled && !decoded.mfaVerified) {
        return next(new ApiError(401, 'Two-factor authentication is required for this account. Please complete MFA verification.'));
      }

      if (
        user.sessionsRevokedAt &&
        decoded.iat &&
        decoded.tokenVersion === undefined &&
        new Date(decoded.iat * 1000) < user.sessionsRevokedAt
      ) {
        return next(new ApiError(401, 'Session has been invalidated. Please log in again.'));
      }

      if (user.tokenVersion !== undefined && user.tokenVersion > 0 && (decoded.tokenVersion ?? 0) < user.tokenVersion) {
        return next(new ApiError(401, 'Session has been revoked. Please log in again.'));
      }

      if (mustEnrollMfa(user) && !MFA_ENROLMENT_PATHS.has(req.originalUrl.split('?')[0])) {
        return next(ApiError.withCode(403, 'Set up two-factor authentication to continue.', 'MFA_ENROLLMENT_REQUIRED'));
      }

      req.user = user;
      next();
    } catch (_error) {
      return next(new ApiError(401, 'Invalid or expired access token'));
    }
  }
);

export const authorize = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new ApiError(401, 'User is not authenticated'));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `User role '${req.user.role}' is not authorized to access this route`
        )
      );
    }

    next();
  };
};
