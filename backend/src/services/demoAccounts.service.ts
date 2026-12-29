import { User, UserRole } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { collegeEmailDomains, emailHasDomain } from '../utils/collegeEmail.util.js';
import { DEMO_ACCOUNT_EMAILS, configuredAdminEmails } from './demoAccountLockdown.service.js';
import { applyAccountRemoval, planAccountRemoval, type RemovalPlan } from './accountRemoval.service.js';
import { AdminService } from './admin.service.js';

/**
 * Removes the demo and test accounts that older builds and test scripts left behind, so that only
 * people who registered with a college email address remain. A System Admin sees the list first and
 * confirms exactly that list.
 *
 * Kept, always: college addresses, the administrators named in ADMIN_EMAILS, the admin who is doing
 * this, and any account that a remaining person's ride history depends on (accountRemoval.service.ts).
 */

interface AccountRow {
  _id: unknown;
  email: string;
  fullName: string;
  role?: string;
  [key: string]: unknown;
}

/** Test scripts sign up as "<name>_<Date.now()>@…": 13 digits after an underscore, never a real student. */
const SCRIPT_ACCOUNT = /_1[5-9]\d{11}$/;

/** Why an address is a demo/test account, or null for a real college address. */
export function demoReason(email: string, domains: string[] = collegeEmailDomains()): string | null {
  const address = String(email || '').trim().toLowerCase();
  const local = address.split('@')[0] || '';
  if (DEMO_ACCOUNT_EMAILS.includes(address)) return 'Built-in demo account';
  if (SCRIPT_ACCOUNT.test(local)) return 'Created by a test script';
  if (!emailHasDomain(address, domains)) return 'Not a college email address';
  return null;
}

const view = (u: AccountRow, reason: string) => ({ id: String(u._id), email: u.email, fullName: u.fullName, role: u.role, reason });

/** Words an admin reads instead of the collection names. */
const LABELS: Record<string, string> = {
  rides: 'rides',
  bookings: 'bookings',
  riderequests: 'ride requests',
  chats: 'chat messages',
  driverprofiles: 'driver profiles',
  vehicles: 'vehicles',
  notifications: 'notifications',
  announcements: 'announcements',
  supportcases: 'support cases',
};

export class DemoAccountsService {
  private static async candidates(adminId: string) {
    const domains = collegeEmailDomains();
    const admins = configuredAdminEmails();
    const users = (await User.find({}, { email: 1, fullName: 1, role: 1 }).sort({ _id: 1 }).lean()) as unknown as AccountRow[];
    const demo: AccountRow[] = [];
    const staff: AccountRow[] = [];
    let college = 0;
    for (const u of users) {
      if (!demoReason(u.email, domains)) college++;
      else if (String(u._id) === adminId || admins.includes(String(u.email).toLowerCase())) staff.push(u);
      else demo.push(u);
    }
    return { domains, demo, staff, college };
  }

  /** What would be removed and what stays. Reads only. */
  static async preview(adminId: string) {
    const { domains, demo, staff, college } = await this.candidates(adminId);
    const plan = await planAccountRemoval(demo);
    return {
      collegeDomains: domains,
      collegeAccounts: college,
      remove: plan.matched.map((u) => view(u, demoReason(u.email, domains)!)),
      keep: [
        ...staff.map((u) => view(u, String(u._id) === adminId ? 'This is your own account' : 'Administrator of the live app')),
        ...plan.held.map((h) => view(h.user, 'Shares a ride with somebody who stays')),
      ],
      alsoDeleted: this.alsoDeleted(plan),
    };
  }

  private static alsoDeleted(plan: RemovalPlan<any>): Array<{ label: string; count: number }> {
    return Object.entries(LABELS)
      .map(([name, label]) => ({ label, count: plan.collections.get(name)?.ids.length ?? 0 }))
      .filter((x) => x.count > 0);
  }

  /** Removes the accounts in `ids`: only ones the admin saw in the preview and that may still go. */
  static async remove(adminId: string, ids: unknown, ipAddress?: string) {
    if (!Array.isArray(ids) || !ids.length || ids.some((id) => typeof id !== 'string')) {
      throw new ApiError(400, 'Choose the accounts to remove from the list first');
    }
    const wanted = new Set(ids as string[]);
    const chosen = (await this.candidates(adminId)).demo.filter((u) => wanted.has(String(u._id)));

    // End live commutes first: that takes an open offer back from a student who is waiting for it.
    const { CommuteSessionService } = await import('./commuteSession.service.js');
    for (const u of (await planAccountRemoval(chosen)).matched) {
      if (u.role !== UserRole.ADMIN) await CommuteSessionService.endForUser(String(u._id), 'suspended');
    }

    const plan = await planAccountRemoval(chosen);
    const alsoDeleted = this.alsoDeleted(plan);
    if (plan.matched.length) {
      // Recorded first, so a removal can never happen without a record of it.
      await AdminService.logAction({
        adminId,
        action: 'DEMO_ACCOUNTS_REMOVED',
        targetType: 'SYSTEM',
        reason: 'Demo and test accounts removed',
        metadata: { count: plan.matched.length, emails: plan.matched.map((u) => u.email), alsoDeleted },
        ipAddress,
      });
      await applyAccountRemoval(plan);
    }
    for (const id of plan.matchedIds) AdminService.endLiveSessions(String(id));

    return {
      removed: plan.matched.length,
      kept: plan.held.map((h) => view(h.user, 'Shares a ride with somebody who stays')),
      alsoDeleted,
    };
  }
}
