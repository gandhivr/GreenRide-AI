/**
 * M5: campuses, their gates, public meeting points and the institute → campus map, in one place.
 * Served to the web app at GET /api/geo/campus so the server and the app use the same coordinates
 * (N19). Everything that decides "is this endpoint a campus gate?" goes through classifyEndpoint().
 *
 * PROVISIONAL, SYNTHETIC DATA. LJ has not yet supplied its institute → campus → gate mapping or
 * surveyed gate coordinates (plan §2, open decision 3). The values below are the ones the app already
 * used, and the only institute is the clearly synthetic DEMO-INST, which is hidden in production.
 */
import { ApiError } from '../utils/ApiError.util.js';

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
  /** Anything closer than this to the centre is "on campus" and must be one of the gates. */
  radiusM: number;
  gates: CampusGate[];
}

export interface MeetingPoint {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface Institute {
  code: string;
  name: string;
  campusIds: string[];
  /** Seeded for demos and tests only; never offered in production. */
  synthetic?: boolean;
}

export interface CampusConfig {
  version: string;
  provisional: boolean;
  note: string;
  campuses: Campus[];
  meetingPoints: MeetingPoint[];
  institutes: Institute[];
}

/** An endpoint this close to a gate IS that gate (the server stores the gate's own coordinates). */
export const GATE_MATCH_RADIUS_M = 50;

export const PASSENGER_INSTITUTE_POLICIES = ['any_lj', 'same_campus', 'same_institute'] as const;
export type PassengerInstitutePolicy = (typeof PASSENGER_INSTITUTE_POLICIES)[number];

const SEEDED_CONFIG: CampusConfig = {
  version: '2026-12-08.seed-1',
  provisional: true,
  note:
    'Provisional, synthetic mapping. LJ has not yet supplied institute → campus → gate data or surveyed gate ' +
    'coordinates (plan §2, open decision 3). DEMO-INST is a made-up institute for demos and tests.',
  campuses: [
    {
      id: 'lj-main',
      name: 'LJ University Campus (S.G. Highway)',
      centre: { lat: 22.9925, lng: 72.4888 },
      radiusM: 900,
      gates: [
        {
          id: 'lj-main-gate',
          name: 'LJ Campus Main Gate',
          address: 'LJ University Campus Gate 1, L.J. College Road, Near Saket 2',
          lat: 22.9975,
          lng: 72.4888,
        },
        {
          id: 'lj-sanand-gate',
          name: 'LJ Campus Sanand Circle Gate',
          address: 'LJ University Campus, Sanand Circle side gate',
          lat: 22.9875,
          lng: 72.4887,
        },
      ],
    },
  ],
  // Public meeting points: the same list and coordinates the web app's location chips use.
  meetingPoints: [
    { id: 'iscon', name: 'Iscon Cross Roads', address: 'Iscon Cross Roads, SG Highway, Ahmedabad', lat: 23.0273, lng: 72.5075 },
    { id: 'pakwan', name: 'Pakwan Cross Roads', address: 'Pakwan Cross Roads, SG Highway & Sindhu Bhavan', lat: 23.0387, lng: 72.5118 },
    { id: 'shivranjani', name: 'Satellite / Shivranjani', address: 'Shivranjani Cross Roads, Satellite, Ahmedabad', lat: 23.0244, lng: 72.5302 },
    { id: 'prahlad-nagar', name: 'Prahlad Nagar Garden', address: 'Prahlad Nagar AUDA Garden, Corporate Road', lat: 23.013, lng: 72.5061 },
    { id: 'commerce-six', name: 'Commerce Six Roads / Navrangpura', address: 'Commerce Six Roads, Navrangpura', lat: 23.0407, lng: 72.5531 },
    { id: 'maninagar', name: 'Maninagar Railway Station', address: 'Maninagar Railway Station, Maninagar', lat: 22.9987, lng: 72.6109 },
    { id: 'airport', name: 'SVPI International Airport', address: 'SVPI Airport, Hansol, Ahmedabad', lat: 23.0759, lng: 72.6306 },
    { id: 'gota-vasantnagar', name: 'Gota / Vasant Nagar Township', address: 'Vasant Nagar Township, Gota, SG Highway, Ahmedabad', lat: 23.105, lng: 72.536 },
    { id: 'gota', name: 'Gota Bridge / SG Highway North', address: 'Gota Cross Roads, SG Highway', lat: 23.102, lng: 72.538 },
  ],
  institutes: [{ code: 'DEMO-INST', name: 'Demo Institute (synthetic)', campusIds: ['lj-main'], synthetic: true }],
};

const R_EARTH_M = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Throws on an inconsistent config. Runs at module load, so a bad config stops the server starting. */
export function validateCampusConfig(cfg: CampusConfig): CampusConfig {
  const ids = new Set<string>();
  const unique = (id: string, what: string) => {
    if (!id || ids.has(id)) throw new Error(`Campus config: duplicate or empty ${what} id "${id}"`);
    ids.add(id);
  };
  for (const c of cfg.campuses) {
    unique(c.id, 'campus');
    if (!(c.radiusM > 0)) throw new Error(`Campus config: campus "${c.id}" needs a positive radiusM`);
    if (!c.gates.length) throw new Error(`Campus config: campus "${c.id}" has no gates`);
    for (const g of c.gates) {
      unique(g.id, 'gate');
      if (distanceM(c.centre, g) > c.radiusM) {
        throw new Error(`Campus config: gate "${g.id}" lies outside the radius of campus "${c.id}"`);
      }
    }
  }
  for (const p of cfg.meetingPoints) unique(p.id, 'meeting point');
  const codes = new Set<string>();
  for (const i of cfg.institutes) {
    if (!i.code || codes.has(i.code)) throw new Error(`Campus config: duplicate or empty institute code "${i.code}"`);
    codes.add(i.code);
    for (const campusId of i.campusIds) {
      if (!cfg.campuses.some((c) => c.id === campusId)) {
        throw new Error(`Campus config: institute "${i.code}" refers to unknown campus "${campusId}"`);
      }
    }
  }
  return cfg;
}

validateCampusConfig(SEEDED_CONFIG);

let override: CampusConfig | null = null;

/** Tests only: replace the config (pass null to restore the seeded one). */
export function __setCampusConfigForTests(cfg: CampusConfig | null): void {
  if (process.env.NODE_ENV !== 'test') throw new Error('__setCampusConfigForTests is for tests only');
  override = cfg ? validateCampusConfig(cfg) : null;
}

/** The active config. Synthetic institutes are left out in production. */
export function getCampusConfig(): CampusConfig {
  const cfg = override ?? SEEDED_CONFIG;
  if (process.env.NODE_ENV !== 'production') return cfg;
  return { ...cfg, institutes: cfg.institutes.filter((i) => !i.synthetic) };
}

export function findCampus(id: string): Campus | undefined {
  return getCampusConfig().campuses.find((c) => c.id === id);
}

export function findGate(id: string): { gate: CampusGate; campus: Campus } | undefined {
  for (const campus of getCampusConfig().campuses) {
    const gate = campus.gates.find((g) => g.id === id);
    if (gate) return { gate, campus };
  }
  return undefined;
}

/** Exact, case-insensitive match against the known institute codes. Never a fuzzy guess. */
export function resolveInstituteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const wanted = raw.trim().toUpperCase();
  if (!wanted) return null;
  return getCampusConfig().institutes.find((i) => i.code.toUpperCase() === wanted)?.code ?? null;
}

