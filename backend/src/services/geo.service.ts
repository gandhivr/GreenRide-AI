import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.util.js';

export interface NormalizedGeoLocation {
  id: string;
  name: string;
  formattedAddress: string;
  area?: string;
  city?: string;
  state?: string;
  latitude: number;
  longitude: number;
  provider: 'geoapify';
}

export interface NormalizedReverseGeo {
  formattedAddress: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
}

export interface NormalizedRoute {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  geometry: {
    type: string;
    coordinates: [number, number][]; // [latitude, longitude] pairs for Leaflet
  };
}

interface CacheItem<T> {
  data: T;
  expiresAt: number;
}

class GeoService {
  private searchCache = new Map<string, CacheItem<NormalizedGeoLocation[]>>();
  private reverseCache = new Map<string, CacheItem<NormalizedReverseGeo>>();
  private routeCache = new Map<string, CacheItem<NormalizedRoute>>();

  private getCached<T>(map: Map<string, CacheItem<T>>, key: string): T | null {
    const item = map.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      map.delete(key);
      return null;
    }
    return item.data;
  }

  private setCached<T>(map: Map<string, CacheItem<T>>, key: string, data: T, ttlMs: number): void {
    if (map.size > 1000) {
      // Purge expired entries
      const now = Date.now();
      for (const [k, v] of map.entries()) {
        if (now > v.expiresAt) {
          map.delete(k);
        }
      }
      if (map.size > 800) {
        // Evict oldest first
        const firstKey = map.keys().next().value;
        if (firstKey) map.delete(firstKey);
      }
    }
    map.set(key, { data, expiresAt: Date.now() + ttlMs });
  }

  private getApiKey(): string {
    return (env.GEOAPIFY_API_KEY || process.env.GEOAPIFY_API_KEY || '').trim();
  }

  /**
   * Validates whether latitude and longitude are valid non-empty numbers within geographic bounds.
   */
  public isValidCoordinate(lat?: number | null, lng?: number | null): boolean {
    if (lat === undefined || lat === null || lng === undefined || lng === null) return false;
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Number.isNaN(lat) || Number.isNaN(lng)) return false;
    return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  }

  /**
   * Search locations using Geoapify Autocomplete API, biased to Ahmedabad, Gujarat, India.
   */
  public async searchLocations(query: string, limit = 8): Promise<NormalizedGeoLocation[]> {
    const trimmed = (query || '').trim();
    if (trimmed.length < 3) {
      return [];
    }
    if (trimmed.length > 100) {
      return [];
    }

    const cacheKey = `${trimmed.toLowerCase()}_${limit}`;
    const cached = this.getCached(this.searchCache, cacheKey);
    if (cached) {
      return cached;
    }

    const apiKey = this.getApiKey();
    if (!apiKey) {
      return [];
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      // Biased to Ahmedabad and surroundings (60km radius) with India country filter
      const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
        trimmed
      )}&filter=circle:72.5714,23.0225,60000&bias=proximity:72.5714,23.0225&limit=${limit}&apiKey=${apiKey}`;

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) {
        logger.warn(`Geoapify autocomplete response status: ${res.status}`);
        return [];
      }

      const data = await res.json() as any;
      let features: any[] = data.features || [];

      // If circle filter returned fewer than 2 results, try broader India search with Ahmedabad proximity bias
      if (features.length < 2) {
        const fallbackController = new AbortController();
        const fallbackTimeout = setTimeout(() => fallbackController.abort(), 3000);
        const fallbackUrl = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
          trimmed
        )}&filter=countrycode:in&bias=proximity:72.5714,23.0225&limit=${limit}&apiKey=${apiKey}`;

        try {
          const fallbackRes = await fetch(fallbackUrl, { signal: fallbackController.signal });
          clearTimeout(fallbackTimeout);
          if (fallbackRes.ok) {
            const fallbackData = await fallbackRes.json() as any;
            const newFeatures = fallbackData.features || [];
            // Merge unique place IDs
            const seen = new Set(features.map((f: any) => f.properties?.place_id));
            for (const f of newFeatures) {
              if (f.properties?.place_id && !seen.has(f.properties.place_id)) {
                features.push(f);
                seen.add(f.properties.place_id);
              }
            }
          }
        } catch {
          // Ignore fallback error
        }
      }

      const normalized: NormalizedGeoLocation[] = features.map((feature: any, idx: number) => {
        const props = feature.properties || {};
        const lat = Number(props.lat);
        const lon = Number(props.lon);
        const name = props.name || props.address_line1 || props.formatted || trimmed;
        const area = props.suburb || props.district || props.county || props.city || 'Ahmedabad';
        const city = props.city || 'Ahmedabad';
        const state = props.state || 'Gujarat';
        const formattedAddress = props.formatted || `${name}, ${area}, ${city}, ${state}, India`;

        return {
          id: `geoapify-${props.place_id || `${lat}_${lon}_${idx}`}`,
          name,
          formattedAddress,
          area,
          city,
          state,
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lon.toFixed(6)),
          provider: 'geoapify' as const,
        };
      });

      // Cache for 10 minutes
      this.setCached(this.searchCache, cacheKey, normalized, 10 * 60 * 1000);
      return normalized;
    } catch (err: any) {
      logger.warn(`Geoapify search error: ${err?.message || 'Network error'}`);
      return [];
    }
  }

  /**
   * Reverse geocode a latitude/longitude coordinate to a readable address.
   */
  public async reverseGeocode(latitude: number, longitude: number): Promise<NormalizedReverseGeo> {
    if (!this.isValidCoordinate(latitude, longitude)) {
      throw new ApiError(400, 'Invalid coordinate bounds. Latitude must be -90 to 90 and Longitude -180 to 180.');
    }

    const latFixed = Number(latitude.toFixed(6));
    const lngFixed = Number(longitude.toFixed(6));
    const cacheKey = `${latFixed}_${lngFixed}`;
    const cached = this.getCached(this.reverseCache, cacheKey);
    if (cached) {
      return cached;
    }

    const fallback: NormalizedReverseGeo = {
      formattedAddress: `Selected Location (${latFixed.toFixed(4)}, ${lngFixed.toFixed(4)})`,
      area: 'Ahmedabad',
      city: 'Ahmedabad',
      latitude: latFixed,
      longitude: lngFixed,
    };

    const apiKey = this.getApiKey();
    if (!apiKey) {
      return fallback;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${latFixed}&lon=${lngFixed}&apiKey=${apiKey}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) {
        logger.warn(`Geoapify reverse geocode response status: ${res.status}`);
        return fallback;
      }

      const data = await res.json() as any;
      const features: any[] = data.features || [];
      if (!features.length) {
        return fallback;
      }

      const props = features[0].properties || {};
      const area = props.suburb || props.district || props.county || props.city || 'Ahmedabad';
      const city = props.city || 'Ahmedabad';
      const formattedAddress = props.formatted || fallback.formattedAddress;

      const result: NormalizedReverseGeo = {
        formattedAddress,
        area,
        city,
        latitude: latFixed,
        longitude: lngFixed,
      };

      // Cache for 10 minutes
      this.setCached(this.reverseCache, cacheKey, result, 10 * 60 * 1000);
      return result;
    } catch (err: any) {
      logger.warn(`Geoapify reverse geocode error: ${err?.message || 'Network error'}`);
      return fallback;
    }
  }

  /**
   * Calculate real road route between source and destination using Geoapify Routing API.
   */
  public async getRoute(
    sourceLat: number,
    sourceLng: number,
    destinationLat: number,
    destinationLng: number
  ): Promise<NormalizedRoute> {
    if (!this.isValidCoordinate(sourceLat, sourceLng) || !this.isValidCoordinate(destinationLat, destinationLng)) {
      throw new ApiError(400, 'Invalid route coordinates. Latitude must be -90 to 90 and Longitude -180 to 180.');
    }

    const sLat = Number(sourceLat.toFixed(6));
    const sLng = Number(sourceLng.toFixed(6));
    const dLat = Number(destinationLat.toFixed(6));
    const dLng = Number(destinationLng.toFixed(6));

    // Handle identical source & destination
    if (Math.abs(sLat - dLat) < 0.0001 && Math.abs(sLng - dLng) < 0.0001) {
      return {
        distanceMeters: 0,
        distanceKm: 0,
        durationSeconds: 0,
        durationMinutes: 0,
        geometry: {
          type: 'LineString',
          coordinates: [
            [sLat, sLng],
            [dLat, dLng],
          ],
        },
      };
    }

    const cacheKey = `${sLat.toFixed(4)},${sLng.toFixed(4)}->${dLat.toFixed(4)},${dLng.toFixed(4)}`;
    const cached = this.getCached(this.routeCache, cacheKey);
    if (cached) {
      return cached;
    }

    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new ApiError(503, 'Routing service is temporarily unavailable.');
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const url = `https://api.geoapify.com/v1/routing?waypoints=${sLat},${sLng}|${dLat},${dLng}&mode=drive&apiKey=${apiKey}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) {
        logger.warn(`Geoapify routing response status: ${res.status}`);
        throw new ApiError(503, 'Route calculation temporarily unavailable.');
      }

      const data = await res.json() as any;
      const features: any[] = data.features || [];
      if (!features.length) {
        throw new ApiError(404, 'No road route found between selected points.');
      }

      const feature = features[0];
      const props = feature.properties || {};
      const distanceMeters = Math.round(Number(props.distance || 0));
      const distanceKm = Number((distanceMeters / 1000).toFixed(2));
      const durationSeconds = Math.round(Number(props.time || 0));
      const durationMinutes = Math.max(1, Math.ceil(durationSeconds / 60));

      // Extract geometry coordinates and convert from GeoJSON [lon, lat] to Leaflet [lat, lon]
      const rawGeometry = feature.geometry || {};
      let leafletCoordinates: [number, number][] = [];

      if (rawGeometry.type === 'MultiLineString' && Array.isArray(rawGeometry.coordinates)) {
        leafletCoordinates = rawGeometry.coordinates.flatMap((line: number[][]) =>
          line.map(([lon, lat]: number[]) => [Number(lat.toFixed(6)), Number(lon.toFixed(6))] as [number, number])
        );
      } else if (rawGeometry.type === 'LineString' && Array.isArray(rawGeometry.coordinates)) {
        leafletCoordinates = rawGeometry.coordinates.map(
          ([lon, lat]: number[]) => [Number(lat.toFixed(6)), Number(lon.toFixed(6))] as [number, number]
        );
      } else {
        // Fallback straight line coordinates if geometry format is unknown
        leafletCoordinates = [
          [sLat, sLng],
          [dLat, dLng],
        ];
      }

      const normalized: NormalizedRoute = {
        distanceMeters,
        distanceKm,
        durationSeconds,
        durationMinutes,
        geometry: {
          type: 'LineString',
          coordinates: leafletCoordinates,
        },
      };

      // Cache for 5 minutes
      this.setCached(this.routeCache, cacheKey, normalized, 5 * 60 * 1000);
      return normalized;
    } catch (err: any) {
      if (err instanceof ApiError) throw err;
      logger.warn(`Geoapify routing error: ${err?.message || 'Network error'}`);
      throw new ApiError(503, 'Route calculation temporarily unavailable.');
    }
  }
}

export const geoService = new GeoService();
export default geoService;
