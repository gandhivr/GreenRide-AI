import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

const startServer = async () => {
  try {
    await connectDB();
    
    app.listen(env.PORT, () => {
      logger.info(`🚀 GreenRide AI Backend running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