export function campusesForInstitute(code: string): string[] {
  return getCampusConfig().institutes.find((i) => i.code === code)?.campusIds ?? [];
}

/** Passenger eligibility policy for M6 dispatch. An invalid value stops the server starting. */
export function passengerInstitutePolicy(): PassengerInstitutePolicy {
  const raw = (process.env.PASSENGER_INSTITUTE_POLICY ?? '').trim();
  if (!raw) return 'any_lj';
  if ((PASSENGER_INSTITUTE_POLICIES as readonly string[]).includes(raw)) return raw as PassengerInstitutePolicy;
  throw new Error(
    `PASSENGER_INSTITUTE_POLICY must be one of ${PASSENGER_INSTITUTE_POLICIES.join(', ')} (got "${raw}")`,
  );
}

passengerInstitutePolicy();

export type EndpointClass =
  | { kind: 'gate'; gate: CampusGate; campus: Campus }
  | { kind: 'outside' };

const gateSummary = (campus: Campus) => campus.gates.map((g) => ({ id: g.id, name: g.name, lat: g.lat, lng: g.lng }));

/**
 * What an endpoint is, as far as campus access goes. `coordinates` is [lng, lat].
 * - a gateId that does not exist → 400 UNKNOWN_GATE
 * - a gateId more than 50 m from that gate's coordinates → 400 GATE_LOCATION_MISMATCH
 * - within 50 m of a gate (with or without its id) → that gate
 * - inside a campus but not at a gate → 400 GATE_REQUIRED (with the campus's gates)
 * - anything else → outside (ordinary rides between non-campus points are unchanged)
 */
