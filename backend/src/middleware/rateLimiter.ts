import type { Request, RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';

/*
 * Auth limits are split by purpose (S6). One shared 20-per-15-min bucket per IP covered sign-in,
 * codes, resets AND automatic token refresh, so a campus Wi-Fi (hundreds of students behind one
 * IP) could be locked out by a handful of typos. Now: brute-force limits are per account, refresh
 * has its own large bucket, and each purpose also has a generous per-network ceiling.
 * Development skips limits (local testing); tests and production enforce them.
 */
const FIFTEEN_MIN = 15 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const inDevelopment = () => process.env.NODE_ENV === 'development';
const ipOf = (req: Request) => String(req.ip ?? 'unknown');
const emailOf = (req: Request) => String((req.body as any)?.email ?? '').trim().toLowerCase() || 'no-email';

function limiter(name: string, windowMs: number, max: number, key: (req: Request) => string): RequestHandler {
  return rateLimit({
    windowMs,
    max,
    keyGenerator: (req) => `${name}:${key(req)}`,
    message: { success: false, message: 'Too many attempts. Please wait a few minutes and try again.' },
    standardHeaders: true,
    legacyHeaders: false,
    skip: inDevelopment,
  });
}

/** Sign-in: 10 tries per account per network per 15 min; 300 per network as a ceiling. */
export const loginRateLimiter: RequestHandler[] = [
  limiter('login-account', FIFTEEN_MIN, 10, (req) => `${ipOf(req)}:${emailOf(req)}`),
  limiter('login-network', FIFTEEN_MIN, 300, ipOf),
];

/** One-time codes (verify, resend, forgot, reset, MFA): 10 per account per 15 min; 300 per network. */
export const codeRateLimiter: RequestHandler[] = [
  limiter('code-account', FIFTEEN_MIN, 10, emailOf),
  limiter('code-network', FIFTEEN_MIN, 300, ipOf),
];

/** Registration: 5 per email per 15 min; 300 per network per hour (a whole class signing up). */
export const registerRateLimiter: RequestHandler[] = [
  limiter('register-account', FIFTEEN_MIN, 5, emailOf),
  limiter('register-network', HOUR, 300, ipOf),
];

/** Automatic token refresh: its own bucket, sized for many signed-in students on one network. */
export const refreshRateLimiter: RequestHandler = limiter('refresh-network', FIFTEEN_MIN, 600, ipOf);

/** Backwards-compatible name for code-style endpoints. */
export const authRateLimiter = codeRateLimiter;

/**
 * Admin two-factor codes (N43): keyed by the account the SIGNED step-2/access token names. The body
 * has no email, so the generic code limiter put every admin on a network into one 10-try bucket -
 * one typo-prone admin (or anyone spamming) locked all of them out. A token that does not verify is
 * keyed by network only, so it cannot burn another admin's tries.
 */
function mfaSubject(req: Request): string {
  const header = req.headers.authorization;
  const token = (req.body as any)?.mfaToken || (header?.startsWith('Bearer ') ? header.slice(7) : '');
  const secret = process.env.JWT_ACCESS_SECRET;
  if (token && secret) {
    try {
      const decoded = jwt.verify(String(token), secret) as { userId?: string };
      if (decoded?.userId) return `user:${decoded.userId}`;
    } catch {
      /* fall through */
    }
  }
  return `ip:${ipOf(req)}`;
}
export const mfaRateLimiter: RequestHandler[] = [
  limiter('mfa-account', FIFTEEN_MIN, 10, mfaSubject),
  limiter('mfa-network', FIFTEEN_MIN, 300, ipOf),
];

/**
 * Limiter for /api/geo (proxies the paid Geoapify key). Keyed per authenticated user (falls back to IP).
 * Deliberately NOT skipped in development/test. Max is read per request so tests can lower it via
 * GEO_RATE_LIMIT_MAX.
 */
export const geoRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: () => Number(process.env.GEO_RATE_LIMIT_MAX) || 120,
  keyGenerator: (req) => {
    const userId = (req as any).user?._id;
    return userId ? `user:${String(userId)}` : `ip:${req.ip ?? 'unknown'}`;
  },
  message: {
    success: false,
    message: 'Too many map requests, please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
