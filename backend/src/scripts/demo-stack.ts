/**
 * Local synthetic demo stack: `npm run demo:stack` (from backend/).
 *
 * 1. Starts a throwaway MongoDB replica set (transactions on) on a loopback port with its data
 *    in the OS temp folder. A leftover demo instance from an earlier run is shut down first.
 * 2. Seeds clearly synthetic accounts (scripts/demo/seed-demo.ts): riders, drivers and one admin
 *    (the System Admin, every admin permission; college decision, 9 Dec 2026). `--all-admin-roles`
 *    also seeds one account per limited admin role, for the automated permission walkthroughs.
 * 3. Runs the real backend in-process on DEMO_API_PORT with email transports blanked
 *    (every email is a logged simulation), auto-seeding disabled, the synthetic roster only,
 *    and fresh per-run JWT secrets — nothing is read from or written to anyone's dev database.
 *
 * Stop with Ctrl+C: the replica set is shut down and its temp folder removed.
 */
import { spawn, type ChildProcess } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { MongoClient } from 'mongodb';

const here = path.dirname(fileURLToPath(import.meta.url));
const MONGO_PORT = Number(process.env.DEMO_MONGO_PORT || 27027);
const API_PORT = Number(process.env.DEMO_API_PORT || 5055);
const WEB_ORIGIN = process.env.DEMO_WEB_ORIGIN || 'http://localhost:8085';
const REPL_SET = 'greenride-demo';
const DIR_PREFIX = 'greenride-demo-';
const DEFAULT_WIN_MONGOD = 'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe';
const mongodBinary = process.env.MONGOD_BINARY || (fs.existsSync(DEFAULT_WIN_MONGOD) ? DEFAULT_WIN_MONGOD : 'mongod');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Shut down a demo mongod left running by an earlier run (only if it is our replica set). */
async function stopLeftoverDemoMongo(): Promise<void> {
  const client = new MongoClient(`mongodb://127.0.0.1:${MONGO_PORT}/?directConnection=true`, { serverSelectionTimeoutMS: 700 });
  try {
    await client.connect();
    const hello = await client.db('admin').command({ hello: 1 });
    if (hello.setName !== REPL_SET) {
      throw new Error(`port ${MONGO_PORT} is used by another MongoDB (set "${hello.setName || 'standalone'}"); set DEMO_MONGO_PORT`);
    }
    console.log(`[demo-stack] stopping leftover demo MongoDB on ${MONGO_PORT}`);
    await client.db('admin').command({ shutdown: 1, force: true }).catch(() => undefined);
    await sleep(1500);
  } catch (err: any) {
    if (/another MongoDB/.test(err?.message)) throw err;
    // nothing listening — normal case
  } finally {
    await client.close().catch(() => undefined);
  }
}

/** Remove temp folders from earlier demo runs (exact prefix, directly under the OS temp dir). */
function removeStaleDemoDirs(keep?: string): void {
  const tmp = os.tmpdir();
  for (const name of fs.readdirSync(tmp)) {
    if (!name.startsWith(DIR_PREFIX)) continue;
    const full = path.join(tmp, name);
    if (full === keep) continue;
    try {
      fs.rmSync(full, { recursive: true, force: true });
    } catch {
      /* still locked by a process that is shutting down; next run retries */
    }
  }
}

async function startReplicaSet(dbPath: string): Promise<ChildProcess> {
  const daemon = spawn(
    mongodBinary,
    ['--port', String(MONGO_PORT), '--dbpath', dbPath, '--replSet', REPL_SET, '--bind_ip', '127.0.0.1', '--logpath', path.join(dbPath, 'mongo.log')],
    { windowsHide: true, stdio: 'ignore' },
  );
  let launchError: Error | undefined;
  daemon.on('error', (e) => (launchError = e));
  const client = new MongoClient(`mongodb://127.0.0.1:${MONGO_PORT}/?directConnection=true`, { serverSelectionTimeoutMS: 500 });
  try {
    for (let i = 0; ; i++) {
      if (launchError) throw new Error(`could not start mongod (${launchError.message}); set MONGOD_BINARY`);
      try {
        await client.connect();
        break;
      } catch {
        if (i > 60) throw new Error('mongod did not accept connections');
        await sleep(250);
      }
    }
    await client.db('admin').command({ replSetInitiate: { _id: REPL_SET, members: [{ _id: 0, host: `127.0.0.1:${MONGO_PORT}` }] } });
    for (let i = 0; ; i++) {
      if ((await client.db('admin').command({ hello: 1 })).isWritablePrimary) break;
      if (i > 80) throw new Error('replica set did not elect a primary');
      await sleep(250);
    }
  } finally {
    await client.close().catch(() => undefined);
  }
  return daemon;
}

