/**
 * Local dev-database cleanup: removes users (and their data) that were created by the legacy
 * test scripts. DRY RUN by default.
 *
 *   npm run db:cleanup-test-data                                 # dry run (deletes nothing)
 *   npm run db:cleanup-test-data -- --apply --confirm=<dbName>   # really delete
 *   flags: --include-orphans  also delete dangling records that reference missing users/rides
 *          --json             print the report as JSON instead of the readable summary
 *
 * Safety: refuses unless MONGO_URI is a local mongod (localhost/127.0.0.1/::1, never +srv) and
 * NODE_ENV is not production. ALLOW_DEMO_SEED does NOT bypass this. Classification uses the
 * EMAIL ONLY (names are unsafe: real-looking names appear in scripts). AuditLog is never touched.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { assertLocalDevDb } from '../utils/demoSeedGuard.js';
import { databaseNameFromUri } from './_testDbGuard.js';
import { User } from '../models/user.model.js';
import { Ride } from '../models/ride.model.js';
import { Community } from '../models/community.model.js';
import { Achievement } from '../models/achievement.model.js';
import {
  ACCOUNT_CASCADE,
  applyAccountRemoval,
  collectionOf as nameOf,
  deleteRecords,
  planAccountRemoval,
} from '../services/accountRemoval.service.js';

// ---------------------------------------------------------------- classification

/** Domains used only by test scripts: any address here is a test account. */
export const TEST_ONLY_DOMAINS = [
  'phase1test.com',
  'phase2test.edu',
  'phase3test.edu',
  'qa.example.edu',
  'example.edu',
  'example.com',
];

/** Real-looking domains that scripts also use: only match with a script prefix AND a Date.now() suffix. */
export const SHARED_DOMAINS = ['ljku.edu.in', 'ljuniversity.edu.in', 'campus.edu', 'ljinstitutes.edu.in', 'lj.edu'];

/** Local-part prefixes verified against the email templates in src/scripts/test-*.ts and scratch/. */
export const SCRIPT_PREFIXES = [
  'phase3a_', 'blocker_', 'adv_', 'qa_', 'identity_test', 'audit_case', 'notif_', 'chat_', 'analytics_',
  'test_student_', 'driver_zerocost_', 'passenger_crash', 'sec_audit_', 'expired_otp_', 'rb_driver_',
  'boarded_', 'unboarded_', 'driver3d_', 'passa3d_', 'passb3d_', 'pass_', 'review_', 'alice_', 'bob_',
  'charlie_', 'user_', 'driver_', 'passenger_', 'admin_', 'invalid_role_',
];

/** Fixed fixture accounts created by scripts (verified to exist in src/scripts). */
export const FIXED_TEST_EMAILS = [
  'unverified@campus.edu',
  'driver_test_ahmedabad@greenride.ai',
  'corridor.driver@greenride.ai',
  'hacker@ljinstitutes.edu.in',
];

/** Never deleted: demo/seed accounts (seed-demo-users.ts, seed-admin.ts, seed-test-accounts.ts). */
export const PROTECTED_EMAILS = [
  'student@campus.edu',
  'driver@campus.edu',
  'admin@campus.edu',
  'driver@camous.edu',
  'student@greenride.ai',
  'driver@greenride.ai',
  'admin@greenride.ai',
  'student.test@ljuniversity.edu.in',
  'driver.test@ljuniversity.edu.in',
];

export type EmailClass = 'protected' | 'test' | 'keep';

