export interface LocationPreset {
  id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
}

// M5 (N19): campus gates and meeting points below are a first-paint fallback only. Once the app
// loads GET /api/geo/campus, lib/campus.ts overwrites them (by id) with the server's values, so the
// app and the server always use the same gate coordinates.
export const LOCATION_PRESETS: LocationPreset[] = [
  {
    id: "lj-main-gate",
    name: "LJ Campus Main Gate",
    address: "LJ University Campus Gate 1, L.J. College Road, Near Saket 2",
    lng: 72.4888,
    lat: 22.9975,
  },
  {
    id: "lj-sanand-gate",
    name: "LJ Campus Sanand Circle Gate",
    address: "LJ University Campus, Sanand Circle side gate",
    lng: 72.4887,
    lat: 22.9875,
  },
  {
    id: "lj-canteen",
    name: "LJ Canteen & Central Hub",
    address: "LJ University Canteen, Central Campus",
    lng: 72.4895,
    lat: 22.9965,
  },
  {
    id: "iscon",
    name: "Iscon Cross Roads",
    address: "Iscon Cross Roads, SG Highway, Ahmedabad",
    lng: 72.5075,
    lat: 23.0273,
  },
  {
    id: "pakwan",
    name: "Pakwan Cross Roads",
    address: "Pakwan Cross Roads, SG Highway & Sindhu Bhavan",
    lng: 72.5118,
    lat: 23.0387,
  },
  {
    id: "shivranjani",
    name: "Satellite / Shivranjani",
    address: "Shivranjani Cross Roads, Satellite, Ahmedabad",
    lng: 72.5302,
    lat: 23.0244,
  },
  {
    id: "prahlad-nagar",
    name: "Prahlad Nagar Garden",
    address: "Prahlad Nagar AUDA Garden, Corporate Road",
    lng: 72.5061,
    lat: 23.013,
  },
  {
    id: "commerce-six",
    name: "Commerce Six Roads / Navrangpura",
    address: "Commerce Six Roads, Navrangpura",
    lng: 72.5531,
    lat: 23.0407,
  },
  {
    id: "maninagar",
    name: "Maninagar Railway Station",
    address: "Maninagar Railway Station, Maninagar",
    lng: 72.6109,
    lat: 22.9987,
  },
  {
    id: "airport",
    name: "SVPI International Airport",
    address: "SVPI Airport, Hansol, Ahmedabad",
    lng: 72.6306,
    lat: 23.0759,
  },
  {
    id: "gota-vasantnagar",
    name: "Gota / Vasant Nagar Township",
    address: "Vasant Nagar Township, Gota, SG Highway, Ahmedabad",
    lng: 72.536,
    lat: 23.105,
  },
  {
    id: "gota",
    name: "Gota Bridge / SG Highway North",
    address: "Gota Cross Roads, SG Highway",
    lng: 72.538,
    lat: 23.102,
  },
];

import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import {
  AHMEDABAD_LOCATIONS,
  findMatchingAhmedabadLocation,
  snapOrFormatGpsLocation,
  getNearestAhmedabadLocation,
} from "./ahmedabad-locations";

/**
 * Exact (case-insensitive) lookup by preset or known-place name — never a fuzzy guess.
 * Used for deep links and typed text, so a partial word ("lj", "ga") can never silently become
 * a real location; anything else must be picked from the suggestions list or the map.
 */
export function findExactPreset(text: string): LocationPreset | undefined {
  const q = (text || "")
    .trim()
    .toLowerCase()
    .replace(/,\s*ahmedabad$/, "")
    .trim();
  if (!q) return undefined;
  const preset = LOCATION_PRESETS.find(
    (p) => p.name.toLowerCase() === q || p.address.toLowerCase() === q,
  );
  if (preset) return preset;
  const place = AHMEDABAD_LOCATIONS.find((l) => l.name.toLowerCase() === q);
  return place
    ? {
        id: place.id,
        name: place.name,
        address: `${place.name}, ${place.area}, ${place.city}`,
        lng: place.longitude,
        lat: place.latitude,
      }
    : undefined;
}

/**
 * Finds a matching location preset by name or keyword.
 * Checks fixed presets first, then seamlessly checks the full Ahmedabad dataset.
 */
