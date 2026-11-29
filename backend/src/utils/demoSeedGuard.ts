/**
 * Demo/test seed scripts create accounts with well-known passwords (e.g. an admin).
 * Running one against a real database would hand out admin access, so they must
 * refuse unless the target is clearly a local/dev database.
 *
 * Override (only for a throwaway cloud DB): set ALLOW_DEMO_SEED=true.
 */
export function isDemoSeedAllowed(): boolean {
  if (process.env.ALLOW_DEMO_SEED === 'true') return true;
  const uri = process.env.MONGO_URI || '';
  const isProduction = process.env.NODE_ENV === 'production';
  const isLocalDb = /^mongodb:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|\?|$)/.test(uri);
  return !isProduction && isLocalDb;
}

export function assertDemoSeedAllowed(scriptName: string): void {
  if (isDemoSeedAllowed()) return;
  console.error(
    `\n⛔ ${scriptName} refused to run: it creates accounts with publicly known passwords.\n` +
      `   It only runs against a local MongoDB (mongodb://localhost/...) with NODE_ENV != production.\n` +
      `   If this really is a throwaway database, re-run with ALLOW_DEMO_SEED=true.\n`
  );
  process.exit(1);
}

/**
 * Stricter guard for DESTRUCTIVE maintenance tools (e.g. the dev test-data cleanup).
 * Returns a human-readable problem, or null when the target is a local dev MongoDB.
 * Deliberately IGNORES ALLOW_DEMO_SEED: there is no override for deleting data.
 */
export function localDevDbProblem(env: Record<string, string | undefined> = process.env): string | null {
  const uri = env.MONGO_URI || '';
  if (!uri) return 'MONGO_URI is not set.';
  if (env.NODE_ENV === 'production') return 'NODE_ENV is production.';
  if (!/^mongodb:\/\//.test(uri)) return 'MONGO_URI is not a plain local mongodb:// URI (mongodb+srv is never allowed).';
  // Host is whatever sits between "mongodb://[user:pass@]" and the first "/", "?" or ":port".
  const m = /^mongodb:\/\/(?:[^@/]*@)?(\[::1\]|localhost|127\.0\.0\.1)(?::\d+)?(?:\/|\?|$)/.exec(uri);
  if (!m) return 'MONGO_URI host is not local (only localhost, 127.0.0.1 and ::1 are allowed).';
  return null;
}

export function assertLocalDevDb(env: Record<string, string | undefined> = process.env): void {
  const problem = localDevDbProblem(env);
  if (problem) {
    throw new Error(`Refusing to run: this tool only works on a LOCAL dev database. ${problem}`);
  }
}
