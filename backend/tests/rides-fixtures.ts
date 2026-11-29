import { TestServer } from './helpers.js';

export const MAIN_GATE = { address: 'LJ University Main Gate', latitude: 22.9975, longitude: 72.4888 };
export const ISCON = { address: 'Iscon Cross Roads', latitude: 23.0273, longitude: 72.5075 };

export const geo = (p: { address: string; latitude: number; longitude: number }) => ({
  address: p.address,
  location: { type: 'Point' as const, coordinates: [p.longitude, p.latitude] as [number, number] },
});

export function istDate(d: Date): string {
  return new Date(d.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

/** Departure ~26h from now so it is always in the future and on a single IST day. */
export function tomorrow(hoursAhead = 26): Date {
  return new Date(Date.now() + hoursAhead * 3600 * 1000);
}

export async function getVehicleId(server: TestServer, token: string): Promise<string> {
  const r = await server.api('/rides/vehicles', { token });
  const list = r.json?.data?.vehicles ?? r.json?.data ?? [];
  const id = list[0]?._id;
  if (!id) throw new Error(`no vehicle: ${JSON.stringify(r.json)}`);
  return id;
}

export async function publishRide(server: TestServer, token: string, vehicleId: string, departure = tomorrow(), seats = 3, dest: { address: string; latitude: number; longitude: number } = ISCON) {
  const r = await server.api('/rides', {
    method: 'POST',
    token,
    body: {
      vehicleId,
      source: geo(MAIN_GATE),
      destination: geo(dest),
      departureTime: departure.toISOString(),
      availableSeats: seats,
      pricePerSeat: 0,
    },
  });
  if (r.status !== 201 && r.status !== 200) throw new Error(`publishRide failed ${r.status}: ${JSON.stringify(r.json)}`);
  const ride = r.json?.data?.ride ?? r.json?.data;
  return ride as any;
}

export function haversineKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Road-distance estimate used by the app: haversine x 1.3, at least 1 km. */
export const roadKm = (a: any, b: any) => Math.max(1, haversineKm(a, b) * 1.3);
