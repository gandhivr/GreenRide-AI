import mongoose from 'mongoose';
import { SavedRoute, ISavedRoute } from '../models/savedRoute.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';

export const MAX_SAVED_ROUTES_PER_USER = 10;

export class SavedRouteService {
  /**
   * Create a new saved commute route
   */
  static async createSavedRoute(
    userId: string,
    data: {
      name: string;
      source: {
        address: string;
        location: { type: 'Point'; coordinates: [number, number] };
        pickupLandmark?: string;
        pickupNotes?: string;
      };
      destination: {
        address: string;
        location: { type: 'Point'; coordinates: [number, number] };
        pickupLandmark?: string;
        pickupNotes?: string;
      };
      preferredDepartureTime?: string;
      preferredDays?: number[];
      walkingRadiusMeters?: number;
      isDefault?: boolean;
    }
  ): Promise<ISavedRoute> {
    const existingCount = await SavedRoute.countDocuments({ userId });
    if (existingCount >= MAX_SAVED_ROUTES_PER_USER) {
      throw new ApiError(
        400,
        `Maximum limit of ${MAX_SAVED_ROUTES_PER_USER} saved routes reached. Please delete an existing route first.`
      );
    }

    const existingName = await SavedRoute.findOne({ userId, name: data.name.trim() });
    if (existingName) {
      throw new ApiError(409, `A saved route named '${data.name.trim()}' already exists.`);
    }

    if (data.isDefault) {
      await SavedRoute.updateMany({ userId }, { $set: { isDefault: false } });
    }

    const savedRoute = await SavedRoute.create({
      userId,
      name: data.name.trim(),
      source: data.source,
      destination: data.destination,
      preferredDepartureTime: data.preferredDepartureTime,
      preferredDays: data.preferredDays || [1, 2, 3, 4, 5],
      walkingRadiusMeters: data.walkingRadiusMeters || 500,
      isDefault: data.isDefault || existingCount === 0, // First route is default by default
      order: existingCount,
    });

    logger.info(`[SavedRouteService] User ${userId} created saved route: ${savedRoute._id} (${savedRoute.name})`);
    return savedRoute;
  }

  /**
   * Get all saved routes for a user
   */
  static async getMySavedRoutes(userId: string): Promise<ISavedRoute[]> {
    return SavedRoute.find({ userId }).sort({ isDefault: -1, order: 1, createdAt: 1 });
  }

  /**
   * Get a single saved route with ownership check
   */
  static async getSavedRouteById(userId: string, routeId: string): Promise<ISavedRoute> {
    if (!mongoose.isValidObjectId(routeId)) {
      throw new ApiError(400, 'Invalid route ID format');
    }

    const route = await SavedRoute.findOne({ _id: routeId, userId });
    if (!route) {
      throw new ApiError(404, 'Saved route not found');
    }
    return route;
  }

  /**
   * Update an existing saved route
   */
  static async updateSavedRoute(
    userId: string,
    routeId: string,
    data: Partial<{
      name: string;
      source: any;
      destination: any;
      preferredDepartureTime: string;
      preferredDays: number[];
      walkingRadiusMeters: number;
      isDefault: boolean;
      order: number;
    }>
  ): Promise<ISavedRoute> {
    const route = await this.getSavedRouteById(userId, routeId);

    if (data.name && data.name.trim() !== route.name) {
      const duplicate = await SavedRoute.findOne({
        userId,
        name: data.name.trim(),
        _id: { $ne: route._id },
      });
      if (duplicate) {
        throw new ApiError(409, `Another saved route is already named '${data.name.trim()}'.`);
      }
      route.name = data.name.trim();
    }

    if (data.source) route.source = data.source;
    if (data.destination) route.destination = data.destination;
    if (data.preferredDepartureTime !== undefined) route.preferredDepartureTime = data.preferredDepartureTime;
    if (data.preferredDays !== undefined) route.preferredDays = data.preferredDays;
    if (data.walkingRadiusMeters !== undefined) route.walkingRadiusMeters = data.walkingRadiusMeters;
    if (data.order !== undefined) route.order = data.order;

    if (data.isDefault) {
      await SavedRoute.updateMany({ userId, _id: { $ne: route._id } }, { $set: { isDefault: false } });
      route.isDefault = true;
    } else if (data.isDefault === false && route.isDefault) {
      route.isDefault = false;
    }

    await route.save();
    logger.info(`[SavedRouteService] Updated saved route ${routeId} for user ${userId}`);
    return route;
  }

  /**
   * Delete a saved route
   */
  static async deleteSavedRoute(userId: string, routeId: string): Promise<void> {
    const route = await this.getSavedRouteById(userId, routeId);
    await SavedRoute.deleteOne({ _id: route._id });
    logger.info(`[SavedRouteService] Deleted saved route ${routeId} for user ${userId}`);
  }

  /**
   * Reorder saved routes
   */
  static async reorderSavedRoutes(userId: string, orderedIds: string[]): Promise<ISavedRoute[]> {
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      throw new ApiError(400, 'orderedIds array is required');
    }

    const updates = orderedIds.map((id, index) =>
      SavedRoute.updateOne({ _id: id, userId }, { $set: { order: index } })
    );
    await Promise.all(updates);

    return this.getMySavedRoutes(userId);
  }
}
