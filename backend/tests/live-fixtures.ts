/**
 * M6 live commute fixtures. Synthetic accounts only (*@greenride.test), seeded campus (provisional).
 *
 * Geometry: a driver's home area H is ~4.2 km north-east of the LJ main gate. A passenger pickup P
 * lies on the straight line H → gate, about 1.4 km from H, so a driver at H passes it with no detour.
 */
import type { TestServer } from './helpers.js';
import { makeActiveDriver } from './affiliation-fixtures.js';

let counter = 0;

export const GATE = { lat: 22.9975, lng: 72.4888, id: 'lj-main-gate' };
export const SANAND_GATE = { lat: 22.9875, lng: 72.4887, id: 'lj-sanand-gate' };
/** Driver home area (synthetic, not a real address). */
export const H = { lat: 23.03, lng: 72.51 };
/** On the route H → gate, ~1.4 km after H. */
export const P = { lat: 23.0300 - 0.0325 / 3, lng: 72.5100 - 0.0212 / 3 };
/** Further along the same route, ~2.8 km after H (between P and the gate). */
export const P2 = { lat: 23.0300 - (2 * 0.0325) / 3, lng: 72.5100 - (2 * 0.0212) / 3 };
/** ~2.5 km off the route (east of P). */
export const OFF_ROUTE = { lat: P.lat, lng: P.lng + 0.025 };

export const VERIFIED_AFFILIATION = {
  status: 'verified',
  campusIds: ['lj-main'],
  instituteCode: 'DEMO-INST',
  source: 'admin',
  reason: 'Confirmed against the LJ campus allocation list',
  at: new Date(),
};

/** HH:mm in IST, `hours` from now (wrapping past midnight). */
export function istClock(hours: number): string {
  const d = new Date(Date.now() + 330 * 60 * 1000 + hours * 3600 * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * A verified driver with a saved commute H → main gate. The routine's times are 5 and 6 hours away,
 * so no generated ride falls inside go-online's reuse window and the test does not depend on the time
 * of day.
 */
export async function makeLiveDriver(
  server: TestServer,
  opts: { home?: { lat: number; lng: number }; seats?: number; affiliation?: Record<string, unknown> | null; morning?: string; evening?: string } = {},
) {
  const affiliation = opts.affiliation === null ? undefined : (opts.affiliation ?? VERIFIED_AFFILIATION);
  const d = await makeActiveDriver(server, { affiliation, email: `live.driver.${Date.now().toString(36)}${++counter}@greenride.test` });
  const home = opts.home ?? H;
  if (affiliation) {
    const r = await server.api('/commute/profile', {
      method: 'POST',
      token: d.token,
      body: {
        homeAddress: 'Home area (synthetic)',
        homeLat: home.lat,
        homeLng: home.lng,
        collegeAddress: 'LJ Campus Main Gate',
        collegeLat: GATE.lat,
        collegeLng: GATE.lng,
        collegeGateId: GATE.id,
        morningDepartureTime: opts.morning ?? istClock(5),
        eveningReturnTime: opts.evening ?? istClock(6),
        activeDays: [0, 1, 2, 3, 4, 5, 6],
        availableSeats: opts.seats ?? 2,
        vehicleId: String(d.vehicle._id),
      },
    });
    if (r.status !== 200) throw new Error(`commute profile failed ${r.status}: ${JSON.stringify(r.json)}`);
  }
  return d;
}

/** An active, e-mail-verified passenger (Student). */
export async function makePassenger(server: TestServer, extra: Record<string, unknown> = {}) {
  const { User } = await import('../src/models/user.model.js');
  const uniq = `${Date.now().toString(36)}${++counter}`;
  const email = `live.rider.${uniq}@greenride.test`;
  const password = 'LiveRider123!';
  const user: any = await User.create({
    fullName: `Live Rider ${uniq}`,
    email,
    password,
    role: 'Student',
    isVerified: true,
    accountStatus: 'active',
    ...extra,
  });
  const { token } = await server.login(email, password);
  return { user, token, email, password };
}

export async function goOnline(server: TestServer, token: string, body: Record<string, unknown> = {}) {
  return server.api('/commute/live/online', { method: 'POST', token, body: { direction: 'to_campus', ...body } });
}

export async function heartbeat(server: TestServer, token: string, at?: { lat: number; lng: number }) {
  return server.api('/commute/live/heartbeat', {
    method: 'POST',
    token,
    body: at ? { lat: at.lat, lng: at.lng, accuracyM: 15 } : {},
  });
}

/** Go online to campus and report a fresh GPS fix at the home area: the driver is then eligible. */
export async function onlineAt(server: TestServer, token: string, at = H, body: Record<string, unknown> = {}) {
  const r = await goOnline(server, token, body);
  if (r.status !== 201) throw new Error(`go online failed ${r.status}: ${JSON.stringify(r.json)}`);
  const hb = await heartbeat(server, token, at);
  if (hb.status !== 200) throw new Error(`heartbeat failed ${hb.status}: ${JSON.stringify(hb.json)}`);
  return r.json.data;
}

let clientSeq = 0;
export function rideNowBody(opts: { pickup?: { lat: number; lng: number }; seats?: number; gateId?: string } = {}) {
  const pickup = opts.pickup ?? P;
  return {
    pickup: { lat: pickup.lat, lng: pickup.lng, label: 'My pickup (test)' },
    destination: { gateId: opts.gateId ?? GATE.id },
    seats: opts.seats ?? 1,
    clientRequestId: `test-${Date.now().toString(36)}-${++clientSeq}`,
  };
}

export async function rideNow(server: TestServer, token: string, opts: Parameters<typeof rideNowBody>[0] = {}) {
  return server.api('/ride-requests/live', { method: 'POST', token, body: rideNowBody(opts) });
}

export async function offersFor(server: TestServer, token: string) {
  const r = await server.api('/ride-requests/live/offers', { token });
  if (r.status !== 200) throw new Error(`offers failed ${r.status}: ${JSON.stringify(r.json)}`);
  return r.json.data.offers as any[];
}

export const accept = (server: TestServer, token: string, requestId: string, offerId: string) =>
  server.api(`/ride-requests/${requestId}/offers/${offerId}/accept`, { method: 'PATCH', token });

export const decline = (server: TestServer, token: string, requestId: string, offerId: string) =>
  server.api(`/ride-requests/${requestId}/offers/${offerId}/decline`, { method: 'PATCH', token });

/** 24-hex ids anywhere in a JSON payload (count payloads must carry none). */
export function objectIdsIn(payload: unknown): string[] {
  return JSON.stringify(payload).match(/\b[0-9a-f]{24}\b/g) ?? [];
}
