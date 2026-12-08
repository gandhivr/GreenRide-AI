/**
 * M5 (N19): campuses, gates and public meeting points come from the server (GET /api/geo/campus), so
 * the app and the server use the same coordinates. The static location chips are kept only as a
 * first-paint fallback and are overwritten by the server's values as soon as the config loads.
 */
import { useEffect, useState } from "react";
import { LOCATION_PRESETS } from "./location-presets";
import { AHMEDABAD_LOCATIONS } from "./ahmedabad-locations";
import { applyCampusCoordinates, applyCampusLocations, type CampusConfig } from "./campus-model";

export * from "./campus-model";

/** Overwrite the static location chips and search list with the server's gates and meeting points. */
export function registerCampusLocations(cfg: CampusConfig): void {
  applyCampusLocations(LOCATION_PRESETS, cfg);
  applyCampusCoordinates(AHMEDABAD_LOCATIONS, cfg);
}

let cached: CampusConfig | null = null;
let inflight: Promise<CampusConfig> | null = null;

/** Loads the config once per page load (the server lets the browser cache it for an hour). */
export function loadCampusConfig(): Promise<CampusConfig> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = import("./ride-api")
      .then(({ apiRequest }) => apiRequest<CampusConfig>("/geo/campus"))
      .then((cfg) => {
        cached = cfg;
        registerCampusLocations(cfg);
        return cfg;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useCampusConfig(): { config: CampusConfig | null; error: string | null } {
  const [config, setConfig] = useState<CampusConfig | null>(cached);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadCampusConfig()
      .then((cfg) => alive && setConfig(cfg))
      .catch(
        (e: unknown) =>
          alive && setError(e instanceof Error ? e.message : "Campus list unavailable"),
      );
    return () => {
      alive = false;
    };
  }, []);
  return { config, error };
}
