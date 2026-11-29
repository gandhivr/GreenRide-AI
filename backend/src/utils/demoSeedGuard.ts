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
