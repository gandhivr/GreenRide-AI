import rideBookingRoutes from './routes/rideBooking.routes.js';
import rideExecutionRoutes from './routes/rideExecution.routes.js';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import { env } from './config/env.js';
import { sendResponse } from './utils/response.util.js';
import { errorHandler } from './middleware/error.middleware.js';
import { authRoutes } from './routes/auth.routes.js';
import studentMasterRoutes from './routes/studentMaster.routes.js';
import verificationRoutes from './routes/verification.routes.js';
import driverVerificationRoutes from './routes/driverVerification.routes.js';
import rideRoutes from './routes/ride.routes.js';
import sosRoutes from './routes/sos.routes.js';
import rideTrackingRoutes from './routes/rideTracking.routes.js';
import chatRoutes from './routes/chat.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import leaderboardRoutes from './routes/leaderboard.routes.js';
import adminRoutes from './routes/admin.routes.js';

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
      if (!origin || /^http:\/\/localhost:\d+$/.test(origin) || origin === env.CLIENT_URL) {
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

// Static uploads directory for local file fallback
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Base Health Route
app.get('/health', (_req: Request, res: Response) => {
  sendResponse(res, 200, 'GreenRide AI Backend is healthy', { status: 'ok' });
});

// API Routes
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


// Global Error Handler
app.use(errorHandler);

export default app;
