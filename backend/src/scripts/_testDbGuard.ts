import 'dotenv/config';
import { localDevDbProblem } from '../utils/demoSeedGuard.js';

/**
 * Legacy src/scripts/test-*.ts scripts create (and sometimes delete) users, rides and bookings.
 * They must never run against the dev database. Call assertIsolatedTestDb() at the top of every
 * script that connects to MongoDB: it requires a database name containing "test" (same rule as
 * tests/helpers.ts) AND a LOCAL host (localhost/127.0.0.1/::1; no +srv, no multi-host).
 * `npm run test:*` routes through with-test-replica.mjs,
 * which provides a throwaway replica set named phase3c_test.
 *
 * Override (you know what you are doing): ALLOW_SCRIPT_ON_DEV_DB=true.
 */
export function databaseNameFromUri(uri: string | undefined): string | null {
  if (!uri) return null;
  const m = /^mongodb(?:\+srv)?:\/\/(?:[^/?]*)\/([^?]*)/.exec(uri);
  return m && m[1] ? decodeURIComponent(m[1]) : null;
}

export function assertIsolatedTestDb(
  env: Record<string, string | undefined> = process.env,
  exit: (code: number) => void = (c) => process.exit(c),
  log: (msg: string) => void = (m) => console.error(m)
): void {
  if (env.ALLOW_SCRIPT_ON_DEV_DB === 'true') return;
  const name = databaseNameFromUri(env.MONGO_URI);
  // Host must be local too (NODE_ENV is deliberately ignored here: only the URI shape matters).
  const hostProblem = localDevDbProblem({ MONGO_URI: env.MONGO_URI });
  if (name && /test/i.test(name) && hostProblem === null) return;
  const why = name && /test/i.test(name) && hostProblem !== null ? `  Reason: ${hostProblem} The target must be a LOCAL mongod.\n` : '';
  log(
    `\nREFUSED: this legacy test script writes data and must not run against "${name ?? '(unknown database)'}".\n` +
      why +
      `  Run it through the isolated throwaway database instead, e.g.\n` +
      `    npm run test:<name>   or   node src/scripts/with-test-replica.mjs src/scripts/<script>.ts\n` +
      `  (the database name must contain "test"). To deliberately override: ALLOW_SCRIPT_ON_DEV_DB=true\n`
  );
  exit(1);
}