export function classifyEndpoint(coordinates: [number, number], gateId?: string | null): EndpointClass {
  const point = { lng: Number(coordinates?.[0]), lat: Number(coordinates?.[1]) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
    throw ApiError.withCode(400, 'A location needs valid coordinates', 'INVALID_LOCATION');
  }
  if (gateId) {
    const hit = findGate(gateId);
    if (!hit) throw ApiError.withCode(400, 'That campus gate does not exist', 'UNKNOWN_GATE');
    if (distanceM(point, hit.gate) > GATE_MATCH_RADIUS_M) {
      throw ApiError.withCode(
        400,
        `The location sent for ${hit.gate.name} does not match that gate. Pick the gate again.`,
        'GATE_LOCATION_MISMATCH',
      );
    }
    return { kind: 'gate', gate: hit.gate, campus: hit.campus };
  }
  let nearest: { gate: CampusGate; campus: Campus; d: number } | null = null;
  for (const campus of getCampusConfig().campuses) {
    for (const gate of campus.gates) {
      const d = distanceM(point, gate);
      if (d <= GATE_MATCH_RADIUS_M && (!nearest || d < nearest.d)) nearest = { gate, campus, d };
    }
  }
  if (nearest) return { kind: 'gate', gate: nearest.gate, campus: nearest.campus };
  for (const campus of getCampusConfig().campuses) {
    if (distanceM(point, campus.centre) <= campus.radiusM) {
      throw ApiError.withCode(
        400,
        `Rides to or from ${campus.name} start and end at a campus gate. Choose one of its gates.`,
        'GATE_REQUIRED',
      ).withDetails({ campusId: campus.id, gates: gateSummary(campus) });
    }
  }
  return { kind: 'outside' };
}

/** The public JSON served at GET /api/geo/campus. No people, only places. */
export function publicCampusConfig() {
  const cfg = getCampusConfig();
  return {
    version: cfg.version,
    provisional: cfg.provisional,
    note: cfg.note,
    gateMatchRadiusM: GATE_MATCH_RADIUS_M,
    campuses: cfg.campuses.map((c) => ({
      id: c.id,
      name: c.name,
      centre: c.centre,
      radiusM: c.radiusM,
      gates: c.gates.map((g) => ({ id: g.id, name: g.name, address: g.address, lat: g.lat, lng: g.lng })),
    })),
    meetingPoints: cfg.meetingPoints,
    institutes: cfg.institutes.map((i) => ({ code: i.code, name: i.name, campusIds: i.campusIds, synthetic: Boolean(i.synthetic) })),
    passengerPolicy: passengerInstitutePolicy(),
  };
}
