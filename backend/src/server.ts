import http from 'http';
import { Ride } from './models/ride.model.js';
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { initializeSocket } from './socket.js';
import { RecurringTemplateService } from './services/recurringTemplate.service.js';
import { RideBookingService } from './services/rideBooking.service.js';
import { RideCronService } from './services/rideCron.service.js';
import { BOARDING_CONFIG, validateBoardingConfig } from './config/boarding.js';

const server = http.createServer(app);
export const io = initializeSocket(server);

const startServer = async () => {
  try {
    // Fail fast in production if security-critical secrets are missing.
    validateBoardingConfig();

    await connectDB();
    await Ride.init();

    // Physically migrate any legacy non-zero price records in MongoDB to strict zero-cost
    try {
      await Ride.collection.updateMany({ pricePerSeat: { $ne: 0 } }, { $set: { pricePerSeat: 0 } });
      const { RecurringTemplate } = await import('./models/recurringTemplate.model.js');
      await RecurringTemplate.collection.updateMany({ pricePerSeat: { $ne: 0 } }, { $set: { pricePerSeat: 0 } });
      logger.info('✅ Strict Zero-Cost DB Migration verified: all rides and recurring templates physically set to pricePerSeat = 0');
    } catch (migErr: any) {
      logger.warn(`[Zero-Cost Migration Notice] ${migErr?.message || migErr}`);
    }

    // Start background recurring commute generator and catch up rolling window
    RecurringTemplateService.startRecurringCommuteScheduler();

    // Reconcile any orphaned ride requests from previous server restarts
    RideBookingService.reconcileOrphanedRequests().catch((err) => {
      logger.warn(`[Startup Reconciliation] Error reconciling orphaned requests: ${err.message}`);
    });
    const reconcileInterval = setInterval(() => {
      RideBookingService.reconcileOrphanedRequests().catch((err) => {
        logger.warn(`[Periodic Reconciliation] Error reconciling orphaned requests: ${err.message}`);
      });
    }, 5 * 60 * 1000);
    reconcileInterval.unref();

    // Expire rides whose start window has closed, so stale rides stop showing in search/radar.
    // (This job existed but was never scheduled before.)
    const expireStale = () =>
      RideCronService.autoExpireOutdatedRides(BOARDING_CONFIG.RIDE_START_WINDOW_LATE_MINUTES).catch((err) => {
        logger.warn(`[Ride Expiry] ${err?.message || err}`);
      });
    void expireStale();
    const expiryInterval = setInterval(expireStale, 5 * 60 * 1000);
    expiryInterval.unref();

    // SOS alert emails that failed are retried with backoff (M4; the reporter sees each attempt).
    // Only while SOS is on: the college switched it off on 9 Dec 2026 (SOS_ENABLED, config/sos.ts).
    const { sosEnabled } = await import('./config/sos.js');
    if (sosEnabled()) {
      const { SosService } = await import('./services/sos.service.js');
      const sosEmailRetry = setInterval(() => {
        SosService.retryFailedAlertEmails().catch((err) => logger.warn(`[SOS Email Retry] ${err?.message || err}`));
      }, 60 * 1000);
      sosEmailRetry.unref();
    } else {
      logger.info('[SOS] Switched off (college decision); SOS_ENABLED=true turns it back on.');
    }

    // M6 live commute: offer/request expiry, stale sessions, phase changes (every 10 s, only while on).
    const { liveCommuteEnabled } = await import('./config/liveCommute.js');
    if (liveCommuteEnabled()) {
      const { LiveSweeper } = await import('./services/liveSweeper.service.js');
      LiveSweeper.start();
      logger.info('[Live commute] On (LIVE_COMMUTE_ENABLED=true): sweeper every 10 s.');
    } else {
      logger.info('[Live commute] Off; LIVE_COMMUTE_ENABLED=true turns it on.');
    }

    // Private documents: delete photos 30 days after their review decision; clear failed temp uploads.
    const { DocumentStore } = await import('./services/documentStore.service.js');
    const documentHousekeeping = () =>
      DocumentStore.purgeExpired().catch((err) => logger.warn(`[Document Retention] ${err?.message || err}`));
    const tempSweep = () => DocumentStore.sweepTemp().catch((err) => logger.warn(`[Upload Temp Sweep] ${err?.message || err}`));
    void documentHousekeeping();
    void tempSweep();
    const documentInterval = setInterval(documentHousekeeping, 6 * 60 * 60 * 1000);
    documentInterval.unref();
    const tempSweepInterval = setInterval(tempSweep, 10 * 60 * 1000);
    tempSweepInterval.unref();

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

