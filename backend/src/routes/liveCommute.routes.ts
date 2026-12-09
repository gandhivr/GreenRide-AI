/**
 * M6 live commute routes, mounted once at /api (before the booking routes). Errors go to the global
 * handler, which returns `code` and `details`. With LIVE_COMMUTE_ENABLED off, every action is 404
 * LIVE_COMMUTE_DISABLED and the two state reads answer `enabled: false`.
 */
import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireVerifiedDriver } from '../middleware/driverAccess.middleware.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { LIVE_COMMUTE } from '../config/liveCommute.js';
import { CommuteSessionService } from '../services/commuteSession.service.js';
import { LiveDispatchService, requireLiveEnabled } from '../services/liveDispatch.service.js';

const router = Router();

const enabled = (_req: Request, _res: Response, next: NextFunction) => {
  try {
    requireLiveEnabled();
    next();
  } catch (e) {
    next(e);
  }
};

/** Preview counts: 12 per minute per user, also in development, so counts cannot be used to probe. */
const previewLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: () => Number(process.env.LIVE_PREVIEW_RATE_LIMIT_MAX) || LIVE_COMMUTE.previewPerMin,
  keyGenerator: (req) => {
    const userId = (req as any).user?._id;
    return userId ? `live-preview:${String(userId)}` : `live-preview-ip:${req.ip ?? 'unknown'}`;
  },
  message: { success: false, code: 'PREVIEW_RATE_LIMITED', message: 'Counts paused for a moment. Try again in a minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const uid = (req: Request) => (req as any).user._id.toString() as string;

// ---- driver
router.get(
  '/commute/live',
  authenticate,
  catchAsync(async (req, res) => sendResponse(res, 200, 'Live commute state', await CommuteSessionService.state(uid(req)))),
);
router.post(
  '/commute/live/online',
  authenticate,
  enabled,
  requireVerifiedDriver,
  catchAsync(async (req, res) => sendResponse(res, 201, 'You are online', await CommuteSessionService.goOnline(uid(req), req.body))),
);
router.post(
  '/commute/live/heartbeat',
  authenticate,
  enabled,
  requireVerifiedDriver,
  catchAsync(async (req, res) => sendResponse(res, 200, 'Heartbeat', await CommuteSessionService.heartbeat(uid(req), req.body))),
);
router.post(
  '/commute/live/extend',
  authenticate,
  enabled,
  requireVerifiedDriver,
  catchAsync(async (req, res) => sendResponse(res, 200, 'Online for longer', await CommuteSessionService.extend(uid(req), req.body))),
);
router.post(
  '/commute/live/offline',
  authenticate,
  enabled,
  requireVerifiedDriver,
  catchAsync(async (req, res) => sendResponse(res, 200, 'You are offline', await CommuteSessionService.goOffline(uid(req)))),
);
router.get(
  '/ride-requests/live/offers',
  authenticate,
  enabled,
  requireVerifiedDriver,
  catchAsync(async (req, res) => sendResponse(res, 200, 'Open offers', { offers: await LiveDispatchService.openOffers(uid(req)) })),
);
router.patch(
  '/ride-requests/:id/offers/:offerId/accept',
  authenticate,
  enabled,
  requireVerifiedDriver,
  catchAsync(async (req, res) =>
    sendResponse(res, 200, 'Booking confirmed', await LiveDispatchService.accept(uid(req), String(req.params.id), String(req.params.offerId))),
  ),
);
router.patch(
  '/ride-requests/:id/offers/:offerId/decline',
  authenticate,
  enabled,
  catchAsync(async (req, res) =>
    sendResponse(res, 200, 'Offer declined', await LiveDispatchService.decline(uid(req), String(req.params.id), String(req.params.offerId))),
  ),
);

// ---- passenger
router.post(
  '/ride-requests/live/preview',
  authenticate,
  enabled,
  previewLimiter,
  catchAsync(async (req, res) => sendResponse(res, 200, 'Drivers for this route', await LiveDispatchService.preview(uid(req), req.body))),
);
router.post(
  '/ride-requests/live',
  authenticate,
  enabled,
  catchAsync(async (req, res) => {
    const { request, created } = await LiveDispatchService.create(uid(req), req.body);
    sendResponse(res, created ? 201 : 200, created ? 'Looking for a driver' : 'Your request', { request });
  }),
);
router.get(
  '/ride-requests/live/current',
  authenticate,
  catchAsync(async (req, res) => sendResponse(res, 200, 'Your live request', await LiveDispatchService.current(uid(req)))),
);

export default router;
