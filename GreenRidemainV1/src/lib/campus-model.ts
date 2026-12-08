/**
 * M5: campus / gate / affiliation helpers with no imports (unit-tested with node --test).
 */
export interface CampusGate {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface Campus {
  id: string;
  name: string;
  centre: { lat: number; lng: number };
  radiusM: number;
  gates: CampusGate[];
}

export interface CampusConfig {
  version: string;
  provisional: boolean;
  note: string;
  gateMatchRadiusM: number;
  campuses: Campus[];
  meetingPoints: Array<{ id: string; name: string; address: string; lat: number; lng: number }>;
  institutes: Array<{ code: string; name: string; campusIds: string[]; synthetic?: boolean }>;
  passengerPolicy: string;
}

export type AffiliationStatus = "unassigned" | "pending" | "verified";

export interface Affiliation {
  status?: AffiliationStatus;
  campusIds?: string[];
  instituteCode?: string | null;
  source?: "roster" | "admin";
  reason?: string | null;
  at?: string;
  requested?: { campusId?: string; gateId?: string; via?: string; at?: string };
}

/** Window event fired when the server pushes `affiliation_updated` for the signed-in person. */
export const AFFILIATION_UPDATED_EVENT = "greenride:affiliation-updated";

export function affiliationLabel(status: string | null | undefined): string {
  if (status === "verified") return "Campus confirmed";
  if (status === "pending") return "Waiting for a reviewer";
  return "Campus not confirmed yet";
}

export interface GateOption {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  campusId: string;
  campusName: string;
  /** False when the person is not (yet) confirmed for this gate's campus. */
  permitted: boolean;
}

/** Every gate of every campus, marked with whether these campus ids allow it. */
export function gateOptions(
  cfg: Pick<CampusConfig, "campuses"> | null | undefined,
  permittedCampusIds: string[] = [],
): GateOption[] {
  if (!cfg) return [];
  return cfg.campuses.flatMap((c) =>
    c.gates.map((g) => ({
      ...g,
      campusId: c.id,
      campusName: c.name,
      permitted: permittedCampusIds.includes(c.id),
    })),
  );
}

/** The campus ids a person may use: only a verified affiliation counts. */
export function permittedCampusIds(a: Affiliation | null | undefined): string[] {
  return a?.status === "verified" ? [...(a.campusIds ?? [])] : [];
}

/** Overwrite location chips (by id) with the server's gates and meeting points; adds missing ones. */
export function applyCampusLocations(
  presets: Array<{ id: string; name: string; address: string; lat: number; lng: number }>,
  cfg: Pick<CampusConfig, "campuses" | "meetingPoints">,
): void {
  const upsert = (id: string, name: string, address: string, lat: number, lng: number) => {
    const existing = presets.find((p) => p.id === id);
    if (existing) Object.assign(existing, { name, address, lat, lng });
    else presets.push({ id, name, address, lat, lng });
  };
  for (const c of cfg.campuses)
    for (const g of c.gates) upsert(g.id, g.name, g.address, g.lat, g.lng);
  for (const p of cfg.meetingPoints) upsert(p.id, p.name, p.address, p.lat, p.lng);
}

/**
 * The same for the city search list (N19): coordinates come from the server by id; names and area
 * text are kept, so what people search for (and the M1 harness selector) does not change.
 */
export function applyCampusCoordinates(
  list: Array<{ id: string; latitude: number; longitude: number }>,
  cfg: Pick<CampusConfig, "campuses" | "meetingPoints">,
): void {
  const byId = new Map<string, { lat: number; lng: number }>();
  for (const c of cfg.campuses) for (const g of c.gates) byId.set(g.id, g);
  for (const p of cfg.meetingPoints) byId.set(p.id, p);
  for (const item of list) {
    const hit = byId.get(item.id);
    if (hit) {
      item.latitude = hit.lat;
      item.longitude = hit.lng;
    }
  }
}

/** The gate at these coordinates (within ~5 m), so the server can check the gate id it is sent. */
export function gateIdAt(
  cfg: Pick<CampusConfig, "campuses"> | null | undefined,
  lat: number,
  lng: number,
): string | undefined {
  if (!cfg || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  for (const c of cfg.campuses) {
    for (const g of c.gates) {
      if (Math.abs(g.lat - lat) < 0.00005 && Math.abs(g.lng - lng) < 0.00005) return g.id;
    }
  }
  return undefined;
}

/** Human text for the server's campus/gate error codes (M5). */
export function campusErrorText(code: string | undefined, fallback: string): string {
  switch (code) {
    case "GATE_REQUIRED":
      return "Rides to or from campus start and end at a campus gate. Choose one of the gates.";
    case "UNKNOWN_GATE":
    case "GATE_LOCATION_MISMATCH":
      return "That gate is not on the campus list any more. Choose the gate again.";
    case "HOME_LOCATION_REQUIRED":
      return "Choose your home area or a public meeting point on the map before saving.";
    default:
      return fallback;
  }
}
