import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { User } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { databaseNameFromUri } from './_testDbGuard.js';
import { localDevDbProblem } from '../utils/demoSeedGuard.js';

/**
 * One-off migration for the separate student-ID state (M2, S1/N15/S7). Accounts reviewed before
 * User.studentVerification existed are mapped from their latest STUDENT_VERIFICATION notification:
 *   approved by a reviewer          -> admin_verified
 *   approved automatically (old AI) -> pending, and the notification is reopened for a reviewer
 *                                      (the old rule compared the card with itself; see HANDOVER S1)
 *   rejected                        -> rejected (reason kept)
 *   pending / ID uploaded, no note  -> pending
 * Accounts that already have a status are left alone; nothing is deleted; LJ-email access
 * (isVerified) is never changed. Then backfillRosterRecordIds() (below) gives reviewer-approved
 * accounts the roster record they hold. Dry run by default.
 *
 *   npx tsx src/scripts/migrate-student-verification.ts            # dry run, prints counts
 *   npx tsx src/scripts/migrate-student-verification.ts --apply    # local database only
 * A non-local database additionally needs CONFIRM_DB=<database name> (owner approval first).
 */
export async function migrateStudentVerification(apply: boolean) {
  const counts = { admin_verified: 0, pending: 0, reopenedForReview: 0, rejected: 0, untouched: 0 };
  const users = await User.find({
    $or: [{ 'studentVerification.status': { $exists: false } }, { 'studentVerification.status': 'none' }],
  }).select('_id studentIdUploaded verifiedByAI studentVerification');
  for (const user of users) {
    const latest = await Notification.findOne({ userId: user._id, type: 'STUDENT_VERIFICATION' }).sort({ createdAt: -1 });
    let next: { status: 'admin_verified' | 'pending' | 'rejected'; reason?: string } | null = null;
    let reopen = false;
    if (latest?.status === 'approved' && !latest.verifiedByAI) next = { status: 'admin_verified', reason: 'Approved by a reviewer before this field existed' };
    else if (latest?.status === 'approved' && latest.verifiedByAI) {
      next = { status: 'pending', reason: 'Approved automatically under the earlier rule; needs a reviewer' };
      reopen = true;
    } else if (latest?.status === 'rejected') next = { status: 'rejected', reason: latest.rejectionReason || 'Rejected before this field existed' };
    else if (latest?.status === 'pending' || user.studentIdUploaded) next = { status: 'pending' };
    if (!next) {
      counts.untouched++;
      continue;
    }
    counts[next.status]++;
    if (reopen) counts.reopenedForReview++;
    if (!apply) continue;
    await User.updateOne(
      { _id: user._id },
      { $set: { studentVerification: { ...next, at: (latest as any)?.updatedAt || new Date() }, ...(reopen ? { verifiedByAI: false } : {}) } }
    );
    if (reopen && latest) await Notification.updateOne({ _id: latest._id }, { $set: { status: 'pending', verifiedByAI: false } });
  }
  return counts;
}

export type RosterBackfillOutcome =
  | 'assigned'
  | 'no_enrollment_number'
  | 'card_number_differs'
  | 'no_roster_record'
  | 'claimed'
  | 'ambiguous';

const normalisedNumber = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '');

/**
 * Re-review of #34 (one-off backfill, idempotent). A roster record counts as taken only when an account
 * HOLDS it (studentVerification.rosterRecordId). Accounts a reviewer approved before that field existed
 * hold none, so a second account could still be auto-verified with the same card. For every
 * admin_verified account without a rosterRecordId this sets the record its stored enrollment number
 * names - only when that is clear:
 *   assigned              exactly one roster record has that number, no other account holds it, and no
 *                         other legacy account in this run names it;
 *   card_number_differs   the number read from the account's own card (ocrData) is a different one;
 *   no_enrollment_number / no_roster_record / claimed (another account holds it) / ambiguous (several
 *                         accounts name it, or several records match) -> reported, never written.
 * The decision itself (status, reviewer, time) is not changed. With apply=false nothing is written.
 * The report carries account ids and outcomes only (no names or numbers).
 */
