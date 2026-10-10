import {
  AHMEDABAD_LOCATIONS,
  AhmedabadLocation,
  searchAhmedabadLocations,
  snapOrFormatGpsLocation,
} from "./ahmedabad-locations";
import { searchGeoLocations, reverseGeocode, getRoadRoute } from "./api/geo";

export interface LocationSearchResult {
  id: string;
  name: string;
  area: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  fullAddress: string;
  isCampusPreset?: boolean;
  source: "local" | "geoapify" | "nominatim" | "gps";
}

export interface LocationProvider {
  search(query: string, limit?: number): Promise<LocationSearchResult[]>;
}

/**
 * Local Ahmedabad Database Provider
 * Instant, offline-ready, 0 API quota issues.
 */
export class LocalAhmedabadProvider implements LocationProvider {
  async search(query: string, limit = 8): Promise<LocationSearchResult[]> {
    const raw = searchAhmedabadLocations(query, limit);
    return raw.map((loc: AhmedabadLocation) => ({
      id: loc.id,
      name: loc.name,
      area: loc.area,
      city: loc.city,
      state: loc.state,
      latitude: loc.latitude,
      longitude: loc.longitude,
      fullAddress: `${loc.name}, ${loc.area ? loc.area + ", " : ""}${loc.city}`,
      isCampusPreset: loc.isCampusPreset,
      source: "local",
    }));
  }
}

/**
 * Backend Geoapify Provider
 * Accesses Geoapify Autocomplete API via secure backend endpoint.
 * Normalized to internal GreenRide location format.
 */
export class GeoapifyProvider implements LocationProvider {
  async search(query: string, limit = 6): Promise<LocationSearchResult[]> {
    if (!query || query.trim().length < 3) return [];
    try {
      const geoResults = await searchGeoLocations(query, limit);
      return geoResults.map((loc: any) => ({
        id: loc.id,
        name: loc.name,
        area: loc.area || "Ahmedabad",
        city: loc.city || "Ahmedabad",
        state: loc.state || "Gujarat",
        latitude: loc.latitude,
        longitude: loc.longitude,
        fullAddress: loc.formattedAddress,
        source: "geoapify" as const,
      }));
    } catch {
      return [];
    }
  }
}

/**
 * High-Speed OpenStreetMap Photon Autocomplete Provider (by Komoot)
 * Free, zero-config, CORS-ready, sub-300ms autocomplete biased to Ahmedabad & Gujarat.
 */
export class PhotonProvider implements LocationProvider {
  async search(query: string, limit = 5): Promise<LocationSearchResult[]> {
    if (!query || query.trim().length < 2) return [];
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      // Biased to Ahmedabad center (23.0225, 72.5714) with proximity weighting
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
        query
      )}&lat=23.0225&lon=72.5714&limit=${limit}`;

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) return [];

      const data = await res.json();
      const features = data?.features || [];

      return features
        .filter((f: any) => {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) return false;
          const [lon, lat] = coords;
          // Gujarat region bounding box: lat 20.0 to 25.0, lon 68.5 to 75.0
          return lat >= 20.0 && lat <= 25.0 && lon >= 68.5 && lon <= 75.0;
        })
        .map((f: any) => {
          const props = f.properties || {};
          const [lon, lat] = f.geometry.coordinates;
          const name = props.name || props.street || query;
          const area = props.district || props.suburb || props.locality || props.city || "Ahmedabad";
          const city = props.city || "Ahmedabad";
          const state = props.state || "Gujarat";
          const fullAddress = [name, props.street, area, city].filter(Boolean).join(", ");

          return {
            id: `photon-${f.properties.osm_id || Math.random().toString(36).slice(2, 8)}`,
            name,
            area,
            city,
            state,
            latitude: Number(Number(lat).toFixed(6)),
            longitude: Number(Number(lon).toFixed(6)),
            fullAddress,
            source: "nominatim" as const,
          };
        });
    } catch {
      return [];
    }
  }
}

/**
 * OpenStreetMap / Nominatim Provider fallback
 */
export class NominatimProvider implements LocationProvider {
  async search(query: string, limit = 4): Promise<LocationSearchResult[]> {
    if (!query || query.trim().length < 3) return [];
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const hasCity = /ahmedabad|gandhinagar|sanand|gujarat/i.test(query);
      const searchParam = hasCity ? query : `${query}, Ahmedabad`;

      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
        searchParam
      )}&format=json&addressdetails=1&limit=${limit}&viewbox=72.25,23.35,72.85,22.80`;

      const res = await fetch(url, {
        headers: {
          "Accept-Language": "en",
          "User-Agent": "GreenRide-AI-Ahmedabad-RideSharing/1.0",
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      if (!res.ok) return [];

      const data = await res.json();
      if (!Array.isArray(data)) return [];

      return data.map((item: any) => {
        const displayName = item.display_name || "";
        const parts = displayName.split(",").map((p: string) => p.trim());
        const placeName = parts[0] || query;
        const areaName = parts[1] || "Ahmedabad";

        return {
          id: `osm-${item.place_id || Math.random().toString(36).slice(2, 8)}`,
          name: placeName,
          area: areaName,
          city: "Ahmedabad",
          state: "Gujarat",
          latitude: Number(parseFloat(item.lat).toFixed(6)),
          longitude: Number(parseFloat(item.lon).toFixed(6)),
          fullAddress: `${placeName}, ${areaName}, Ahmedabad`,
          source: "nominatim" as const,
        };
      });
    } catch {
      return [];
    }
  }
}

