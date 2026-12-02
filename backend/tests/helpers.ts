/**
 * Shared test harness (node:test via `npm test`).
 *
 * IMPORTANT: import this file FIRST in every test file. It points the app at an isolated
 * local database before any app module reads the environment, so tests never touch the
 * development database.
 */
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/greenride_test';
// Also when a test file is run on its own (without with-test-replica.mjs): no real email, ever, and
// uploads in a temp folder this process owns - never the developer's backend/private_uploads.
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
process.env.BREVO_API_KEY = '';
for (const key of ['ADMIN_ALERT_EMAIL', 'SOS_EMAIL_SINK', 'ADMIN_MFA_REQUIRED', 'DOCUMENT_STORE_CAP_MB']) {
  if (process.env[key] === undefined) process.env[key] = '';
}
if (!process.env.UPLOAD_ROOT) {
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  process.env.UPLOAD_ROOT = mkdtempSync(join(tmpdir(), 'greenride-test-uploads-'));
}

import http from 'http';
import type { AddressInfo } from 'net';

export const TEST_ACCOUNTS = {
  student: { email: 'student@greenride.ai', password: 'StudentPassword123!' },
  driver: { email: 'driver@greenride.ai', password: 'DriverPassword123!' },
  testStudent: { email: 'student.test@ljuniversity.edu.in', password: 'TestStudent123!' },
  testDriver: { email: 'driver.test@ljuniversity.edu.in', password: 'TestDriver123!' },
  admin: { email: 'admin@greenride.ai', password: 'AdminPassword123!' }, // seeded System Admin (local/test DB only)
} as const;

/** Drop the test database and reconnect (connectDB re-seeds demo accounts into it). */
export async function setupTestDb(): Promise<void> {
  const uri = process.env.MONGO_URI!;
  if (!/test/i.test(new URL(uri.replace('mongodb://', 'http://')).pathname)) {
    throw new Error(`Refusing to run tests against non-test database: ${uri}`);
  }
  const mongoose = (await import('mongoose')).default;
  const conn = await mongoose.createConnection(uri).asPromise();
  await conn.dropDatabase();
  await conn.close();
  const { connectDB } = await import('../src/config/db.js');
  await connectDB();
}

export interface TestServer {
  baseUrl: string;
  api: (path: string, init?: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> }) => Promise<{ status: number; json: any; headers: Headers }>;
  login: (email: string, password: string) => Promise<{ token: string; cookie: string | null; json: any }>;
  close: () => Promise<void>;
}

/** Start the real Express app + Socket.io on a random port. */
export async function startTestServer(): Promise<TestServer> {
  const app = (await import('../src/app.js')).default;
  const { initializeSocket } = await import('../src/socket.js');
  const server = http.createServer(app);
  const io = initializeSocket(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  const api: TestServer['api'] = async (path, init = {}) => {
    const res = await fetch(`${baseUrl}/api${path}`, {
      method: init.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
        ...(init.headers || {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    let json: any = null;
    try { json = await res.json(); } catch { /* empty body */ }
    return { status: res.status, json, headers: res.headers };
  };

  const login: TestServer['login'] = async (email, password) => {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } });
    const token = r.json?.data?.accessToken;
    if (!token) throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.json)}`);
    const setCookie = r.headers.get('set-cookie');
    const cookie = setCookie ? setCookie.split(';')[0] : null;
    return { token, cookie, json: r.json };
  };

  const close = async () => {
    io.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };

  return { baseUrl, api, login, close };
}

export async function disconnectDb(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  await mongoose.disconnect();
}