export async function backfillRosterRecordIds(apply: boolean) {
  const counts: Record<RosterBackfillOutcome, number> = {
    assigned: 0,
    no_enrollment_number: 0,
    card_number_differs: 0,
    no_roster_record: 0,
    claimed: 0,
    ambiguous: 0,
  };
  const report: { userId: string; outcome: RosterBackfillOutcome }[] = [];
  const note = (userId: unknown, outcome: RosterBackfillOutcome) => {
    counts[outcome]++;
    report.push({ userId: String(userId), outcome });
  };
  const holdsNone = { $or: [{ 'studentVerification.rosterRecordId': { $exists: false } }, { 'studentVerification.rosterRecordId': null }] };
  const legacy = await User.find({ 'studentVerification.status': 'admin_verified', ...holdsNone })
    .select('_id enrollmentNumber ocrData')
    .lean();

  const wanted = new Map<string, { recordId: mongoose.Types.ObjectId; userIds: mongoose.Types.ObjectId[] }>();
  for (const u of legacy) {
    const stored = normalisedNumber(u.enrollmentNumber);
    if (!stored) {
      note(u._id, 'no_enrollment_number');
      continue;
    }
    const fromCard = normalisedNumber((u.ocrData as { enrollmentNumber?: unknown } | undefined)?.enrollmentNumber);
    if (fromCard && fromCard !== stored) {
      note(u._id, 'card_number_differs');
      continue;
    }
    const records = await StudentMaster.find({ enrollmentNumber: stored }).select('_id').limit(2).lean();
    if (records.length === 0) {
      note(u._id, 'no_roster_record');
      continue;
    }
    if (records.length > 1) {
      note(u._id, 'ambiguous');
      continue;
    }
    const recordId = records[0]._id as mongoose.Types.ObjectId;
    if (await User.exists({ _id: { $ne: u._id }, 'studentVerification.rosterRecordId': recordId })) {
      note(u._id, 'claimed');
      continue;
    }
    const entry = wanted.get(String(recordId)) || { recordId, userIds: [] };
    entry.userIds.push(u._id as mongoose.Types.ObjectId);
    wanted.set(String(recordId), entry);
  }

  for (const { recordId, userIds } of wanted.values()) {
    if (userIds.length > 1) {
      for (const id of userIds) note(id, 'ambiguous');
      continue;
    }
    const [userId] = userIds;
    if (apply) {
      // Still a reviewer-approved account holding nothing (a new upload may have changed it meanwhile).
      const res = await User.updateOne(
        { _id: userId, 'studentVerification.status': 'admin_verified', ...holdsNone },
        { $set: { 'studentVerification.rosterRecordId': recordId } }
      );
      if (res.modifiedCount === 0) continue;
    }
    note(userId, 'assigned');
  }
  return { counts, report };
}

async function main() {
  await import('dotenv/config');
  const apply = process.argv.includes('--apply');
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set');
  const name = databaseNameFromUri(uri);
  if (apply && localDevDbProblem(process.env) !== null && process.env.CONFIRM_DB !== name) {
    throw new Error(`Refusing to write to non-local database "${name}". Set CONFIRM_DB=${name} after the owner approves.`);
  }
  await mongoose.connect(uri);
  const counts = await migrateStudentVerification(apply);
  console.log(`${apply ? 'Applied' : 'Dry run (no data changed)'} on "${name}":`, counts);
  // In a dry run, accounts the step above would map to admin_verified are not in this count yet.
  const backfill = await backfillRosterRecordIds(apply);
  console.log(`Roster records held by reviewer-approved accounts (${apply ? 'applied' : 'dry run'}):`, backfill.counts);
  const toCheck = backfill.report.filter((r) => r.outcome !== 'assigned');
  if (toCheck.length) {
    console.log('Not assigned (a reviewer should check these accounts):');
    for (const r of toCheck) console.log(`  ${r.userId}  ${r.outcome}`);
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
