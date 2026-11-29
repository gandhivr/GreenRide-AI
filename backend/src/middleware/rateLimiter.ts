import rateLimit from 'express-rate-limit';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'development' ? 5000 : 20, // High limit for local development testing
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'development', // Bypass rate limiter in development mode
});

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
