import { API_BASE_URL } from '../ride-api';
import { authFetch } from '../auth-fetch';

export interface GeoLocationResult {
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

export interface GeoReverseResult {
  formattedAddress: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
}

export interface GeoRouteResult {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  geometry: {
    type: string;
    coordinates: [number, number][]; // [lat, lng] pairs for Leaflet Polyline
  };
}

// Client-side cache to avoid repeat network requests
const searchCache = new Map<string, { data: GeoLocationResult[]; time: number }>();
const reverseCache = new Map<string, { data: GeoReverseResult; time: number }>();
const routeCache = new Map<string, { data: GeoRouteResult; time: number }>();

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Free-flow router durations are unrealistic in Ahmedabad city traffic. Mirrors the backend
 * applyCityTrafficEta: max(router x 1.5, distance at 25 km/h), rounded up, minimum 1 minute.
 */
export function applyCityTrafficEta(distanceKm: number, routerMinutes: number): number {
  const dist = Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : 0;
  const router = Number.isFinite(routerMinutes) && routerMinutes > 0 ? routerMinutes : 0;
  return Math.max(1, Math.ceil(Math.max(router * 1.5, (dist / 25) * 60) - 1e-9));
}

export async function searchGeoLocations(query: string, limit = 6): Promise<GeoLocationResult[]> {
  const q = (query || '').trim();
  if (q.length < 3) return [];

  const key = `${q.toLowerCase()}_${limit}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const url = `${API_BASE_URL}/geo/search?q=${encodeURIComponent(q)}&limit=${limit}`;
    const res = await authFetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return [];

    const json = await res.json();
    const list: GeoLocationResult[] = Array.isArray(json) ? json : (json?.data || []);
    searchCache.set(key, { data: list, time: Date.now() });
    return list;
  } catch {
    return [];
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoReverseResult> {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = reverseCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
    return cached.data;
  }

  const fallback: GeoReverseResult = {
    formattedAddress: `Selected Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    area: 'Ahmedabad',
    city: 'Ahmedabad',
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const url = `${API_BASE_URL}/geo/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`;
    const res = await authFetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return fallback;

    const json = await res.json();
    const result: GeoReverseResult = json?.formattedAddress ? json : (json?.data || fallback);
    reverseCache.set(key, { data: result, time: Date.now() });
    return result;
  } catch {
    return fallback;
  }
}

export async function getRoadRoute(
  sourceLat: number,
  sourceLng: number,
  destinationLat: number,
  destinationLng: number
): Promise<GeoRouteResult | null> {
  const key = `${sourceLat.toFixed(4)},${sourceLng.toFixed(4)}->${destinationLat.toFixed(4)},${destinationLng.toFixed(4)}`;
  const cached = routeCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
    return cached.data;
  }

  // 1. Try Backend Routing API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    const url = `${API_BASE_URL}/geo/route?sourceLat=${sourceLat.toFixed(6)}&sourceLng=${sourceLng.toFixed(
      6
    )}&destinationLat=${destinationLat.toFixed(6)}&destinationLng=${destinationLng.toFixed(6)}`;

    const res = await authFetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      const result: GeoRouteResult = json?.distanceKm !== undefined ? json : json?.data;
      if (result && result.geometry?.coordinates && result.geometry.coordinates.length > 0) {
        routeCache.set(key, { data: result, time: Date.now() });
        return result;
      }
    }
  } catch {
    // Network or server issue; continue to OSRM fallback
  }

  // 2. Direct High-Resolution OSRM Fallback (Zero Backend/API Key Dependency)
  try {
    const osrmController = new AbortController();
    const osrmTimer = setTimeout(() => osrmController.abort(), 6000);
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${sourceLng.toFixed(6)},${sourceLat.toFixed(
      6
    )};${destinationLng.toFixed(6)},${destinationLat.toFixed(6)}?overview=full&geometries=geojson`;

    const osrmRes = await fetch(osrmUrl, { signal: osrmController.signal });
    clearTimeout(osrmTimer);

    if (osrmRes.ok) {
      const osrmData = (await osrmRes.json()) as any;
      const primary = osrmData.routes?.[0];
      if (primary && primary.geometry?.coordinates) {
        const distanceMeters = Math.round(Number(primary.distance || 0));
        const distanceKm = Number((distanceMeters / 1000).toFixed(2));
        const durationSeconds = Math.round(Number(primary.duration || 0));
        const durationMinutes = applyCityTrafficEta(distanceKm, durationSeconds / 60);
        // GeoJSON uses [longitude, latitude] -> convert to Leaflet [latitude, longitude]
        const leafletCoords: [number, number][] = primary.geometry.coordinates.map(
          ([lon, lat]: [number, number]) => [Number(lat.toFixed(6)), Number(lon.toFixed(6))]
        );

        const routeResult: GeoRouteResult = {
          distanceMeters,
          distanceKm,
          durationSeconds: durationMinutes * 60,
          durationMinutes,
          geometry: {
            type: "LineString",
            coordinates: leafletCoords,
          },
        };
        routeCache.set(key, { data: routeResult, time: Date.now() });
        return routeResult;
      }
    }
  } catch {
    // Fallback to straight-line geodesic approximation
  }

  // 3. Resilient Geodesic Road-Distance Approximation (Guarantees visible polyline)
  const R = 6371000;
  const sLat = Number(sourceLat.toFixed(6));
  const sLng = Number(sourceLng.toFixed(6));
  const dLat = Number(destinationLat.toFixed(6));
  const dLng = Number(destinationLng.toFixed(6));

  const dLatRad = ((dLat - sLat) * Math.PI) / 180;
  const dLonRad = ((dLng - sLng) * Math.PI) / 180;
  const a =
    Math.sin(dLatRad / 2) * Math.sin(dLatRad / 2) +
    Math.cos((sLat * Math.PI) / 180) *
      Math.cos((dLat * Math.PI) / 180) *
      Math.sin(dLonRad / 2) *
      Math.sin(dLonRad / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceMeters = Math.round(R * c * 1.25);
  const distanceKm = Number((distanceMeters / 1000).toFixed(2));
  const durationMinutes = Math.max(2, applyCityTrafficEta(distanceKm, (distanceKm / 35) * 60));

  const directFallback: GeoRouteResult = {
    distanceMeters,
    distanceKm,
    durationSeconds: durationMinutes * 60,
    durationMinutes,
    geometry: {
      type: "LineString",
      coordinates: [
        [sLat, sLng],
        [dLat, dLng],
      ],
    },
  };
  routeCache.set(key, { data: directFallback, time: Date.now() });
  return directFallback;
}

