/**
 * Demo driver: a robot that plays the driver, so ONE person can demo a whole ride as the student.
 *
 *   npm --prefix backend run demo:stack      (first, in its own window)
 *   npm --prefix backend run demo:driver     (this script)
 *
 * It signs in as the synthetic Demo Driver B and repeats: publish a ride Iscon Cross Roads → LJ Campus
 * Main Gate, accept the first request, drive to the pickup, ask YOU for the student's 6-digit boarding
 * code, drive the real road route with live positions, complete the ride. Everything goes through the
 * same API and checks as the app: a wrong boarding code is refused here too.
 *
 * The position is SIMULATED (say so when presenting). It only ever talks to this laptop.
 */
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const EMAIL = 'demo.driver.b@greenride.test';
const PASSWORD = 'GreenRideDemo#2026'; // public, demo stack only (seed-demo.ts)
const PICKUP = { address: 'Iscon Cross Roads', lat: 23.027, lng: 72.512 };
const APPROACH_FROM = { lat: 23.0335, lng: 72.511 }; // about 700 m up SG Highway
const GATE = { address: 'LJ Campus Main Gate', lat: 22.9975, lng: 72.4888, gateId: 'lj-main-gate' };
const TICK_MS = 3200; // the API takes at most one position every 3 s
const DEMO_SPEED_KMH = 150; // a time-lapse of the trip; the API refuses jumps above 180 km/h
const SHOWN_SPEED_KMH = 35; // what the student's screen says: a normal city speed

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (text) => console.log(`[${new Date().toLocaleTimeString()}] ${text}`);

/** The public demo password must never be tried against a real server. */
export function assertLoopback(api) {
  const { hostname } = new URL(api);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
    throw new Error(`The demo driver only works with the demo stack on this laptop, not with ${hostname}.`);
  }
  return api;
}

