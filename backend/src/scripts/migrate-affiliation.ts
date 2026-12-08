import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { User, UserRole } from '../models/user.model.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { RecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { AffiliationService, type AffiliationLike } from '../services/affiliation.service.js';
import { resolveInstituteCode, campusesForInstitute } from '../config/campus.js';
import { databaseNameFromUri } from './_testDbGuard.js';
import { localDevDbProblem } from '../utils/demoSeedGuard.js';

/**
 * One-off migration for campus affiliation (M5). Dry run by default.
 *   1. Every non-admin account without `affiliation` becomes `unassigned`.
 *   2. Accounts that hold a roster record (student ID roster-/reviewer-verified, or a reviewer-approved
 *      driver profile) whose record carries a known institute become `verified` (source roster).
 *   3. Saved routines whose campus point is no longer acceptable are flagged `needsAffiliationReview`
 *      (never deleted): `not_permitted` (the driver is not confirmed for that campus; their request is
 *      put in the reviewer queue) or `gate_unresolved` (the campus point is not a gate, e.g. the old
 *      web form default 0.75 km from the gate). Flagged routines generate no new rides.
 * Rides and bookings are not touched: existing ones stay open.
 *
 *   npx tsx src/scripts/migrate-affiliation.ts            # dry run, prints counts
 *   npx tsx src/scripts/migrate-affiliation.ts --apply    # local database only
 * A non-local database additionally needs CONFIRM_DB=<database name> (owner approval first).
 */

/** The database name to use, or an error when --apply targets a non-local database without CONFIRM_DB. */
export function assertMigrationTarget(env: Record<string, string | undefined>, apply: boolean): string {
  const uri = env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set');
  const name = databaseNameFromUri(uri) ?? '(unknown database)';
  if (apply && localDevDbProblem(env) !== null && env.CONFIRM_DB !== name) {
    throw new Error(`Refusing to write to non-local database "${name}". Set CONFIRM_DB=${name} after the owner approves.`);
  }
  return name;
}

/** Accounts a roster sync would confirm, with the affiliation they would get (read-only). */
async function rosterCandidates(): Promise<Map<string, AffiliationLike>> {
  const holds = new Map<string, mongoose.Types.ObjectId>();
  for (const u of await User.find({
    role: { $ne: UserRole.ADMIN },
    'studentVerification.status': { $in: ['roster_verified', 'admin_verified'] },
    'studentVerification.rosterRecordId': { $exists: true },
    'affiliation.source': { $ne: 'admin' },
  })
    .select('studentVerification.rosterRecordId')
    .lean()) {
    if (u.studentVerification?.rosterRecordId) holds.set(String(u._id), u.studentVerification.rosterRecordId);
  }
  for (const p of await DriverProfile.find({
    verificationStatus: VerificationLifecycleStatus.VERIFIED,
    reviewedBy: { $exists: true, $ne: null },
    studentMasterRecordId: { $exists: true, $ne: null },
  })
    .select('userId studentMasterRecordId')
    .lean()) {
    if (!holds.has(String(p.userId)) && p.studentMasterRecordId) holds.set(String(p.userId), p.studentMasterRecordId);
  }
  const records = await StudentMaster.find({ _id: { $in: [...holds.values()] } }).select('instituteCode').lean();
  const byId = new Map(records.map((r) => [String(r._id), r]));
  const out = new Map<string, AffiliationLike>();
  for (const [userId, rosterId] of holds) {
    const code = resolveInstituteCode(byId.get(String(rosterId))?.instituteCode);
    const campusIds = code ? campusesForInstitute(code) : [];
    if (code && campusIds.length) out.set(userId, { status: 'verified', source: 'roster', instituteCode: code, campusIds });
  }
  return out;
}

