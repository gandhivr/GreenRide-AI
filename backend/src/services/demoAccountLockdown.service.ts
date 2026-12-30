import crypto from 'crypto';
import { User, UserRole, AdminRole, AccountStatus, type IUser } from '../models/user.model.js';
import { logger } from '../config/logger.js';

/**
 * Runs on startup against production / cloud databases only.
 *
 * Older builds seeded demo accounts with passwords that are published in the repository
 * (e.g. admin@greenride.ai / AdminPassword123!). Anyone who has seen the code could log in
 * with them. This locks every such account whose password is STILL the public one by
 * replacing it with a random password and signing out all its sessions. Accounts, rides
 * and history are kept. Accounts whose password was already changed are left alone.
 */
export const DEMO_ACCOUNT_EMAILS = [
  'admin@greenride.ai',
  'admin@campus.edu',
  'student@greenride.ai',
  'student@campus.edu',
  'driver@greenride.ai',
  'driver@campus.edu',
  'driver@camous.edu', // misspelt in seed-demo-users.ts, so it exists with a public password too
  'student.test@ljuniversity.edu.in',
  'driver.test@ljuniversity.edu.in',
];

const PUBLIC_DEMO_PASSWORDS = [
  'AdminPassword123!',
  'StudentPassword123!',
  'DriverPassword123!',
  'Password123!',
  'TestStudent123!',
  'TestDriver123!',
];

export async function lockPublicDemoAccounts(): Promise<number> {
  let locked = 0;
  for (const email of DEMO_ACCOUNT_EMAILS) {
    try {
      const user = await User.findOne({ email }).select('+password +refreshToken');
      if (!user || !user.password) continue;

      let usesPublicPassword = false;
      for (const candidate of PUBLIC_DEMO_PASSWORDS) {
        if (await user.comparePassword(candidate)) {
          usesPublicPassword = true;
          break;
        }
      }
      if (!usesPublicPassword) continue;

      user.password = crypto.randomBytes(32).toString('base64url'); // re-hashed by the pre-save hook
      user.refreshToken = undefined;
      user.tokenVersion = (user.tokenVersion || 0) + 1; // signs out every existing session
      await user.save();
      locked++;
      logger.warn(`[Security] Locked demo account ${email}: it still used a publicly known password.`);
    } catch (err: any) {
      logger.error(`[Security] Could not check demo account ${email}: ${err?.message || err}`);
    }
  }
  if (locked > 0) {
    logger.warn(`[Security] ${locked} demo account(s) locked. Use ADMIN_EMAILS to grant admin access to your own account.`);
  }
  return locked;
}

/** Lower-cased addresses from ADMIN_EMAILS, read at call time. */
export function configuredAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Makes `user` a System Admin when its email is listed in ADMIN_EMAILS and the account is
 * email-verified and active. Mutates `user` but does not save it; returns true when it changed it.
 * Used at startup, at login and at OTP verification, so a listed admin who registers after the
 * last deploy gets access on their next sign-in without a server restart.
 */
export function applyConfiguredAdmin(user: IUser): boolean {
  if (!configuredAdminEmails().includes(String(user.email || '').toLowerCase())) return false;
  if (!user.isVerified || user.accountStatus !== AccountStatus.ACTIVE) return false;
  if (user.role === UserRole.ADMIN && user.adminRole === AdminRole.SYSTEM_ADMIN) return false;
  user.role = UserRole.ADMIN;
  user.adminRole = AdminRole.SYSTEM_ADMIN;
  return true;
}

/**
 * ADMIN_EMAILS="you@mail.ljku.edu.in,teammate@mail.ljku.edu.in"
 * Grants System Admin rights to these existing, verified accounts on startup (and, via
 * applyConfiguredAdmin, at login / OTP verification). Only whoever controls the server's
 * environment settings can do this, so it is a safe way to get a real admin after the demo
 * admins are locked. The person registers (and verifies their email) in the app, then signs in.
 */
export async function promoteConfiguredAdmins(): Promise<number> {
  let promoted = 0;
  for (const email of configuredAdminEmails()) {
    try {
      const user = await User.findOne({ email });
      if (!user) {
        logger.warn(`[Admin Bootstrap] ${email} has no account yet — it becomes admin when it registers and signs in.`);
        continue;
      }
      if (!user.isVerified || user.accountStatus !== AccountStatus.ACTIVE) {
        logger.warn(`[Admin Bootstrap] ${email} must verify their email and be active before becoming admin.`);
        continue;
      }
      if (!applyConfiguredAdmin(user)) continue;
      await user.save();
      promoted++;
      logger.info(`[Admin Bootstrap] Granted System Admin rights to ${email}.`);
    } catch (err: any) {
      logger.error(`[Admin Bootstrap] Could not promote ${email}: ${err?.message || err}`);
    }
  }
  return promoted;
}
