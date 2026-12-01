import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { User } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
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
 * (isVerified) is never changed. Dry run by default.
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
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (error) => {
    console.error(error instanceof Error ? error.message : error);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}