export async function migrateAffiliation(apply: boolean) {
  const counts = {
    usersSetUnassigned: 0,
    usersVerifiedFromRoster: 0,
    templatesChecked: 0,
    templatesOk: 0,
    templatesFlaggedNotPermitted: 0,
    templatesFlaggedGateUnresolved: 0,
    requestsQueued: 0,
  };
  const report: Array<{ templateId: string; driverId: string; problem: 'not_permitted' | 'gate_unresolved'; gateId?: string }> = [];

  // 1. Missing affiliation → unassigned.
  const missing = { role: { $ne: UserRole.ADMIN }, affiliation: { $exists: false } };
  counts.usersSetUnassigned = await User.countDocuments(missing);
  if (apply) await User.updateMany(missing, { $set: { affiliation: { status: 'unassigned', campusIds: [] } } });

  // 2. Roster-linked with an institute → verified.
  const candidates = await rosterCandidates();
  if (apply) {
    counts.usersVerifiedFromRoster = await AffiliationService.syncFromRoster({});
  } else {
    const current = await User.find({ _id: { $in: [...candidates.keys()] } }).select('affiliation').lean();
    counts.usersVerifiedFromRoster = current.filter(
      (u) => !(u.affiliation?.status === 'verified' && u.affiliation?.source === 'roster' && u.affiliation?.instituteCode === candidates.get(String(u._id))?.instituteCode),
    ).length;
  }

  // 3. Routines: flag the ones that may not run any more (never delete them).
  const templates = await RecurringTemplate.find({ status: { $in: [TemplateStatus.ACTIVE, TemplateStatus.PAUSED] } });
  const owners = await User.find({ _id: { $in: templates.map((t) => t.driverId) } }).select('affiliation').lean();
  const affiliationOf = new Map(owners.map((u) => [String(u._id), u.affiliation as AffiliationLike | undefined]));
  for (const t of templates) {
    counts.templatesChecked++;
    const driverId = String(t.driverId);
    // In a dry run, use the affiliation step 2 would give (so the counts match an applied run).
    const affiliation = apply ? (await User.findById(driverId).select('affiliation').lean())?.affiliation : candidates.get(driverId) ?? affiliationOf.get(driverId);
    const check = AffiliationService.templateCheck(t, affiliation);
    if (!check.problem) {
      counts.templatesOk++;
      if (apply && t.needsAffiliationReview) {
        t.needsAffiliationReview = false;
        t.affiliationReviewReason = undefined;
        await t.save();
      }
      continue;
    }
    if (check.problem === 'not_permitted') counts.templatesFlaggedNotPermitted++;
    else counts.templatesFlaggedGateUnresolved++;
    report.push({ templateId: String(t._id), driverId, problem: check.problem, ...(check.problem === 'not_permitted' ? { gateId: check.hit.gate.id } : {}) });
    if (apply) {
      t.needsAffiliationReview = true;
      t.affiliationReviewReason = check.problem;
      await t.save();
      if (check.problem === 'not_permitted') {
        await AffiliationService.recordRequest(t.driverId, { campusId: check.hit.campus.id, gateId: check.hit.gate.id, via: 'template' });
        counts.requestsQueued++;
      }
    } else if (check.problem === 'not_permitted') {
      counts.requestsQueued++;
    }
  }
  return { counts, report };
}

async function main() {
  await import('dotenv/config');
  const apply = process.argv.includes('--apply');
  const name = assertMigrationTarget(process.env, apply);
  await mongoose.connect(process.env.MONGO_URI!);
  const { counts, report } = await migrateAffiliation(apply);
  console.log(`${apply ? 'Applied' : 'Dry run (no data changed)'} on "${name}":`, counts);
  if (report.length) {
    console.log('Routines flagged for affiliation review (drivers must be confirmed or choose a gate again):');
    for (const r of report) console.log(`  template ${r.templateId}  driver ${r.driverId}  ${r.problem}${r.gateId ? `  ${r.gateId}` : ''}`);
  }
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (error) => {
    console.error(error instanceof Error ? error.message : error);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}
