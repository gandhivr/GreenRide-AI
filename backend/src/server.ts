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

    // In production, multi-document ACID transactions are strictly required.
    const { checkTransactionSupport } = await import('./config/db.js');
    const transactionsSupported = await checkTransactionSupport();
    if (!transactionsSupported) {
      if (env.NODE_ENV === 'production') {
        logger.error('CRITICAL: Production startup failed: MongoDB multi-document transactions (replica set) are unavailable. Multi-document operations require replica set transactions.');
        process.exit(1);
      } else {
        logger.warn('⚠️ [Development Notice] MongoDB replica set transactions unavailable. Standalone fallback enabled for local developer convenience.');
      }
    } else {
      logger.info('✅ MongoDB multi-document replica set transactions verified and supported.');
    }
    
    server.listen(env.PORT, () => {
      logger.info(`🚀 GreenRide AI Backend & Realtime Socket.io running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

