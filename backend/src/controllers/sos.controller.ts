import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { SosService } from '../services/sos.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { sendResponse } from '../utils/response.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { triggerSOSSchema, resolveSOSSchema, activeIncidentsQuerySchema } from '../validations/sos.validation.js';

export class SosController {
  /**
   * POST /api/rides/:rideId/sos
   * Trigger or idempotently return active emergency SOS
   */
  static triggerSOS = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = triggerSOSSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ApiError(400, parseResult.error.issues.map((i) => i.message).join(', '));
    }
    const validatedData = parseResult.data;
    const rideId = req.params.rideId as string;
    const result = await SosService.triggerSOS(req.user!, rideId, validatedData);

    const statusCode = result.isDuplicate ? 200 : 201;
    const message = result.isDuplicate
      ? 'An active emergency alert is already recorded for this ride. Incident retrieved.'
      : 'SOS alert recorded. GreenRide safety staff are alerted in the app; this is not an emergency service - call 112 if you are in danger.';

    sendResponse(res, statusCode, message, {
      incident: SosService.forReporter(result.incident),
      isDuplicate: result.isDuplicate,
      smsStatus: result.smsStatus,
    });
  });

  /**
   * POST /api/sos
   * Trigger (or idempotently return) an emergency SOS that is not tied to a ride
   */
  static triggerStandaloneSOS = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = triggerSOSSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ApiError(400, parseResult.error.issues.map((i) => i.message).join(', '));
    }
    const result = await SosService.triggerStandaloneSOS(req.user!, parseResult.data);

    const statusCode = result.isDuplicate ? 200 : 201;
    const message = result.isDuplicate
      ? 'You already have an active emergency alert. Incident retrieved.'
      : 'SOS alert recorded. GreenRide safety staff are alerted in the app; this is not an emergency service - call 112 if you are in danger.';

    sendResponse(res, statusCode, message, {
      incident: SosService.forReporter(result.incident),
      isDuplicate: result.isDuplicate,
      smsStatus: result.smsStatus,
    });
  });

  /**
   * GET /api/sos/active
   * Admin: List active (non-terminal) SOS incidents
   */
  static getActiveIncidents = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = activeIncidentsQuerySchema.safeParse(req.query);
    if (!parseResult.success) {
      throw new ApiError(400, parseResult.error.issues.map((i) => i.message).join(', '));
    }
    const { page, limit } = parseResult.data;
    const result = await SosService.getActiveIncidents(page, limit);

    sendResponse(res, 200, 'Active SOS incidents retrieved successfully', result);
  });

  /**
   * GET /api/sos/:id
   * Admin or incident owner: Retrieve incident details
   */
  static getMine = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    sendResponse(res, 200, 'Your current SOS alert', { incident: await SosService.getMine(req.user!) });
  });

  static getIncidentById = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const incidentId = req.params.id as string;
    const incident = await SosService.getIncidentById(req.user!, incidentId);

    sendResponse(res, 200, 'SOS incident details retrieved successfully', incident);
  });

  /**
   * PATCH /api/sos/:id/acknowledge
   * Admin: Acknowledge active incident
   */
  static acknowledgeIncident = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const incidentId = req.params.id as string;
    const incident = await SosService.acknowledgeIncident(req.user!, incidentId);

    sendResponse(res, 200, 'Emergency incident acknowledged successfully', incident);
  });

  /**
   * PATCH /api/sos/:id/resolve
   * Admin: Resolve active incident with notes
   */
  static resolveIncident = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = resolveSOSSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ApiError(400, parseResult.error.issues.map((i) => i.message).join(', '));
    }
    const validatedData = parseResult.data;
    const incidentId = req.params.id as string;
    const incident = await SosService.resolveIncident(
      req.user!,
      incidentId,
      validatedData.resolutionNotes,
      validatedData.status as any
    );

    sendResponse(res, 200, 'Emergency incident resolved successfully', incident);
  });
}