export function findMatchingPreset(text: string): LocationPreset | undefined {
  if (!text || !text.trim()) return undefined;
  const q = text.toLowerCase().trim();
  if (q.includes("gota") || q.includes("vasant")) {
    const gotaMatch =
      LOCATION_PRESETS.find((p) => p.id === "gota-vasantnagar") ||
      LOCATION_PRESETS.find((p) => p.id === "gota");
    if (gotaMatch) return gotaMatch;
  }
  const presetMatch = LOCATION_PRESETS.find(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q) ||
      q.includes(p.id) ||
      (q.includes("lj") && p.id.includes("lj")),
  );
  if (presetMatch) return presetMatch;

  // Fallback to broader Ahmedabad city dataset
  const ahmedabadMatch = findMatchingAhmedabadLocation(text);
  if (ahmedabadMatch) {
    return {
      id: ahmedabadMatch.id,
      name: ahmedabadMatch.name,
      address: ahmedabadMatch.fullAddress,
      lng: ahmedabadMatch.longitude,
      lat: ahmedabadMatch.latitude,
    };
  }

  return undefined;
}

/**
 * Returns the nearest location preset based on GPS coordinates [lng, lat].
 */
export function getNearestLocationPreset(lng: number, lat: number): LocationPreset {
  let minDistance = Infinity;
  let nearest = LOCATION_PRESETS[0];

  for (const preset of LOCATION_PRESETS) {
    const dist = Math.hypot(preset.lng - lng, preset.lat - lat);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = preset;
    }
  }

  return nearest;
}

/**
 * Resolves a human-readable location name from coordinates or generic address.
 */
export function resolveLocationName(address?: string, lng?: number, lat?: number): string {
  const cleanAddr = address ? address.trim() : "";
  const isGeneric = !cleanAddr || /current\s*gps|my\s*location|gps\s*location/i.test(cleanAddr);

  if (!isGeneric && cleanAddr) {
    return cleanAddr;
  }

  if (lng !== undefined && lat !== undefined && !isNaN(lng) && !isNaN(lat)) {
    const snapped = snapOrFormatGpsLocation(lat, lng, 400);
    return snapped.label.replace(", Ahmedabad", "");
  }

  return cleanAddr || "Location not specified";
}

/**
 * Returns current GPS location coordinates and resolved human-readable area name.
 * On native Android/iOS (Capacitor), requests runtime permissions and uses the native location provider.
 * On web browsers, uses the standard navigator.geolocation API with detailed error mapping.
 */
export async function getBrowserLocation(): Promise<{ lng: number; lat: number; name: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      let permStatus = await Geolocation.checkPermissions();
      if (permStatus.location !== "granted") {
        permStatus = await Geolocation.requestPermissions({ permissions: ["location"] });
      }

      if (permStatus.location === "denied") {
        throw new Error(
          "Location permission was denied. Please allow location access in your device settings to find nearby rides.",
        );
      }

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      });

      const lng = Number(position.coords.longitude.toFixed(6));
      const lat = Number(position.coords.latitude.toFixed(6));
      const name = resolveLocationName(undefined, lng, lat);
      return { lng, lat, name };
    } catch (err: any) {
      if (err.message && err.message.includes("permission")) {
        throw err;
      }
      // If native location failed (e.g. GPS toggled off or indoor timeout), try web fallback or throw clear error
      if (
        err.message &&
        (err.message.includes("disabled") || err.message.includes("Location services"))
      ) {
        throw new Error(
          "Device location (GPS) is turned off. Please turn on Location in your device quick settings.",
        );
      }
      throw new Error(
        err?.message ||
          "Unable to acquire GPS lock. Please check your location settings or pick a stop manually.",
      );
    }
  }

  // Fallback for Web / Desktop / Mobile Browser
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      reject(
        new Error(
          "Geolocation is not supported by your browser. Please select your pickup point manually.",
        ),
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lng = Number(pos.coords.longitude.toFixed(6));
        const lat = Number(pos.coords.latitude.toFixed(6));
        const name = resolveLocationName(undefined, lng, lat);
        resolve({ lng, lat, name });
      },
      (err) => {
        let errorMsg = "Failed to retrieve current location.";
        if (err.code === 1) {
          errorMsg = "Location access denied. Please allow location permissions in your browser.";
        } else if (err.code === 2) {
          errorMsg = "Location unavailable. Please check that GPS or WiFi location is enabled.";
        } else if (err.code === 3) {
          errorMsg = "Location request timed out. Please try again or select a preset location.";
        }
        reject(new Error(errorMsg));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}
