import os from 'node:os';
import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { User, UserRole } from '../models/user.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { databaseNameFromUri } from './_testDbGuard.js';
import { localDevDbProblem } from '../utils/demoSeedGuard.js';

/**
 * Operator break-glass for administrator two-factor. Run it on the server host, never from the web app.
 *
 * Why it exists: an administrator who lost the authenticator AND is down to one recovery code (or
 * none) has no way back inside the app. Signing in uses up the last code, "Set up a new authenticator"
 * then needs a second factor, an admin cannot reset their own two-factor, and the last System Admin
 * has nobody who can. This script is the way back, for whoever operates the server.
 *
 * What --apply does to that one administrator account:
 *   - clears the authenticator secret, the recovery codes, any unfinished setup, the last used code
 *     step and any lockout, and turns two-factor off, so the admin must set it up again at next sign-in
 *     (with ADMIN_MFA_REQUIRED the next sign-in only allows that setup);
 *   - bumps tokenVersion and removes the refresh token: every existing session stops working at its
 *     next request. (This runs in its own process, so an admin page that is already open keeps its live
 *     connection until it reconnects; a reconnect is refused.)
 *   - writes an audit entry ADMIN_MFA_BREAK_GLASS_RESET with the reason, actor "operator-script", the
 *     host and the OS user that ran it. The audit schema needs an account id in adminId; it holds the
 *     reset admin's id, and metadata.actor says who acted.
 * Nothing else changes (password, role, account status). The output has no secret or recovery code.
 *
 *   npx tsx src/scripts/reset-admin-mfa.ts --email <admin email> --reason "<why; how identity was confirmed>"           # dry run
 *   npx tsx src/scripts/reset-admin-mfa.ts --email <admin email> --reason "<why; how identity was confirmed>" --apply   # writes
 * A database that is not a local development one (remote host, mongodb+srv, or NODE_ENV=production)
 * is refused - dry run included - unless CONFIRM_DB=<database name> is set for this run.
 */
export const BREAK_GLASS_ACTION = 'ADMIN_MFA_BREAK_GLASS_RESET';
export const BREAK_GLASS_ACTOR = 'operator-script';

export interface BreakGlassOptions {
  email: string;
  reason: string;
  apply: boolean;
}

export interface BreakGlassResult {
  applied: boolean;
  adminId: string;
  adminRole: string | null;
  hadTwoFactor: boolean;
  authenticatorSet: boolean;
  recoveryCodesLeft: number;
  setupInProgress: boolean;
  auditLogId?: string;
}

/** --email <address> --reason "<text>" [--apply]; throws with the missing flag named. */
export function parseBreakGlassArgs(argv: string[]): BreakGlassOptions {
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    const v = i >= 0 ? argv[i + 1] : undefined;
    return typeof v === 'string' && !v.startsWith('--') ? v.trim() : '';
  };
  const email = value('--email');
  const reason = value('--reason');
  if (!email) throw new Error('Missing --email <administrator email>.');
  if (!reason) throw new Error('Missing --reason "<why, and how the administrator\'s identity was confirmed>".');
  return { email, reason, apply: argv.includes('--apply') };
}

/** Why this run must not go ahead, or null. A database that is not local dev needs CONFIRM_DB=<its name>. */
export function breakGlassRefusal(env: Record<string, string | undefined> = process.env): string | null {
  if (!env.MONGO_URI) return 'MONGO_URI is not set.';
  if (localDevDbProblem(env) === null) return null;
  const name = databaseNameFromUri(env.MONGO_URI) ?? '(unknown)';
  if (env.CONFIRM_DB && env.CONFIRM_DB === name) return null;
  return (
    `Refusing to change "${name}": it is not a local development database (remote host, mongodb+srv, or NODE_ENV=production). ` +
    `If this is the database to change, run again with CONFIRM_DB=${name}.`
  );
}

