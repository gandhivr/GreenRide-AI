export interface LocationPreset {
  id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
}

export const LOCATION_PRESETS: LocationPreset[] = [
  { id: "lj-main-gate", name: "📍 LJ Campus Main Gate", address: "LJ University Campus Gate 1, Sarkhej - Gandhinagar Hwy", lng: 72.5030, lat: 23.0000 },
  { id: "lj-canteen", name: "📍 LJ Canteen & Central Hub", address: "LJ University Canteen, Campus Center", lng: 72.5035, lat: 23.0010 },
  { id: "iscon", name: "📍 Iscon Cross Roads", address: "Iscon Cross Roads, SG Highway, Ahmedabad", lng: 72.5120, lat: 23.0270 },
  { id: "pakwan", name: "📍 Pakwan Cross Roads", address: "Pakwan Cross Roads, SG Highway", lng: 72.5180, lat: 23.0380 },
  { id: "shivranjani", name: "📍 Satellite / Shivranjani", address: "Shivranjani Cross Roads, Satellite, Ahmedabad", lng: 72.5320, lat: 23.0240 },
  { id: "prahlad-nagar", name: "📍 Prahlad Nagar Garden", address: "Prahlad Nagar Corporate Road, Ahmedabad", lng: 72.5090, lat: 23.0120 },
  { id: "commerce-six", name: "📍 Commerce Six Roads / Navrangpura", address: "Commerce Six Roads, Navrangpura", lng: 72.5520, lat: 23.0370 },
  { id: "maninagar", name: "📍 Maninagar Railway Station", address: "Maninagar Railway Station, Maninagar", lng: 72.6020, lat: 22.9980 },
  { id: "airport", name: "📍 SVPI International Airport", address: "SVPI Airport, Hansol, Ahmedabad", lng: 72.6270, lat: 23.0770 },
  { id: "gota", name: "📍 Gota Bridge / SG Highway North", address: "Gota Cross Roads, SG Highway", lng: 72.5380, lat: 23.1020 },
];

/**
 * Finds a matching location preset by name or keyword.
 */
export function findMatchingPreset(text: string): LocationPreset | undefined {
  if (!text || !text.trim()) return undefined;
  const q = text.toLowerCase().trim();
  return LOCATION_PRESETS.find(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.address.toLowerCase().includes(q) ||
      q.includes(p.id) ||
      q.includes("lj") && p.id.includes("lj")
  );
}

/**
 * Returns current browser GPS location coordinates if supported and permitted.
 */
export async function getBrowserLocation(): Promise<{ lng: number; lat: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Browser geolocation is not supported on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lng: Number(pos.coords.longitude.toFixed(6)),
          lat: Number(pos.coords.latitude.toFixed(6)),
        });
      },
      (err) => {
        reject(new Error(err.message || "Failed to retrieve current location."));
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });
}
