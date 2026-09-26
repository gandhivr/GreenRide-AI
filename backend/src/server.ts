import http from 'http';
import { Ride } from './models/ride.model.js';
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { initializeSocket } from './socket.js';

const server = http.createServer(app);
export const io = initializeSocket(server);

const startServer = async () => {
  try {
    await connectDB();
    await Ride.init();
    
    server.listen(env.PORT, () => {
      logger.info(`🚀 GreenRide AI Backend & Realtime Socket.io running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

