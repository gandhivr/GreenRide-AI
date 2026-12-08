import { Request, Response } from 'express';
import { geoService } from '../services/geo.service.js';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { publicCampusConfig } from '../config/campus.js';

export class GeoController {
  /**
   * GET /api/geo/campus
   * M5 (N19): campuses, gates, public meeting points and institutes - the single source the web app
   * reads instead of its own coordinates. Places only, no people.
   */
  static campus = catchAsync(async (_req: Request, res: Response): Promise<void> => {
    res.set('Cache-Control', 'private, max-age=3600');
    res.status(200).json({ success: true, data: publicCampusConfig() });
  });

  /**
   * GET /api/geo/search?q=...&limit=...
   * Autocomplete location search with Geoapify biased to Ahmedabad, Gujarat.
   */
  static search = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length < 3) {
      res.status(200).json([]);
      return;
    }

    if (q.length > 100) {
      throw new ApiError(400, 'Search query cannot exceed 100 characters.');
    }

    const limit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 8;
    const parsedLimit = isNaN(limit) || limit < 1 ? 8 : Math.min(limit, 20);

    const locations = await geoService.searchLocations(q, parsedLimit);
    res.status(200).json(locations);
  });

  /**
   * GET /api/geo/reverse?lat=...&lng=...
   * Reverse geocodes coordinates to a readable address.
   */
  static reverse = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const latStr = req.query.lat as string;
    const lngStr = req.query.lng as string;

    const lat = Number(latStr);
    const lng = Number(lngStr);

    if (isNaN(lat) || isNaN(lng) || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new ApiError(400, 'Invalid coordinate parameters. lat and lng must be valid finite numbers.');
    }

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new ApiError(400, 'Coordinates out of bounds. Latitude [-90, 90], Longitude [-180, 180].');
    }

    const address = await geoService.reverseGeocode(lat, lng);
    res.status(200).json(address);
  });

  /**
   * GET /api/geo/route?sourceLat=...&sourceLng=...&destinationLat=...&destinationLng=...
   * Calculates actual road route distance, duration, and polyline coordinates.
   */
  static route = catchAsync(async (req: Request, res: Response): Promise<void> => {
    const sLat = Number(req.query.sourceLat);
    const sLng = Number(req.query.sourceLng);
    const dLat = Number(req.query.destinationLat);
    const dLng = Number(req.query.destinationLng);

    if (
      isNaN(sLat) ||
      isNaN(sLng) ||
      isNaN(dLat) ||
      isNaN(dLng) ||
      !Number.isFinite(sLat) ||
      !Number.isFinite(sLng) ||
      !Number.isFinite(dLat) ||
      !Number.isFinite(dLng)
    ) {
      throw new ApiError(400, 'Invalid coordinate parameters. All route coordinates must be valid finite numbers.');
    }

    if (
      sLat < -90 ||
      sLat > 90 ||
      sLng < -180 ||
      sLng > 180 ||
      dLat < -90 ||
      dLat > 90 ||
      dLng < -180 ||
      dLng > 180
    ) {
      throw new ApiError(400, 'Route coordinates out of bounds. Latitude [-90, 90], Longitude [-180, 180].');
    }

    const routeData = await geoService.getRoute(sLat, sLng, dLat, dLng);
    res.status(200).json(routeData);
  });
}
