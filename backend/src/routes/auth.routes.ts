import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { codeRateLimiter, loginRateLimiter, refreshRateLimiter, registerRateLimiter, mfaRateLimiter } from '../middleware/rateLimiter.js';
import {
  registerStudentSchema,
  registerDriverSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyOtpSchema,
  resendOtpSchema,
} from '../validators/auth.validator.js';

const router = Router();

// Apply rate limiter to sensitive authentication routes
router.use('/register', registerRateLimiter);
router.use('/login', loginRateLimiter);
router.use('/resend-otp', codeRateLimiter);
router.use('/verify-otp', codeRateLimiter);
// Password reset, token refresh and MFA were previously unthrottled (OTP brute-force risk).
router.use('/forgot-password', codeRateLimiter);
router.use('/reset-password', codeRateLimiter);
router.use('/refresh-token', refreshRateLimiter);
router.use('/mfa/verify', mfaRateLimiter); // same per-account limit as /admin/mfa/verify (N43)

router.post(
  '/register/student',
  validate(registerStudentSchema),
  AuthController.registerStudent
);

router.post(
  '/register/driver',
  validate(registerDriverSchema),
  AuthController.registerDriver
);

router.post('/login', validate(loginSchema), AuthController.login);

// Not behind authenticate: an expired access token must still be able to revoke its refresh token.
router.post('/logout', AuthController.logout);

router.post(
  '/forgot-password',
  validate(forgotPasswordSchema),
  AuthController.forgotPassword
);

router.post(
  '/resend-otp',
  validate(resendOtpSchema),
  AuthController.resendOtp
);

router.post(
  '/reset-password',
  validate(resetPasswordSchema),
  AuthController.resetPassword
);

router.post('/refresh-token', AuthController.refreshToken);

router.post(
  '/verify-otp',
  validate(verifyOtpSchema),
  AuthController.verifyOtp
);

import { AdminController } from '../controllers/admin.controller.js';
router.post('/mfa/verify', AdminController.verifyMfa);

router.get('/me', authenticate, AuthController.getMe);

// NOTE: the legacy POST /complete-student-onboarding route was removed — it let any logged-in
// user set themselves approved/active (bypassing admin rejection or suspension). Unused by the app.

router.get('/settings', authenticate, AuthController.getUserSettings);
router.patch('/settings', authenticate, AuthController.updateUserSettings);
router.post('/sessions/revoke-others', authenticate, AuthController.revokeOtherSessions);

export const authRoutes = router;
