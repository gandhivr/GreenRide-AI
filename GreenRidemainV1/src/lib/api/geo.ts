import { API_BASE_URL } from '../ride-api';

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
    const res = await fetch(url, { signal: controller.signal });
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
    const res = await fetch(url, { signal: controller.signal });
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

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const url = `${API_BASE_URL}/geo/route?sourceLat=${sourceLat.toFixed(6)}&sourceLng=${sourceLng.toFixed(
      6
    )}&destinationLat=${destinationLat.toFixed(6)}&destinationLng=${destinationLng.toFixed(6)}`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return null;

    const json = await res.json();
    const result: GeoRouteResult = json?.distanceKm !== undefined ? json : json?.data;
    if (result && result.geometry?.coordinates) {
      routeCache.set(key, { data: result, time: Date.now() });
      return result;
    }
    return null;
  } catch {
    return null;
  }
}