async function main() {
  await stopLeftoverDemoMongo();
  removeStaleDemoDirs();
  const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), DIR_PREFIX));
  const daemon = await startReplicaSet(dbPath);
  console.log(`[demo-stack] replica set "${REPL_SET}" ready on 127.0.0.1:${MONGO_PORT} (data: ${dbPath})`);

  let stopping = false;
  const stop = async (code = 0) => {
    if (stopping) return;
    stopping = true;
    console.log('[demo-stack] stopping…');
    const client = new MongoClient(`mongodb://127.0.0.1:${MONGO_PORT}/?directConnection=true`, { serverSelectionTimeoutMS: 700 });
    try {
      await client.connect();
      await client.db('admin').command({ shutdown: 1, force: true }).catch(() => undefined);
    } catch {
      daemon.kill();
    } finally {
      await client.close().catch(() => undefined);
    }
    await sleep(800);
    if (path.dirname(dbPath) === os.tmpdir() && path.basename(dbPath).startsWith(DIR_PREFIX)) {
      fs.rmSync(dbPath, { recursive: true, force: true });
    }
    process.exit(code);
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP'] as const) process.on(sig, () => void stop(0));

  // Demo environment — set before any app module reads it (dotenv never overrides existing keys).
  Object.assign(process.env, {
    NODE_ENV: 'development',
    PORT: String(API_PORT),
    MONGO_URI: `mongodb://127.0.0.1:${MONGO_PORT}/greenride_demo?replicaSet=${REPL_SET}`,
    CLIENT_URL: WEB_ORIGIN,
    JWT_ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
    BOARDING_OTP_SECRET: crypto.randomBytes(32).toString('hex'),
    DISABLE_AUTO_SEED: 'true',
    // Admin two-factor is off for the walkthrough unless asked for (--admin-mfa or
    // ADMIN_MFA_REQUIRED=true); the secret key is fresh per stack like the JWT secrets.
    ADMIN_MFA_REQUIRED: process.argv.includes('--admin-mfa') || process.env.ADMIN_MFA_REQUIRED === 'true' ? 'true' : 'false',
    MFA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    STUDENT_MASTER_SEED_FILE: path.join(here, 'demo', 'synthetic-roster.json'),
    ALLOWED_EMAIL_DOMAINS: 'ljku.edu.in,greenride.test',
    ADMIN_EMAILS: '',
    // SOS alert email goes to a synthetic inbox and is captured by the sandbox sink: the status page
    // honestly shows "simulated (no real email was sent)". Nothing reaches a mail provider.
    ADMIN_ALERT_EMAIL: 'safety-inbox@greenride.test',
    SOS_EMAIL_SINK: 'memory',
    BREVO_API_KEY: '',
    SMTP_HOST: '',
    SMTP_PORT: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    // M6: one-tap live booking is on in the demo (LIVE_COMMUTE_ENABLED=false before starting turns it off).
    LIVE_COMMUTE_ENABLED: process.env.LIVE_COMMUTE_ENABLED === 'false' ? 'false' : 'true',
  });

  const mongoose = (await import('mongoose')).default;
  const { seedDemo, demoDbProblem, DEMO_PASSWORD, wantsAllAdminRoles } = await import('./demo/seed-demo.js');
  const allAdminRoles = wantsAllAdminRoles();
  const problem = demoDbProblem(process.env.MONGO_URI, process.env.NODE_ENV);
  if (problem) throw new Error(`refusing to seed: ${problem}`);
  await mongoose.connect(process.env.MONGO_URI!);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await seedDemo({ allAdminRoles });
  await mongoose.disconnect();
  console.log(`[demo-stack] synthetic accounts seeded (password for every demo account: ${DEMO_PASSWORD})`);
  console.log('[demo-stack] riders: demo.rider1@greenride.test, demo.rider2@greenride.test');
  console.log('[demo-stack] drivers: demo.driver.a … demo.driver.e @greenride.test');
  console.log('[demo-stack] admin: demo.sysadmin@greenride.test (the one admin: every admin permission)');
  if (allAdminRoles) {
    console.log('[demo-stack] --all-admin-roles: also demo.reviewer / demo.safety / demo.support @greenride.test (permission walkthroughs only)');
  }
  console.log(
    `[demo-stack] admin two-factor: ${process.env.ADMIN_MFA_REQUIRED === 'true' ? 'REQUIRED (each admin sets it up at first sign-in)' : 'optional (start with --admin-mfa to require it)'}`
  );
  console.log(`[demo-stack] starting API on http://localhost:${API_PORT}/api (web origin ${WEB_ORIGIN}); emails are simulated`);

  daemon.on('exit', (code) => {
    if (!stopping) {
      console.error(`[demo-stack] MongoDB exited unexpectedly (code ${code})`);
      void stop(1);
    }
  });
  await import('../server.js');
}

main().catch((err) => {
  console.error('[demo-stack] failed:', err?.message || err);
  process.exit(1);
});
