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

/**
 * Free-flow router durations (~54 km/h in the city) are unrealistic for Ahmedabad urban traffic.
 * Returns whole minutes: max(router x 1.5, distance at 25 km/h), rounded up, at least 1.
 */
export function applyCityTrafficEta(distanceKm: number, routerMinutes: number): number {
  const dist = Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const router = Number.isFinite(routerMinutes) && routerMinutes > 0 ? routerMinutes : 0;
  return Math.max(1, Math.ceil(Math.max(router * 1.5, (dist / 25) * 60) - 1e-9));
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
    if (apiKey) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        const url = `https://api.geoapify.com/v1/routing?waypoints=${sLat},${sLng}|${dLat},${dLng}&mode=drive&apiKey=${apiKey}`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = (await res.json()) as any;
          const features: any[] = data.features || [];
          if (features.length) {
            const feature = features[0];
            const props = feature.properties || {};
            const distanceMeters = Math.round(Number(props.distance || 0));
            const distanceKm = Number((distanceMeters / 1000).toFixed(2));
            const durationSeconds = Math.round(Number(props.time || 0));
            const durationMinutes = applyCityTrafficEta(distanceKm, durationSeconds / 60);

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
              leafletCoordinates = [
                [sLat, sLng],
                [dLat, dLng],
              ];
            }

            const normalized: NormalizedRoute = {
              distanceMeters,
              distanceKm,
              durationSeconds: durationMinutes * 60,
              durationMinutes,
              geometry: {
                type: 'LineString',
                coordinates: leafletCoordinates,
              },
            };

            this.setCached(this.routeCache, cacheKey, normalized, 5 * 60 * 1000);
            return normalized;
          }
        } else {
          logger.warn(`Geoapify routing returned status ${res.status}, engaging OSRM fallback.`);
        }
      } catch (err: any) {
        logger.warn(`Geoapify routing failed: ${err?.message || 'Network error'}, engaging OSRM fallback.`);
      }
    }

    // Free OpenStreetMap / OSRM fallback routing (Zero API key required)
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${sLng},${sLat};${dLng},${dLat}?overview=full&geometries=geojson`;
      const res = await fetch(osrmUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = (await res.json()) as any;
        const route = data.routes?.[0];
        if (route && route.geometry?.coordinates) {
          const distanceMeters = Math.round(Number(route.distance || 0));
          const distanceKm = Number((distanceMeters / 1000).toFixed(2));
          const durationSeconds = Math.round(Number(route.duration || 0));
          const durationMinutes = applyCityTrafficEta(distanceKm, durationSeconds / 60);
          const leafletCoordinates: [number, number][] = route.geometry.coordinates.map(
            ([lon, lat]: [number, number]) => [Number(lat.toFixed(6)), Number(lon.toFixed(6))] as [number, number]
          );

          const normalized: NormalizedRoute = {
            distanceMeters,
            distanceKm,
            durationSeconds: durationMinutes * 60,
            durationMinutes,
            geometry: {
              type: 'LineString',
              coordinates: leafletCoordinates,
            },
          };

          this.setCached(this.routeCache, cacheKey, normalized, 5 * 60 * 1000);
          return normalized;
        }
      }
    } catch (osrmErr: any) {
      logger.warn(`OSRM routing fallback error: ${osrmErr?.message || 'Network error'}`);
    }

    // Resilient Haversine road-distance approximation fallback
    const R = 6371000;
    const dLatRad = ((dLat - sLat) * Math.PI) / 180;
    const dLonRad = ((dLng - sLng) * Math.PI) / 180;
    const a =
      Math.sin(dLatRad / 2) * Math.sin(dLatRad / 2) +
      Math.cos((sLat * Math.PI) / 180) *
        Math.cos((dLat * Math.PI) / 180) *
        Math.sin(dLonRad / 2) *
        Math.sin(dLonRad / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const directMeters = Math.round(R * c * 1.3); // 1.3x road network winding factor
    const distanceKm = Number((directMeters / 1000).toFixed(2));
    const durationMinutes = Math.max(2, applyCityTrafficEta(distanceKm, (distanceKm / 35) * 60)); // ~35 km/h free-flow, then city traffic

    const fallbackRoute: NormalizedRoute = {
      distanceMeters: directMeters,
      distanceKm,
      durationSeconds: durationMinutes * 60,
      durationMinutes,
      geometry: {
        type: 'LineString',
        coordinates: [
          [sLat, sLng],
          [dLat, dLng],
        ],
      },
    };

    this.setCached(this.routeCache, cacheKey, fallbackRoute, 2 * 60 * 1000);
    return fallbackRoute;
  }
}

export const geoService = new GeoService();
export default geoService;
