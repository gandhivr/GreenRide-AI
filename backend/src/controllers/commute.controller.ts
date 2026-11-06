import { Response } from 'express';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { sendResponse } from '../utils/response.util.js';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { SavedRouteService } from '../services/savedRoute.service.js';
import { RecurringTemplateService } from '../services/recurringTemplate.service.js';
import { RideAlertService } from '../services/rideAlert.service.js';
import { RideExecutionService } from '../services/rideExecution.service.js';

// ==========================================
// 1. SAVED COMMUTE ROUTES
// ==========================================

export const createSavedRoute = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id.toString();
  const route = await SavedRouteService.createSavedRoute(userId, req.body);
  sendResponse(res, 201, 'Saved commute route created successfully', { route });
});

export const getMySavedRoutes = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id.toString();
  const routes = await SavedRouteService.getMySavedRoutes(userId);
  sendResponse(res, 200, 'Saved routes retrieved successfully', { routes, total: routes.length });
});

export const getSavedRouteById = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id.toString();
  const route = await SavedRouteService.getSavedRouteById(userId, req.params.id as string);
  sendResponse(res, 200, 'Saved route details retrieved successfully', { route });
});

export const updateSavedRoute = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id.toString();
  const route = await SavedRouteService.updateSavedRoute(userId, req.params.id as string, req.body);
  sendResponse(res, 200, 'Saved route updated successfully', { route });
});

export const deleteSavedRoute = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id.toString();
  await SavedRouteService.deleteSavedRoute(userId, req.params.id as string);
  sendResponse(res, 200, 'Saved route deleted successfully');
});

export const reorderSavedRoutes = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!._id.toString();
  const { orderedIds } = req.body;
  const routes = await SavedRouteService.reorderSavedRoutes(userId, orderedIds);
  sendResponse(res, 200, 'Saved routes reordered successfully', { routes });
});

// ==========================================
// 2. RECURRING COMMUTE TEMPLATES (DRIVER)
// ==========================================

export const createRecurringTemplate = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const result = await RecurringTemplateService.createTemplate(driverId, req.body);
  sendResponse(res, 201, 'Recurring commute series created successfully', result);
});

export const saveRegularCommuteProfile = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const result = await RecurringTemplateService.saveRegularCommuteProfile(driverId, req.body);
  sendResponse(res, 200, 'Regular commute profile saved and availability generated', result);
});

export const getMyCommuteProfile = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const profile = await RecurringTemplateService.getMyCommuteProfile(driverId);
  sendResponse(res, 200, 'Commute profile retrieved', profile);
});

export const addScheduleException = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const { date, action, customTime } = req.body;
  if (!date || !action) {
    throw new ApiError(400, 'date and action (skip or custom_time) are required');
  }
  const template = await RecurringTemplateService.addScheduleException(driverId, req.params.id as string, date, action, customTime);
  sendResponse(res, 200, 'Schedule exception added', { template });
});

export const getMyRecurringTemplates = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const templates = await RecurringTemplateService.getMyTemplates(driverId);
  sendResponse(res, 200, 'Recurring templates retrieved successfully', { templates, total: templates.length });
});

export const getRecurringTemplateById = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const template = await RecurringTemplateService.getTemplateById(driverId, req.params.id as string);
  sendResponse(res, 200, 'Recurring template retrieved successfully', { template });
});

export const getTemplateOccurrences = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const occurrences = await RecurringTemplateService.getTemplateOccurrences(driverId, req.params.id as string);
  sendResponse(res, 200, 'Template occurrences retrieved successfully', { occurrences, total: occurrences.length });
});

export const pauseRecurringTemplate = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const template = await RecurringTemplateService.pauseTemplate(driverId, req.params.id as string);
  sendResponse(res, 200, 'Recurring template paused successfully', { template });
});

export const resumeRecurringTemplate = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const template = await RecurringTemplateService.resumeTemplate(driverId, req.params.id as string);
  sendResponse(res, 200, 'Recurring template resumed successfully', { template });
});

export const skipTemplateDate = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const { date } = req.body;
  if (!date) {
    throw new ApiError(400, 'date (YYYY-MM-DD) is required');
  }
  const template = await RecurringTemplateService.skipDate(driverId, req.params.id as string, date);
  sendResponse(res, 200, `Date ${date} marked as skipped successfully`, { template });
});

export const cancelRecurringTemplate = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  await RecurringTemplateService.cancelTemplate(driverId, req.params.id as string);
  sendResponse(res, 200, 'Recurring template cancelled successfully');
});

export const triggerRollingGenerator = catchAsync(async (_req: AuthenticatedRequest, res: Response) => {
  const generatedCount = await RecurringTemplateService.runRollingGeneratorJob();
  sendResponse(res, 200, 'Rolling window generator run completed', { generatedCount });
});

// ==========================================
// 3. PASSENGER AVAILABILITY ALERTS
// ==========================================

export const createRideAlert = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const passengerId = req.user!._id.toString();
  const alert = await RideAlertService.createAlert(passengerId, req.body);
  sendResponse(res, 201, 'Ride availability alert created successfully', { alert });
});

export const getMyRideAlerts = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const passengerId = req.user!._id.toString();
  const alerts = await RideAlertService.getMyAlerts(passengerId);
  sendResponse(res, 200, 'Ride alerts retrieved successfully', { alerts, total: alerts.length });
});

export const toggleRideAlert = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const passengerId = req.user!._id.toString();
  const { isActive } = req.body;
  if (typeof isActive !== 'boolean') {
    throw new ApiError(400, 'isActive boolean field is required');
  }
  const alert = await RideAlertService.toggleAlert(passengerId, req.params.id as string, isActive);
  sendResponse(res, 200, `Ride alert ${isActive ? 'activated' : 'paused'} successfully`, { alert });
});

export const deleteRideAlert = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const passengerId = req.user!._id.toString();
  await RideAlertService.deleteAlert(passengerId, req.params.id as string);
  sendResponse(res, 200, 'Ride alert deleted successfully');
});

// ==========================================
// 4. ARRIVAL COORDINATION ("I HAVE ARRIVED")
// ==========================================

export const markDriverArrival = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const driverId = req.user!._id.toString();
  const rideId = req.params.id as string;
  const { landmark } = req.body;
  const ride = await RideExecutionService.notifyDriverArrival(driverId, rideId, landmark);
  sendResponse(res, 200, 'Driver arrival confirmed and passengers notified successfully', { ride });
});
