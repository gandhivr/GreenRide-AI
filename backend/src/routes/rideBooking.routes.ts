import { Router, ErrorRequestHandler } from "express";
import { authenticate } from "../middleware/auth.middleware.js";
import { catchAsync } from "../utils/catchAsync.util.js";
import { sendResponse } from "../utils/response.util.js";
import { ApiError } from "../utils/ApiError.util.js";
import { RideBookingService } from "../services/rideBooking.service.js";

const router = Router();
router.get('/rides/:rideId/bookings',authenticate,catchAsync(async(req,res)=>{
 sendResponse(res,200,'Ride passenger manifest',{bookings:await RideBookingService.manifest(req.user!._id.toString(),req.params.rideId as string)});
}));
router.post(
  "/rides/:rideId/requests",
  authenticate,
  catchAsync(async (req, res) => {
    const request = await RideBookingService.submit(
      req.params.rideId as string,
      req.user!._id.toString(),
      req.body,
    );
    sendResponse(
      res,
      201,
      "Request submitted. Seats are not reserved until the driver accepts.",
      { request },
    );
  }),
);
router.get(
  "/rides/:rideId/requests",
  authenticate,
  catchAsync(async (req, res) => {
    sendResponse(
      res,
      200,
      "Incoming requests",
      await RideBookingService.requests(
        req.user!._id.toString(),
        true,
        req.query,
        req.params.rideId as string,
      ),
    );
  }),
);
router.post(
  "/ride-requests/broadcast",
  authenticate,
  catchAsync(async (req, res) => {
    const request = await RideBookingService.submitBroadcastRequest(
      req.user!._id.toString(),
      req.body,
    );
    sendResponse(
      res,
      201,
      "Broadcast ride request created and sent to nearby eligible drivers",
      { request },
    );
  }),
);
router.get(
  "/ride-requests/my",
  authenticate,
  catchAsync(async (req, res) => {
    sendResponse(
      res,
      200,
      "Your requests",
      await RideBookingService.requests(
        req.user!._id.toString(),
        false,
        req.query,
      ),
    );
  }),
);
router.get(
  "/ride-requests/incoming",
  authenticate,
  catchAsync(async (req, res) => {
    sendResponse(
      res,
      200,
      "Incoming requests",
      await RideBookingService.requests(
        req.user!._id.toString(),
        true,
        req.query,
      ),
    );
  }),
);
router.get(
  "/ride-requests/notifications/my",
  authenticate,
  catchAsync(async (req, res) => {
    sendResponse(res, 200, "Ride notifications", {
      notifications: await RideBookingService.notifications(
        req.user!._id.toString(),
      ),
    });
  }),
);
for (const action of ["accept", "reject"] as const)
  router.patch(
    `/ride-requests/:id/${action}`,
    authenticate,
    catchAsync(async (req, res) => {
      sendResponse(
        res,
        200,
        action === "accept" ? "Booking confirmed" : "Request rejected",
        await RideBookingService.decide(
          req.params.id as string,
          req.user!._id.toString(),
          action,
          req.body?.rideId,
        ),
      );
    }),
  );
router.patch(
  "/ride-requests/:id/cancel",
  authenticate,
  catchAsync(async (req, res) => {
    sendResponse(res, 200, "Request cancelled", {
      request: await RideBookingService.cancel(
        req.params.id as string,
        req.user!._id.toString(),
      ),
    });
  }),
);
router.get(
  "/bookings/my",
  authenticate,
  catchAsync(async (req, res) => {
    sendResponse(
      res,
      200,
      "Your bookings",
      await RideBookingService.bookings(req.user!._id.toString(), req.query),
    );
  }),
);
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  res
    .status(error instanceof ApiError ? error.statusCode : 500)
    .json({
      success: false,
      message:
        error instanceof ApiError
          ? error.message
          : "Unable to process this request. Please try again",
      // N57: keep the machine-readable reason for the app.
      ...(error instanceof ApiError && error.code ? { code: error.code } : {}),
      ...(error instanceof ApiError && error.details ? { details: error.details } : {}),
    });
};
router.use(errors);
export default router;
