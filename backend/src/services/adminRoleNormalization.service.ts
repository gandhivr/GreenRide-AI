import mongoose from 'mongoose';
import { User, UserRole, AdminRole } from '../models/user.model.js';
import { logger } from '../config/logger.js';

export const ADMIN_ROLE_DEFAULT_MIGRATION_ID = 'adminRole-default-v1';

/**
 * Startup cleanup of adminRole (older schema gave EVERY user a default system_admin).
 * - ONE-TIME migration (guarded by a persisted marker in `system_migrations`): admins with no
 *   adminRole field -> explicit system_admin (what they effectively had). After it has run once,
 *   admins missing adminRole stay at least privilege (support_operator); use ADMIN_EMAILS to grant more.
 * - non-admins -> adminRole removed (every boot)
 */
export async function normalizeAdminRoles(): Promise<{ granted: number; leastPrivilege: number; cleared: number }> {
  const migrations = mongoose.connection.collection('system_migrations');
  const alreadyApplied = await migrations.findOne({ _id: ADMIN_ROLE_DEFAULT_MIGRATION_ID } as any);

  let granted = 0;
  if (!alreadyApplied) {
    const res = await User.collection.updateMany(
      { role: UserRole.ADMIN, adminRole: { $exists: false } },
      { $set: { adminRole: AdminRole.SYSTEM_ADMIN } }
    );
    granted = res.modifiedCount;
    await migrations.updateOne(
      { _id: ADMIN_ROLE_DEFAULT_MIGRATION_ID } as any,
      { $setOnInsert: { appliedAt: new Date() } },
      { upsert: true }
    );
  }

  const cleared = await User.collection.updateMany(
    { role: { $ne: UserRole.ADMIN }, adminRole: { $exists: true } },
    { $unset: { adminRole: '' } }
  );
  const leastPrivilege = await User.collection.countDocuments({
    role: UserRole.ADMIN,
    $or: [{ adminRole: null }, { adminRole: { $exists: false } }],
  });
  if (leastPrivilege > 0) {
    logger.warn(`[Admin Roles] ${leastPrivilege} admin(s) have no admin role and run at least privilege. Use ADMIN_EMAILS to grant System Admin.`);
  }
  if (granted || cleared.modifiedCount) {
    logger.info(`[Admin Roles] Normalized: ${granted} admin(s) set to system_admin, ${cleared.modifiedCount} non-admin(s) cleared.`);
  }
  return { granted, leastPrivilege, cleared: cleared.modifiedCount };
}

/** Startup wrapper: a failure here must never be treated as a database connection failure. */
export async function safeNormalizeAdminRoles(): Promise<void> {
  try {
    await normalizeAdminRoles();
  } catch (err) {
    logger.warn(`[Admin Roles] Normalization skipped (non-fatal): ${(err as Error).message}`);
  }
}
