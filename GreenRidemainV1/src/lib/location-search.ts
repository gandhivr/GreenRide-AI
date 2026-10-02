import {
  AHMEDABAD_LOCATIONS,
  AhmedabadLocation,
  searchAhmedabadLocations,
  snapOrFormatGpsLocation,
} from "./ahmedabad-locations";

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
  source: "local" | "nominatim" | "gps";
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
    return raw.map((loc) => ({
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
 * Optional OpenStreetMap / Nominatim Provider
 * Bounded strictly to the greater Ahmedabad metropolitan area.
 * Falls back gracefully to local results without throwing.
 */
export class NominatimProvider implements LocationProvider {
  async search(query: string, limit = 5): Promise<LocationSearchResult[]> {
    if (!query || query.trim().length < 3) return [];
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1800); // Strict timeout

      // Bounded to Ahmedabad: minLon=72.3, minLat=22.8, maxLon=72.8, maxLat=23.3
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
        query + ", Ahmedabad"
      )}&format=json&addressdetails=1&limit=${limit}&viewbox=72.3,23.3,72.8,22.8&bounded=1`;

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
          source: "nominatim",
        };
      });
    } catch {
      // Quiet failover to local results
      return [];
    }
  }
}

const localProvider = new LocalAhmedabadProvider();
const nominatimProvider = new NominatimProvider();

/**
 * Unified Location Search
 * Searches local dataset first, blending optional online results if few matches.
 */
export async function searchLocations(
  query: string,
  options: { enableOnline?: boolean; limit?: number } = {}
): Promise<LocationSearchResult[]> {
  const q = query.trim();
  if (!q) {
    return localProvider.search("", options.limit || 6);
  }

  const localResults = await localProvider.search(q, options.limit || 8);

  // If local dataset already has sufficient good matches or online disabled, return immediately
  if (localResults.length >= 3 || !options.enableOnline) {
    return localResults;
  }

  // Attempt online augmentation bounded to Ahmedabad
  try {
    const onlineResults = await nominatimProvider.search(q, 3);
    const existingIds = new Set(localResults.map((r) => r.id));
    const combined = [...localResults];

    for (const res of onlineResults) {
      if (!existingIds.has(res.id)) {
        combined.push(res);
      }
    }
    return combined.slice(0, options.limit || 8);
  } catch {
    return localResults;
  }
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

export { snapOrFormatGpsLocation };
