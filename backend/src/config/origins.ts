import { env } from './env.js';

/**
 * CORS origin allowlist shared by Express (app.ts) and Socket.io (socket.ts).
 * Lives in its own module so socket.ts doesn't import app.ts — that circular import made
 * route modules undefined when anything imported a route before app.ts.
 */
const stripSlash = (v: string) => v.trim().replace(/\/+$/, '');

/** Exact production origins. No wildcards: anyone can register greenride-ai-*.vercel.app. */
const PRODUCTION_ORIGIN = 'https://greenride-ai.vercel.app';

export const isAllowedOrigin = (origin?: string): boolean => {
  // Decided at call time (not import time) so it can be tested and follows runtime env.
  const isProd = (process.env.NODE_ENV || env.NODE_ENV) === 'production';
  if (!origin) return true; // Direct server-to-server or mobile native requests without origin header
  if (origin === 'null') {
    return !isProd;
  }

  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanClientUrl = env.CLIENT_URL ? stripSlash(env.CLIENT_URL) : '';

  if (cleanClientUrl && cleanOrigin === cleanClientUrl) return true;

  const extra = (process.env.EXTRA_ALLOWED_ORIGINS || '')
    .split(',')
    .map(stripSlash)
    .filter(Boolean);
  if (extra.includes(cleanOrigin)) return true;

  // Localhost on any port (HTTP & HTTPS)
  if (/^https?:\/\/localhost(:\d+)?$/i.test(cleanOrigin)) return true;

  // 127.0.0.1 loopback on any port (HTTP & HTTPS)
  if (/^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(cleanOrigin)) return true;

  // Local network IPs (mobile testing over Wi-Fi / LAN) and Cloudflare quick tunnels are
  // development conveniences only: anyone can create a *.trycloudflare.com URL, so trusting
  // it in production (with credentials) would let any site call the API as the user.
  if (!isProd) {
    if (/^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(cleanOrigin)) {
      return true;
    }
    if (/^https?:\/\/([a-z0-9-]+\.)*trycloudflare\.com(:\d+)?$/i.test(cleanOrigin)) {
      return true;
    }
  }

  // Capacitor native shells (Android serves from https://localhost, iOS from capacitor://localhost)
  if (/^capacitor:\/\/localhost$/i.test(cleanOrigin)) return true;

  // GreenRide Vercel production (exact). Preview URLs must be listed in EXTRA_ALLOWED_ORIGINS.
  if (cleanOrigin.toLowerCase() === PRODUCTION_ORIGIN) return true;

  // In non-production environments, allow origins to facilitate local testing & live demos
  if (!isProd) {
    return true;
  }

  return false;
};