export function adminEmailsFromEnv(env: Record<string, string | undefined> = process.env): string[] {
  return (env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Pure, email-only classifier. PROTECTED always wins; anything unrecognised is 'keep'. */
export function classifyTestEmail(email: string, extraProtected: string[] = adminEmailsFromEnv()): EmailClass {
  if (typeof email !== 'string') return 'keep';
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf('@');
  if (at <= 0 || at === e.length - 1) return 'keep';
  const local = e.slice(0, at);
  const domain = e.slice(at + 1);

  if (PROTECTED_EMAILS.includes(e) || extraProtected.map((x) => x.toLowerCase()).includes(e)) return 'protected';
  if (FIXED_TEST_EMAILS.includes(e)) return 'test';
  if (TEST_ONLY_DOMAINS.includes(domain)) return 'test';
  if (SHARED_DOMAINS.includes(domain) && /_\d{13}$/.test(local) && SCRIPT_PREFIXES.some((p) => local.startsWith(p))) {
    return 'test';
  }
  return 'keep';
}

// ---------------------------------------------------------------- CLI

export interface CleanupOptions {
  apply: boolean;
  confirm?: string;
  includeOrphans: boolean;
  json: boolean;
  /** Where to write the JSON report (default backend/tmp). */
  reportDir?: string;
  /** Suppress console output (tests). */
  silent?: boolean;
}

export function parseCliArgs(argv: string[]): Pick<CleanupOptions, 'apply' | 'confirm' | 'includeOrphans' | 'json'> {
  const confirmArg = argv.find((a) => a.startsWith('--confirm='));
  return {
    apply: argv.includes('--apply'),
    confirm: confirmArg ? confirmArg.slice('--confirm='.length) : undefined,
    includeOrphans: argv.includes('--include-orphans'),
    json: argv.includes('--json'),
  };
}

// ---------------------------------------------------------------- cleanup

type Id = mongoose.Types.ObjectId;

export interface CleanupReport {
  timestamp: string;
  dbName: string;
  mode: 'dry-run' | 'apply';
  includeOrphans: boolean;
  protectedCount: number;
  protectedEmails: string[];
  matchedUsers: Array<{ id: string; email: string; role?: string }>;
  sampleEmails: string[];
  skipped: Array<{ id: string; email: string; reason: string }>;
  counts: Record<string, number>;
  orphans: Record<string, number>;
  warnings: string[];
  reportPath?: string;
}

function defaultReportDir(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tmp');
}

export async function runCleanup(opts: CleanupOptions): Promise<CleanupReport> {
  assertLocalDevDb();
  const dbName = databaseNameFromUri(process.env.MONGO_URI) || '';
  if (opts.apply && !dbName) {
    throw new Error('--apply requires MONGO_URI to name a database (e.g. mongodb://127.0.0.1/mydb): the database name is empty. Nothing was changed.');
  }
  if (opts.apply && opts.confirm !== dbName) {
    throw new Error(`--apply requires --confirm=${dbName} (exact database name). Nothing was changed.`);
  }

  let connectedHere = false;
  if (mongoose.connection.readyState === 0) {
    // plain connect: no auto-seeding, and read-only for a dry run (never build indexes/collections)
    await mongoose.connect(process.env.MONGO_URI as string, { autoIndex: false, autoCreate: false });
    connectedHere = true;
  }
  try {
    const actualDb = mongoose.connection.db?.databaseName;
    if (actualDb && dbName && actualDb !== dbName) {
      throw new Error(`Connected database "${actualDb}" does not match MONGO_URI database "${dbName}". Aborting.`);
    }
    return await execute(opts, dbName || actualDb || '');
  } finally {
    if (connectedHere) await mongoose.disconnect();
  }
}

async function execute(opts: CleanupOptions, dbName: string): Promise<CleanupReport> {
  const warnings: string[] = [];
  const extraProtected = adminEmailsFromEnv();
  const users = (await User.find({}, { email: 1, role: 1, adminRole: 1 }).lean()) as any[];
  // Admins are protected whatever their email looks like (role Admin or any adminRole).
  const isAdmin = (u: any) => u.role === 'Admin' || !!u.adminRole;
  const protectedUsers = users.filter((u) => isAdmin(u) || classifyTestEmail(u.email, extraProtected) === 'protected');
  const candidates = users.filter((u) => !isAdmin(u) && classifyTestEmail(u.email, extraProtected) === 'test');

  // A test account that real data still depends on is held back (accountRemoval.service.ts).
  const removal = await planAccountRemoval(candidates);
  const plan = removal.collections;
  const skipped: CleanupReport['skipped'] = removal.held.map(({ user, reason }) => ({ id: String(user._id), email: user.email, reason }));
  for (const h of skipped) warnings.push(`Skipped ${h.email}: ${h.reason}`);
  const idsOf = async (model: any, filter: any): Promise<Id[]> =>
    ((await model.find(filter, { _id: 1 }).lean()) as any[]).map((d) => d._id);

  const counts: Record<string, number> = {};
  for (const [name, p] of plan) counts[name] = p.ids.length;
  counts[`${nameOf(Community)}(members pulled)`] = removal.communityMembers;
  counts[`${nameOf(Achievement)}(unlockedUsers pulled)`] = removal.achievementUnlocks;

  // ---- orphans: records pointing at users/rides that no longer exist
  const orphanPlan = new Map<string, { model: any; ids: Id[] }>();
  const existing = async (model: any, values: any[]) =>
    new Set(((await model.find({ _id: { $in: values } }, { _id: 1 }).lean()) as any[]).map((d) => String(d._id)));
  const missingOf = async (model: any, field: string, refModel: any): Promise<Id[]> => {
    const vals = (await model.distinct(field)).filter(Boolean);
    if (!vals.length) return [];
    const present = await existing(refModel, vals);
    return vals.filter((v: any) => !present.has(String(v)));
  };
  const addOrphans = (model: any, ids: Id[]) => {
    const name = nameOf(model);
    const taken = new Set((plan.get(name)?.ids || []).map(String));
    const merged = new Map((orphanPlan.get(name)?.ids || []).map((i) => [String(i), i]));
    for (const i of ids) if (!taken.has(String(i))) merged.set(String(i), i);
    orphanPlan.set(name, { model, ids: [...merged.values()] });
  };
  const missingUserSpecs: Array<[any, string]> = [[Ride, 'driverId']];
  for (const s of ACCOUNT_CASCADE) for (const f of s.userFields || []) missingUserSpecs.push([s.model, f]);
  for (const [model, field] of missingUserSpecs) {
    const missing = await missingOf(model, field, User);
    if (missing.length) addOrphans(model, await idsOf(model, { [field]: { $in: missing } }));
  }
  for (const s of ACCOUNT_CASCADE) {
    if (!s.rideField) continue;
    const missing = await missingOf(s.model, s.rideField, Ride);
    if (missing.length) addOrphans(s.model, await idsOf(s.model, { [s.rideField]: { $in: missing } }));
  }
  const orphans: Record<string, number> = {};
  for (const [name, p] of orphanPlan) if (p.ids.length) orphans[name] = p.ids.length;

  const mode: 'dry-run' | 'apply' = opts.apply ? 'apply' : 'dry-run';
  const matchedUsers = removal.matched.map((u) => ({ id: String(u._id), email: u.email, role: u.role }));
  const report: CleanupReport = {
    timestamp: new Date().toISOString(),
    dbName,
    mode,
    includeOrphans: opts.includeOrphans,
    protectedCount: protectedUsers.length,
    protectedEmails: protectedUsers.map((u) => u.email).sort(),
    matchedUsers,
    sampleEmails: matchedUsers.slice(0, 10).map((u) => u.email),
    skipped,
    counts,
    orphans,
    warnings,
  };

  // ---- apply (dependents first, users last). AuditLog is intentionally never touched.
  if (opts.apply) {
    if (opts.includeOrphans) for (const p of orphanPlan.values()) await deleteRecords(p);
    await applyAccountRemoval(removal);
  }

  const dir = opts.reportDir || defaultReportDir();
  fs.mkdirSync(dir, { recursive: true });
  report.reportPath = path.join(dir, `cleanup-${report.timestamp.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(report.reportPath, JSON.stringify(report, null, 2));

  if (!opts.silent) print(report, opts);
  return report;
}

function print(r: CleanupReport, opts: CleanupOptions): void {
  if (opts.json) {
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  const line = (s = '') => console.log(s);
  line(`\nDev test-data cleanup [${r.mode.toUpperCase()}] database: ${r.dbName}`);
  line(r.mode === 'dry-run' ? 'DRY RUN: nothing was deleted.' : 'APPLIED: records below were deleted.');
  line(`\nProtected accounts (never touched): ${r.protectedCount}`);
  for (const e of r.protectedEmails) line(`  - ${e}`);
  line(`\nMatched test users: ${r.matchedUsers.length}`);
  for (const e of r.sampleEmails) line(`  e.g. ${e}`);
  line('\nCounts per collection:');
  for (const [k, v] of Object.entries(r.counts)) line(`  ${k.padEnd(40)} ${v}`);
  const orphanTotal = Object.values(r.orphans).reduce((a, b) => a + b, 0);
  line(`\nOrphans (dangling references): ${orphanTotal}${opts.includeOrphans ? '' : ' (reported only; use --include-orphans to delete)'}`);
  for (const [k, v] of Object.entries(r.orphans)) line(`  ${k.padEnd(40)} ${v}`);
  if (r.warnings.length) {
    line('\nWarnings:');
    for (const w of r.warnings) line(`  ! ${w}`);
  }
  line(`\nReport: ${r.reportPath}`);
  if (r.mode === 'dry-run') line(`To delete: npm run db:cleanup-test-data -- --apply --confirm=${r.dbName}`);
}

// ---------------------------------------------------------------- entry point

const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();
if (isMain) {
  runCleanup({ ...parseCliArgs(process.argv.slice(2)) })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(`\nREFUSED/FAILED: ${err instanceof Error ? err.message : err}\n`);
      process.exit(1);
    });
}
