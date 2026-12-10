/**
 * One transaction with an after-commit queue (the M1 pattern from RideBookingService, for M6).
 *
 * `work` may be retried by the driver on transient errors, so it must not announce anything itself:
 * push socket emits onto `after`, which runs once, only for the attempt that committed. Live commute
 * fails closed without a replica set in EVERY environment (503 TRANSACTIONS_REQUIRED): a half-applied
 * accept could book a seat twice.
 */
import mongoose, { ClientSession } from 'mongoose';
import { checkTransactionSupport } from '../config/db.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.util.js';

export type AfterCommit = Array<() => void>;

export async function runTransaction<T>(work: (session: ClientSession, after: AfterCommit) => Promise<T>): Promise<T> {
  if (!(await checkTransactionSupport())) {
    throw ApiError.withCode(
      503,
      'Live rides need database transactions, which are unavailable right now. Please try again later.',
      'TRANSACTIONS_REQUIRED',
    );
  }
  let after: AfterCommit = [];
  const result = await mongoose.connection.transaction(
    async (session: ClientSession) => {
      after = []; // drop effects queued by an attempt that was rolled back
      return work(session, after);
    },
    { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
  );
  for (const effect of after) {
    try {
      effect();
    } catch (e: any) {
      logger.warn(`[transaction] after-commit effect failed: ${e?.message || e}`);
    }
  }
  return result as T;
}