function operatorUser(): string {
  try {
    return os.userInfo().username;
  } catch {
    return 'unknown';
  }
}

/** The core of the script (exported for tests). Needs an open mongoose connection. */
export async function resetAdminMfaBreakGlass(opts: BreakGlassOptions): Promise<BreakGlassResult> {
  const email = String(opts.email ?? '').trim().toLowerCase();
  const reason = String(opts.reason ?? '').trim();
  if (reason.length < 5) {
    throw new Error('A specific reason (minimum 5 characters) is required: why, and how the administrator\'s identity was confirmed.');
  }
  if (!email) throw new Error('An administrator email is required.');
  const user = await User.findOne({ email }).select('+mfaSecret +mfaRecoveryCodes +mfaPendingSecret');
  if (!user) throw new Error('There is no account with that email.');
  if (user.role !== UserRole.ADMIN) throw new Error('That account is not an administrator; only administrators use two-factor sign-in.');

  const summary = {
    adminId: String(user._id),
    adminRole: user.adminRole ? String(user.adminRole) : null,
    hadTwoFactor: Boolean(user.mfaEnabled),
    authenticatorSet: Boolean(user.mfaSecret),
    recoveryCodesLeft: (user.mfaRecoveryCodes || []).length,
    setupInProgress: Boolean(user.mfaPendingSecret),
  };
  if (!opts.apply) return { applied: false, ...summary };

  await User.updateOne(
    { _id: user._id },
    {
      $set: { mfaEnabled: false, mfaAttempts: 0, sessionsRevokedAt: new Date() },
      $unset: {
        mfaSecret: 1,
        mfaRecoveryCodes: 1,
        mfaPendingSecret: 1,
        mfaPendingRecoveryCodes: 1,
        mfaLastUsedStep: 1,
        mfaLockoutUntil: 1,
        refreshToken: 1,
      },
      $inc: { tokenVersion: 1 },
    }
  );
  try {
    const log = await AuditLog.create({
      adminId: user._id,
      action: BREAK_GLASS_ACTION,
      targetType: 'USER',
      targetId: String(user._id),
      reason,
      metadata: {
        actor: BREAK_GLASS_ACTOR,
        wasEnabled: summary.hadTwoFactor,
        authenticatorSet: summary.authenticatorSet,
        recoveryCodesLeft: summary.recoveryCodesLeft,
        adminRole: summary.adminRole,
        host: os.hostname(),
        osUser: operatorUser(),
      },
    });
    return { applied: true, ...summary, auditLogId: String(log._id) };
  } catch (err) {
    throw new Error(
      `Two-factor WAS reset for admin ${summary.adminId}, but the audit entry could not be written (${err instanceof Error ? err.message : String(err)}). Record this reset by hand.`
    );
  }
}

async function main() {
  await import('dotenv/config');
  const opts = parseBreakGlassArgs(process.argv.slice(2));
  const refusal = breakGlassRefusal(process.env);
  if (refusal) throw new Error(refusal);
  await mongoose.connect(process.env.MONGO_URI!);
  const result = await resetAdminMfaBreakGlass(opts);
  const db = databaseNameFromUri(process.env.MONGO_URI);
  const state =
    `admin ${result.adminId} (${result.adminRole ?? 'no admin role'}): two-factor ${result.hadTwoFactor ? 'on' : 'off'}, ` +
    `authenticator ${result.authenticatorSet ? 'set' : 'not set'}, ${result.recoveryCodesLeft} recovery code(s) left` +
    `${result.setupInProgress ? ', a setup was in progress' : ''}`;
  if (result.applied) {
    console.log(`Applied on "${db}": two-factor reset for ${state}.`);
    console.log(`Sessions ended. The administrator must set up two-factor again at next sign-in. Audit entry ${result.auditLogId}.`);
  } else {
    console.log(`Dry run on "${db}" (nothing changed). Would reset two-factor for ${state}.`);
    console.log('Run again with --apply to reset it.');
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
