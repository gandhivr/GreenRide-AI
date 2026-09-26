import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { checkTransactionSupport } from '../config/db.js';
import { sendResponse } from '../utils/response.util.js';

const router = Router();

/**
 * GET /health (Liveness Probe)
 * Confirms process is alive and accepting HTTP traffic
 */
router.get('/health', (_req: Request, res: Response) => {
  sendResponse(res, 200, 'GreenRide AI Backend is healthy', {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /readiness (Readiness Probe)
 * Verifies database connection and multi-document transaction capabilities
 */
router.get('/readiness', async (_req: Request, res: Response) => {
  const dbConnected = mongoose.connection.readyState === 1;

  if (!dbConnected) {
    res.status(503).json({
      success: false,
      message: 'Database prerequisites satisfied check failed: database not connected',
      data: { status: 'unavailable', database: 'disconnected', transactions: 'unavailable' },
    });
    return;
  }

  const transactionsSupported = await checkTransactionSupport();

  if (!transactionsSupported) {
    res.status(503).json({
      success: false,
      message: 'Database prerequisites satisfied check failed: replica set transactions unavailable',
      data: { status: 'unavailable', database: 'connected', transactions: 'unavailable' },
    });
    return;
  }

  sendResponse(res, 200, 'GreenRide AI Backend readiness prerequisites satisfied', {
    status: 'ready',
    database: 'connected',
    transactions: 'supported',
    timestamp: new Date().toISOString(),
  });
});

export default router;