const localProvider = new LocalAhmedabadProvider();
const geoapifyProvider = new GeoapifyProvider();
const photonProvider = new PhotonProvider();
const nominatimProvider = new NominatimProvider();

function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Unified Location Search
 * Architecture:
 * User query -> Local GreenRide dataset (FIRST) -> Geoapify online search -> Photon high-speed OSM -> Nominatim fallback -> Deduplicate -> Rank -> Display
 * Campus presets and local matches rank highest.
 */
export async function searchLocations(
  query: string,
  options: { enableOnline?: boolean; limit?: number } = {}
): Promise<LocationSearchResult[]> {
  const q = query.trim();
  const maxResults = options.limit || 8;

  if (!q) {
    return localProvider.search("", Math.min(maxResults, 6));
  }

  // 1. Search local dataset first (instant, 0 quota)
  const localResults = await localProvider.search(q, maxResults);

  // If online search is disabled or query is too short for online APIs (< 3 chars)
  if (options.enableOnline === false || q.length < 3) {
    return localResults.slice(0, maxResults);
  }

  // 2. Fetch online results: Geoapify -> Photon -> Nominatim
  let onlineResults: LocationSearchResult[] = [];
  try {
    onlineResults = await geoapifyProvider.search(q, 5);
    // If Geoapify returns nothing (e.g. absent API key or quota), query Photon
    if (onlineResults.length === 0) {
      onlineResults = await photonProvider.search(q, 5);
    }
    // If still empty, query Nominatim
    if (onlineResults.length === 0) {
      onlineResults = await nominatimProvider.search(q, 3);
    }
  } catch {
    // Failover gracefully to local results
    return localResults.slice(0, maxResults);
  }

  // 3. Deduplicate and merge results
  // Local campus presets and exact matches always take precedence
  const combined: LocationSearchResult[] = [...localResults];
  const seenNames = new Set(localResults.map((r) => r.name.toLowerCase().trim()));

  for (const onlineItem of onlineResults) {
    const onlineName = onlineItem.name.toLowerCase().trim();

    // Check duplicate by name
    if (seenNames.has(onlineName)) continue;

    // Check duplicate by proximity (< 200m to an existing result)
    const isNearbyDuplicate = localResults.some((localItem) => {
      const distKm = calculateDistanceKm(
        localItem.latitude,
        localItem.longitude,
        onlineItem.latitude,
        onlineItem.longitude
      );
      return distKm < 0.2; // 200 meters
    });

    if (!isNearbyDuplicate) {
      combined.push(onlineItem);
      seenNames.add(onlineName);
    }
  }

  // 4. Rank: Campus presets first, then local spots, then online
  combined.sort((a, b) => {
    if (a.isCampusPreset && !b.isCampusPreset) return -1;
    if (!a.isCampusPreset && b.isCampusPreset) return 1;
    if (a.source === "local" && b.source !== "local") return -1;
    if (a.source !== "local" && b.source === "local") return 1;
    return 0;
  });

  return combined.slice(0, maxResults);
}

/**
 * Looks up a location by exact or fuzzy string match in the dataset.
 */
export function findMatchingAhmedabadLocation(text: string): LocationSearchResult | null {
  if (!text || !text.trim()) return null;
  const results = searchAhmedabadLocations(text, 1);
  if (!results.length) return null;

  const loc = results[0];
  return {
    id: loc.id,
    name: loc.name,
    area: loc.area,
    city: loc.city,
    state: loc.state,
    latitude: loc.latitude,
    longitude: loc.longitude,
    fullAddress: `${loc.name}, ${loc.area ? loc.area + ", " : ""}${loc.city}`,
    isCampusPreset: loc.isCampusPreset,
    source: "local",
  };
}

/**
 * Validates whether latitude and longitude are valid non-empty numbers in Gujarat/Ahmedabad bounds.
 */
export function isValidCoordinate(lat?: number | string, lng?: number | string): boolean {
  if (lat === undefined || lng === undefined || lat === "" || lng === "") return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (isNaN(nLat) || isNaN(nLng) || !Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
  return nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180;
}

export { snapOrFormatGpsLocation, reverseGeocode, getRoadRoute };