export function distanceKm([lat1, lng1], [lat2, lng2]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

/** Compass direction 0-360 from one point to the next, so the car on the map faces the way it drives. */
export function headingDeg([lat1, lng1], [lat2, lng2]) {
  const east = (lng2 - lng1) * Math.cos((lat1 * Math.PI) / 180);
  return (Math.atan2(east, lat2 - lat1) * (180 / Math.PI) + 360) % 360;
}

/** Points [lat, lng] along a line, `stepKm` apart, always ending exactly at its last point. */
export function pointsAlong(line, stepKm) {
  const points = [line[0]];
  let left = stepKm;
  for (let i = 1; i < line.length; i++) {
    let from = line[i - 1];
    let length = distanceKm(from, line[i]);
    while (length > left) {
      const f = left / length;
      from = [from[0] + (line[i][0] - from[0]) * f, from[1] + (line[i][1] - from[1]) * f];
      points.push(from);
      length = distanceKm(from, line[i]);
      left = stepKm;
    }
    left -= length;
  }
  points.push(line.at(-1));
  return points;
}

/** 25 minutes ahead (inside the 30-minute boarding window), but still today: students search by day. */
export function departureFor(now) {
  const soon = new Date(now.getTime() + 25 * 60_000);
  if (soon.getDate() === now.getDate()) return soon;
  const lastMinute = new Date(now);
  lastMinute.setHours(23, 59, 0, 0);
  return lastMinute.getTime() - now.getTime() > 2 * 60_000 ? lastMinute : soon;
}

class ApiProblem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function main() {
  const API = assertLoopback(process.env.DEMO_API || 'http://localhost:5055/api');
  const once = process.argv.includes('--once');
  let token = '';

  async function call(method, url, body, retry = true) {
    const res = await fetch(`${API}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => {
      throw new Error('The demo API is not running. Start it first: npm --prefix backend run demo:stack');
    });
    if (res.status === 401 && token && retry) {
      await signIn(); // the access token is short-lived
      return call(method, url, body, false);
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiProblem(res.status, json.message || `${method} ${url} failed (${res.status})`);
    return json.data ?? json;
  }

  async function signIn() {
    token = '';
    token = (await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD })).accessToken;
    if (!token) throw new Error('Sign-in did not return a token.');
  }

  const cancel = (rideId, reason) => call('PATCH', `/rides/${rideId}/cancel`, { reason }).catch(() => undefined);

  async function drive(rideId, line) {
    const points = pointsAlong(line, (DEMO_SPEED_KMH * TICK_MS) / 3_600_000);
    for (const [i, [latitude, longitude]] of points.entries()) {
      if (i) await sleep(TICK_MS);
      const next = points[i + 1];
      const motion = next ? { speed: SHOWN_SPEED_KMH, heading: headingDeg(points[i], next) } : { speed: 0 };
      try {
        await call('PATCH', `/rides/${rideId}/location`, { latitude, longitude, accuracyMeters: 10, ...motion });
      } catch (err) {
        if (err.status !== 429) throw err; // 429 = a little too early: the next point follows anyway
      }
      process.stdout.write(`\r  driving (simulated GPS) ${Math.round(((i + 1) / points.length) * 100)}%   `);
    }
    process.stdout.write('\n');
  }

  async function roadRoute(from, to) {
    const route = await call('GET', `/geo/route?sourceLat=${from.lat}&sourceLng=${from.lng}&destinationLat=${to.lat}&destinationLng=${to.lng}`);
    if (route.geometry.coordinates.length === 2) say('No internet route service: driving in a straight line.');
    return route.geometry.coordinates;
  }

  async function publish(vehicleId) {
    const point = ({ address, lat, lng, gateId }) => ({
      address,
      location: { type: 'Point', coordinates: [lng, lat] },
      ...(gateId ? { gateId } : {}),
    });
    const departure = departureFor(new Date());
    const { ride } = await call('POST', '/rides', {
      vehicleId,
      source: point(PICKUP),
      destination: point(GATE),
      departureTime: departure.toISOString(),
      availableSeats: 1,
    });
    return { rideId: String(ride._id), departure };
  }

  async function waitForRequest(rideId, departure) {
    while (Date.now() < departure.getTime() - 30_000) {
      const { requests = [] } = await call('GET', `/rides/${rideId}/requests`);
      const pending = requests.find((r) => r.requestStatus === 'pending');
      if (pending) return pending;
      await sleep(2000);
    }
    return null;
  }

  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  const lines = input[Symbol.asyncIterator]();

  /** Asks until the API accepts the student's code. False when the booking is gone (cancelled). */
  async function board(rideId) {
    const { bookings } = await call('GET', `/rides/${rideId}/bookings`);
    const booking = bookings.find((b) => b.bookingStatus === 'confirmed');
    if (!booking) return false;
    for (;;) {
      process.stdout.write("\n  >>> Type the 6-digit boarding code from the student's screen, then Enter: ");
      const { value, done } = await lines.next();
      if (done) throw new Error('No boarding code was given.');
      try {
        await call('POST', `/bookings/${booking._id}/verify-boarding`, { otp: value.trim() });
        return true;
      } catch (err) {
        if (err.status === 409) return false;
        if (!(err instanceof ApiProblem)) throw err;
        say(`Refused: ${err.message}`);
      }
    }
  }

  await signIn();
  const { vehicles } = await call('GET', '/rides/vehicles');
  // A clean start if an earlier run was stopped half-way (synthetic demo data only).
  const { rides = [] } = await call('GET', '/rides/my');
  for (const r of rides) {
    if (!['completed', 'cancelled', 'expired'].includes(r.rideStatus)) await cancel(r._id, 'Demo restarted');
  }

  do {
    const { rideId, departure } = await publish(vehicles[0]._id);
    say(`Ride published: ${PICKUP.address} → ${GATE.address}, leaving ${departure.toLocaleTimeString()}.`);
    say('Now be the student (http://localhost:8085/student/login, demo.rider1@greenride.test):');
    say(`  Find a Ride → "${PICKUP.address}" → "${GATE.address}" → Search → 1-Click Request`);

    const request = await waitForRequest(rideId, departure);
    if (!request) {
      say('Nobody asked for this ride. Publishing a fresh one.');
      await cancel(rideId, 'No passenger asked for this ride');
      continue;
    }
    await sleep(3000); // long enough for the audience to read "Waiting for the driver to accept"
    try {
      await call('PATCH', `/ride-requests/${request._id}/accept`, {});
      say('Request accepted. The student now sees the boarding code. Driving to the pickup.');
      await call('PATCH', `/rides/${rideId}/en-route`);
      await drive(rideId, await roadRoute(APPROACH_FROM, PICKUP));
      await call('PATCH', `/rides/${rideId}/arrived`, {});
      say('Arrived at the pickup.');
      if (!(await board(rideId))) {
        say('The student cancelled. Starting again.');
        await cancel(rideId, 'The passenger cancelled');
        continue;
      }
      say('Code correct: the student is on board. Starting the ride.');
      await call('PATCH', `/rides/${rideId}/start`);
      await drive(rideId, await roadRoute(PICKUP, GATE));
      const result = await call('PATCH', `/rides/${rideId}/complete`);
      say(`Ride completed: ${result.completedBookingsCount} boarded student got Green Points.`);
    } catch (err) {
      if (once || !(err instanceof ApiProblem)) throw err;
      say(`Stopped this ride: ${err.message}`);
      await cancel(rideId, 'Demo restarted');
    }
    if (!once) await sleep(5000);
  } while (!once);
  input.close();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[demo-driver] ${err.message}`);
    process.exit(1);
  });
}
