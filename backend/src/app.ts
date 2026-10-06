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

// Security Middlewares
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || /^http:\/\/localhost:\d+$/.test(origin) || origin === env.CLIENT_URL ||
  /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);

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
