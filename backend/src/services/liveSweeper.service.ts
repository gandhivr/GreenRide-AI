/**
 * M6 live sweeper (every 10 s, started in server.ts while LIVE_COMMUTE_ENABLED=true).
 * Only conditional updates inside transactions, so running it twice (or on two instances) is safe.
 *
 * 1. Offers older than 40 s expire; the request moves to its next round or closes as no_match.
 * 2. Requests older than 150 s close as expired (every open offer withdrawn).
 * 3. Sessions: no heartbeat for 300 s → ended (heartbeat_lost); past expiresAt → ended (expired);
 *    waiting at the gate past departAt + 10 min → moving (GPS then required).
 */
import { LIVE_COMMUTE as L, liveCommuteEnabled } from '../config/liveCommute.js';
import { CommuteSession } from '../models/commuteSession.model.js';
import { RideRequest, RequestStatus } from '../models/rideRequest.model.js';
import { logger } from '../config/logger.js';
import { liveNow } from './liveClock.js';
import { runTransaction } from './transaction.js';
import { LiveDispatchService } from './liveDispatch.service.js';
import { CommuteSessionService } from './commuteSession.service.js';

let timer: NodeJS.Timeout | null = null;
let running = false;

export class LiveSweeper {
  static async runOnce(): Promise<{ offersSwept: number; requestsClosed: number; sessionsEnded: number; sessionsMoved: number }> {
    const stats = { offersSwept: 0, requestsClosed: 0, sessionsEnded: 0, sessionsMoved: 0 };
    if (!liveCommuteEnabled()) return stats;
    const now = liveNow();

    const withExpiredOffers = await RideRequest.find({
      mode: 'live',
      requestStatus: RequestStatus.BROADCASTING,
      offers: { $elemMatch: { status: 'offered', expiresAt: { $lte: now } } },
    }).select('_id');
    for (const r of withExpiredOffers) {
      try {
        await LiveDispatchService.expireOffers(r._id as any);
        stats.offersSwept++;
      } catch (err: any) {
        logger.warn(`[LiveSweeper] offers on ${r._id}: ${err?.message || err}`);
      }
    }

    const overdue = await RideRequest.find({ mode: 'live', requestStatus: RequestStatus.BROADCASTING, expiresAt: { $lte: now } }).select('_id');
    for (const r of overdue) {
      try {
        await runTransaction((s, after) =>
          LiveDispatchService.closeInTx(s, after, r._id as any, RequestStatus.EXPIRED, 'expired', 'expired', liveNow()),
        );
        stats.requestsClosed++;
      } catch (err: any) {
        logger.warn(`[LiveSweeper] request ${r._id}: ${err?.message || err}`);
      }
    }

    // A request with no open offer (e.g. its only driver went offline) moves on.
    const idle = await RideRequest.find({
      mode: 'live',
      requestStatus: RequestStatus.BROADCASTING,
      offers: { $not: { $elemMatch: { status: 'offered' } } },
    }).select('_id');
    for (const r of idle) {
      try {
        await runTransaction((s, after) => LiveDispatchService.advanceInTx(s, after, r._id as any, liveNow()));
      } catch (err: any) {
        logger.warn(`[LiveSweeper] advance ${r._id}: ${err?.message || err}`);
      }
    }

    const lost = await CommuteSession.find({
      status: 'online',
      $or: [{ lastHeartbeatAt: { $lte: new Date(now.getTime() - L.endSec * 1000) } }, { expiresAt: { $lte: now } }],
    }).select('_id lastHeartbeatAt expiresAt');
    for (const sess of lost) {
      // Whichever happened first: the heartbeat going quiet for 300 s, or the session's time limit.
      const lostAt = sess.lastHeartbeatAt.getTime() + L.endSec * 1000;
      const reason = lostAt <= now.getTime() && lostAt < sess.expiresAt.getTime() ? 'heartbeat_lost' : 'expired';
      try {
        await CommuteSessionService.end(sess._id as any, reason);
        stats.sessionsEnded++;
      } catch (err: any) {
        logger.warn(`[LiveSweeper] session ${sess._id}: ${err?.message || err}`);
      }
    }

    const moved = await CommuteSession.updateMany(
      { status: 'online', phase: 'waiting_at_origin', departAt: { $lte: new Date(now.getTime() - L.movingAfterDepartMin * 60_000) } },
      { $set: { phase: 'moving' }, $inc: { version: 1 } },
    );
    stats.sessionsMoved = moved.modifiedCount;
    return stats;
  }

  static start(): void {
    if (timer) return;
    timer = setInterval(() => {
      if (running) return;
      running = true;
      LiveSweeper.runOnce()
        .catch((err) => logger.warn(`[LiveSweeper] ${err?.message || err}`))
        .finally(() => {
          running = false;
        });
    }, L.sweepSec * 1000);
    timer.unref();
  }

  static stop(): void {
    if (timer) clearInterval(timer);
    timer = null;
  }
}
