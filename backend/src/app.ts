import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { env } from './config/env.js';
import { isAllowedOrigin } from './config/origins.js';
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
import adminInsightsRoutes from './routes/adminInsights.routes.js';
import adminRidesRoutes from './routes/adminRides.routes.js';
import documentRoutes from './routes/document.routes.js';
import readinessRoutes from './routes/readiness.routes.js';
import commuteRoutes from './routes/commute.routes.js';
import liveCommuteRoutes from './routes/liveCommute.routes.js';
import geoRoutes from './routes/geo.routes.js';
import { authenticate } from './middleware/auth.middleware.js';
import { geoRateLimiter } from './middleware/rateLimiter.js';

const app: Application = express();

// Trust reverse proxy (Render, Vercel, Cloudflare) so req.ip accurately reflects the client IP
app.set('trust proxy', 1);

// Security Middlewares
app.use(compression());
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// isAllowedOrigin lives in config/origins.ts (shared with socket.ts, avoids a circular import).
export { isAllowedOrigin };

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
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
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
// M6 live commute (go online, Ride now, offers): before the booking routes, behind LIVE_COMMUTE_ENABLED.
app.use('/api', liveCommuteRoutes);
app.use('/api', rideBookingRoutes);
app.use('/api', rideExecutionRoutes);
app.use('/api/rides', rideRoutes);
app.use('/api', sosRoutes);
app.use('/api', rideTrackingRoutes);
app.use('/api', chatRoutes);
app.use('/api', notificationRoutes);
app.use('/api', leaderboardRoutes);
app.use('/api', adminRoutes);
app.use('/api', adminInsightsRoutes);
app.use('/api', adminRidesRoutes);
// Commute routes live under /api/commute (what the frontend calls). The bare /api mount is kept
// only for legacy callers (backend scripts use /api/saved-routes).
app.use('/api/commute', commuteRoutes);
app.use('/api', commuteRoutes);
// Map/address search consumes the server's paid Geoapify key: login + per-user rate limit required.
app.use('/api/geo', authenticate, geoRateLimiter, geoRoutes);

// Global Error Handler
app.use(errorHandler);

export default app;
