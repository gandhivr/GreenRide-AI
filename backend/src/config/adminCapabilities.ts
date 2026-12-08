import { AdminRole } from '../models/user.model.js';

/**
 * Admin capability → allowed admin roles. Mirrors GreenRidemainV1/src/lib/admin-permissions.ts.
 * Use with requireAdminRole(...ADMIN_CAPABILITIES.x) on routes; SYSTEM_ADMIN always passes.
 */
const ALL = [
  AdminRole.SYSTEM_ADMIN,
  AdminRole.SUPPORT_OPERATOR,
  AdminRole.VERIFICATION_REVIEWER,
  AdminRole.SAFETY_OPERATOR,
];

export const ADMIN_CAPABILITIES = {
  dashboardRead: ALL,
  carbonRead: ALL,
  ridesMonitor: [AdminRole.SYSTEM_ADMIN, AdminRole.SAFETY_OPERATOR],
  /** Exact live coordinates; every other role receives coarsened (~110 m) positions. */
  ridesExactLocation: [AdminRole.SYSTEM_ADMIN, AdminRole.SAFETY_OPERATOR],
  announcementsManage: [AdminRole.SYSTEM_ADMIN, AdminRole.SUPPORT_OPERATOR],
  /** M5 / A4: the single reviewer queue (ID review, driver review, campus access, re-upload). */
  exceptionsRead: [AdminRole.SYSTEM_ADMIN, AdminRole.VERIFICATION_REVIEWER],
  /** M5: confirm or withdraw a person's campus access (reason required, audited). */
  affiliationAssign: [AdminRole.SYSTEM_ADMIN, AdminRole.VERIFICATION_REVIEWER],
} as const;

export function hasAdminCapability(role: string | undefined | null, allowed: readonly AdminRole[]): boolean {
  return !!role && (allowed as readonly string[]).includes(role);
}
