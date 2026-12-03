import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { User } from '../models/user.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { DocumentStore, driverDocumentRefs } from '../services/documentStore.service.js';
import { DRIVER_DECIDED_STATUSES } from '../services/driverVerification.service.js';
import { databaseNameFromUri } from './_testDbGuard.js';
import { localDevDbProblem } from '../utils/demoSeedGuard.js';

/**
 * One-off backfill (re-review of #11). Legacy disk documents (uploaded before private storage, still
 * in private_uploads/ or uploads/) only get a retention clock when their record is decided AFTER the
 * #11 fix. Records decided earlier will usually never be decided again, so their files were kept for
 * ever. This registers each such file in document_legacy with the record's decision time; the normal
 * purge job then deletes it 30 days after that decision (at its next run when the decision is older).
 * Nothing is deleted here, an existing clock is never moved, and files in private storage are left alone.
 *
 *   decided passenger ID: studentVerification.status roster_verified | admin_verified | rejected
 *                         (time: studentVerification.at)
 *   decided driver:       verificationStatus in DRIVER_DECIDED_STATUSES, or access revoked
 *                         (time: latest of reviewedAt / adminRejectedAt / revokedAt, else updatedAt)
 *
 * Run migrate-student-verification.ts first (it gives older accounts their studentVerification), on
 * the host that holds the legacy upload folders (UPLOAD_ROOT, default: the backend folder).
 *
 *   npx tsx src/scripts/register-legacy-document-decisions.ts            # dry run, prints counts
 *   npx tsx src/scripts/register-legacy-document-decisions.ts --apply    # local database
 * A non-local database is refused (dry run included) unless CONFIRM_DB=<database name> (owner approval first).
 */
export async function registerLegacyDocumentDecisions(apply: boolean) {
  const counts = { passengerRecords: 0, driverRecords: 0, registered: 0, alreadyTracked: 0, notOnDisk: 0 };
  const add = (c: { registered: number; alreadyTracked: number; notOnDisk: number }) => {
    counts.registered += c.registered;
    counts.alreadyTracked += c.alreadyTracked;
    counts.notOnDisk += c.notOnDisk;
  };

  const riders = await User.find({
    'studentVerification.status': { $in: ['roster_verified', 'admin_verified', 'rejected'] },
    $or: [{ idCardFront: { $nin: [null, ''] } }, { idCardBack: { $nin: [null, ''] } }],
  })
    .select('idCardFront idCardBack studentVerification updatedAt')
    .lean();
  for (const u of riders) {
    counts.passengerRecords++;
    const at = u.studentVerification?.at ? new Date(u.studentVerification.at) : u.updatedAt || new Date();
    add(await DocumentStore.trackLegacyDecision([u.idCardFront, u.idCardBack], at, apply));
  }

  const drivers = await DriverProfile.find({
    $or: [{ verificationStatus: { $in: [...DRIVER_DECIDED_STATUSES] } }, { revokedAt: { $ne: null } }],
  })
    .select('userId reviewedAt adminRejectedAt revokedAt updatedAt')
    .lean();
  for (const p of drivers) {
    counts.driverRecords++;
    const times = [p.reviewedAt, p.adminRejectedAt, p.revokedAt].filter(Boolean).map((d) => new Date(d as Date).getTime());
    const at = times.length ? new Date(Math.max(...times)) : p.updatedAt || new Date();
    add(await DocumentStore.trackLegacyDecision(await driverDocumentRefs(p.userId), at, apply));
  }
  return counts;
}

/** Why this run must not go ahead, or null. A non-local database needs CONFIRM_DB=<its name>. */
export function migrationRefusal(env: Record<string, string | undefined> = process.env): string | null {
  if (!env.MONGO_URI) return 'MONGO_URI is not set.';
  if (localDevDbProblem(env) === null) return null;
  const name = databaseNameFromUri(env.MONGO_URI) ?? '(unknown)';
  if (env.CONFIRM_DB && env.CONFIRM_DB === name) return null;
  return `Refusing to run on non-local database "${name}". Set CONFIRM_DB=${name} after the owner approves.`;
}

async function main() {
  await import('dotenv/config');
  const apply = process.argv.includes('--apply');
  const refusal = migrationRefusal(process.env);
  if (refusal) throw new Error(refusal);
  await mongoose.connect(process.env.MONGO_URI!);
  const counts = await registerLegacyDocumentDecisions(apply);
  console.log(`${apply ? 'Applied' : 'Dry run (no data changed)'} on "${databaseNameFromUri(process.env.MONGO_URI)}":`, counts);
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (error) => {
    console.error(error instanceof Error ? error.message : error);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}
