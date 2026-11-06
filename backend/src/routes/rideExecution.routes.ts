import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireVerifiedDriver } from '../middleware/driverAccess.middleware.js';
import { RideExecutionService } from '../services/rideExecution.service.js';

const router = Router();

/**
 * Passenger: Request / Regenerate Boarding OTP Credential
 */
router.post('/bookings/:id/boarding-credential', authenticate, async (req: any, res, next) => {
  try {
    const passengerId = req.user._id || req.user.userId || req.user.id;
    const force = Boolean(req.body?.force || req.query?.force);
    const result = await RideExecutionService.generateBoardingOTP(passengerId, req.params.id, { forceRegenerate: force });
    res.json({
      success: true,
      message: 'Boarding code retrieved successfully. Show this code to your driver.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/bookings/:id/boarding-credential', authenticate, async (req: any, res, next) => {
  try {
    const passengerId = req.user._id || req.user.userId || req.user.id;
    const result = await RideExecutionService.generateBoardingOTP(passengerId, req.params.id, { forceRegenerate: false });
    res.json({
      success: true,
      message: 'Boarding code retrieved successfully. Show this code to your driver.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Driver: Verify Passenger Boarding OTP
 */
router.post('/bookings/:id/verify-boarding', authenticate, requireVerifiedDriver, async (req: any, res, next) => {
  try {
    const driverId = req.user._id || req.user.userId || req.user.id;
    const { otp } = req.body;
    const booking = await RideExecutionService.verifyBoardingOTP(driverId, req.params.id, otp);
    res.json({
      success: true,
      message: 'Passenger boarding verified successfully!',
      data: booking,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Driver: Notify On The Way (DRIVER_EN_ROUTE)
 */
router.patch('/rides/:rideId/en-route', authenticate, requireVerifiedDriver, async (req: any, res, next) => {
  try {
    const driverId = req.user._id || req.user.userId || req.user.id;
    const ride = await RideExecutionService.notifyDriverEnRoute(driverId, req.params.rideId);
    res.json({
      success: true,
      message: 'Status updated to On The Way.',
      data: ride,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Driver: Notify Arrival at Pickup (DRIVER_ARRIVED)
 */
router.patch('/rides/:rideId/arrived', authenticate, requireVerifiedDriver, async (req: any, res, next) => {
  try {
    const driverId = req.user._id || req.user.userId || req.user.id;
    const { landmark } = req.body || {};
    const ride = await RideExecutionService.notifyDriverArrival(driverId, req.params.rideId, landmark);
    res.json({
      success: true,
      message: 'Status updated to Arrived at Pickup.',
      data: ride,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Driver: Start Scheduled Ride
 */
router.patch('/rides/:rideId/start', authenticate, requireVerifiedDriver, async (req: any, res, next) => {
  try {
    const driverId = req.user._id || req.user.userId || req.user.id;
    const ride = await RideExecutionService.startRide(driverId, req.params.rideId);
    res.json({
      success: true,
      message: 'Ride started successfully! Safe driving.',
      data: ride,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Driver: Complete Ongoing Ride
 */
router.patch('/rides/:rideId/complete', authenticate, requireVerifiedDriver, async (req: any, res, next) => {
  try {
    const driverId = req.user._id || req.user.userId || req.user.id;
    const result = await RideExecutionService.completeRide(driverId, req.params.rideId);
    res.json({
      success: true,
      message: 'Ride completed successfully! Rewards issued.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Passenger: Cancel Confirmed Booking (15m cutoff)
 */
router.patch('/bookings/:bookingId/cancel', authenticate, async (req: any, res, next) => {
  try {
    const passengerId = req.user._id || req.user.userId || req.user.id;
    const { reason } = req.body;
    const booking = await RideExecutionService.cancelPassengerBooking(passengerId, req.params.bookingId, reason);
    res.json({
      success: true,
      message: 'Booking cancelled successfully. Seats restored.',
      data: booking,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Driver: Cancel Scheduled / Ongoing Ride
 */
router.patch('/rides/:rideId/cancel', authenticate, requireVerifiedDriver, async (req: any, res, next) => {
  try {
    const driverId = req.user._id || req.user.userId || req.user.id;
    const { reason } = req.body;
    const ride = await RideExecutionService.cancelDriverRide(driverId, req.params.rideId, reason);
    res.json({
      success: true,
      message: 'Ride cancelled successfully. Passengers notified.',
      data: ride,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Passenger: Submit Rating & Review for Completed Booking
 */
router.post('/bookings/:bookingId/rating', authenticate, async (req: any, res, next) => {
  try {
    const passengerId = req.user._id || req.user.userId || req.user.id;
    const { rating, comment, tags } = req.body;
    const review = await RideExecutionService.submitRating(passengerId, req.params.bookingId, rating, comment, tags);
    res.json({
      success: true,
      message: 'Thank you for your rating!',
      data: review,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Authenticated User: Get My Green Points History
 */
router.get('/green-points/my', authenticate, async (req: any, res, next) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const data = await RideExecutionService.getMyGreenPoints(userId);
    res.json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Authenticated User: Get My Carbon Savings Summary
 */
router.get('/carbon-savings/my', authenticate, async (req: any, res, next) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const data = await RideExecutionService.getMyCarbonSavings(userId);
    res.json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
