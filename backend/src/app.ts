import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error.middleware.js';
import { authRoutes } from './routes/auth.routes.js';
import studentMasterRoutes from './routes/studentMaster.routes.js';
import verificationRoutes from './routes/verification.routes.js';
import driverVerificationRoutes from './routes/driverVerification.routes.js';
import rideBookingRoutes from './routes/rideBooking.routes.js';
import rideExecutionRoutes from './routes/rideExecution.routes.js';
import rideRoutes from './routes/ride.routes.js';
import sosRoutes from './routes/sos.routes.js';
import rideTrackingRoutes from './routes/rideTracking.routes.js';
import chatRoutes from './routes/chat.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import leaderboardRoutes from './routes/leaderboard.routes.js';
import adminRoutes from './routes/admin.routes.js';
import documentRoutes from './routes/document.routes.js';
import readinessRoutes from './routes/readiness.routes.js';
import commuteRoutes from './routes/commute.routes.js';
import geoRoutes from './routes/geo.routes.js';

const app: Application = express();

// Trust reverse proxy (Render, Vercel, Cloudflare) so req.ip accurately reflects the client IP
app.set('trust proxy', 1);

// Security Middlewares
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

export const isAllowedOrigin = (origin?: string): boolean => {
  if (!origin) return true; // Direct server-to-server or mobile native requests without origin header
  if (origin === 'null') {
    return env.NODE_ENV !== 'production';
  }

  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanClientUrl = env.CLIENT_URL?.replace(/\/+$/, '');

  if (cleanClientUrl && cleanOrigin === cleanClientUrl) return true;

  // Localhost on any port (HTTP & HTTPS)
  if (/^https?:\/\/localhost(:\d+)?$/i.test(cleanOrigin)) return true;

  // 127.0.0.1 loopback on any port (HTTP & HTTPS)
  if (/^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(cleanOrigin)) return true;

  // Local network IPs (mobile testing over Wi-Fi / LAN) and Cloudflare quick tunnels are
  // development conveniences only: anyone can create a *.trycloudflare.com URL, so trusting
  // it in production (with credentials) would let any site call the API as the user.
  if (env.NODE_ENV !== 'production') {
    if (/^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(cleanOrigin)) {
      return true;
    }
    if (/^https?:\/\/([a-z0-9-]+\.)*trycloudflare\.com(:\d+)?$/i.test(cleanOrigin)) {
      return true;
    }
  }

  // Capacitor native shells (Android serves from https://localhost, iOS from capacitor://localhost)
  if (/^capacitor:\/\/localhost$/i.test(cleanOrigin)) return true;

  // GreenRide Vercel production and legitimate project deployment domains
  if (/^https:\/\/(greenride-ai(-[a-z0-9-]+)?\.vercel\.app)$/i.test(cleanOrigin)) {
    return true;
  }

  // In non-production environments, allow origins to facilitate local testing & live demos
  if (env.NODE_ENV !== 'production') {
    return true;
  }

  return false;
};

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
};
app.use(cors(corsOptions));
// Preflight must use the same allowlist (previously `cors()` allowed every origin here).
app.options('*', cors(corsOptions));

// Standard Body Parsers & Cookie Parser
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Operational Health & Readiness Endpoints
app.use('/', readinessRoutes);
app.use('/api', readinessRoutes);

// API Routes
app.use('/api/documents', documentRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/student-master', studentMasterRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/driver/verification', driverVerificationRoutes);
app.use('/api', rideBookingRoutes);
app.use('/api', rideExecutionRoutes);
app.use('/api/rides', rideRoutes);
app.use('/api', sosRoutes);
app.use('/api', rideTrackingRoutes);
app.use('/api', chatRoutes);
app.use('/api', notificationRoutes);
app.use('/api', leaderboardRoutes);
app.use('/api', adminRoutes);
app.use('/api', commuteRoutes);
app.use('/api/geo', geoRoutes);

// Global Error Handler
app.use(errorHandler);

export default app;
