/** Admin capability matrix. Mirrors the backend (requireAdminRole on each route). */
export type AdminRoleKey =
  "system_admin" | "support_operator" | "verification_reviewer" | "safety_operator";

export type Capability =
  | "users.read"
  | "users.suspend"
  | "users.reactivate"
  | "users.mfaReset"
  | "users.correctName"
  | "users.removeDemo"
  | "drivers.read"
  | "drivers.review"
  | "drivers.revoke"
  | "documents.view"
  | "sos.manage"
  | "students.verify"
  | "analytics.read"
  | "dashboard.read"
  | "carbon.read"
  | "rides.monitor"
  | "rides.exactLocation"
  | "announcements.manage"
  | "heatmap.read"
  | "roster.import"
  | "exceptions.read"
  | "affiliation.assign";

const ALL: AdminRoleKey[] = [
  "system_admin",
  "support_operator",
  "verification_reviewer",
  "safety_operator",
];

export const CAPABILITY_ROLES: Record<Capability, AdminRoleKey[]> = {
  "users.read": ["system_admin", "support_operator", "verification_reviewer", "safety_operator"],
  "users.suspend": ["system_admin", "safety_operator"],
  "users.reactivate": ["system_admin"],
  "users.mfaReset": ["system_admin"], // another admin lost their authenticator
  "users.correctName": ["system_admin", "verification_reviewer"], // audited (N4)
  "users.removeDemo": ["system_admin"], // demo and test accounts, listed first (audited)
  "drivers.read": ["system_admin", "verification_reviewer", "safety_operator"],
  "drivers.review": ["system_admin", "verification_reviewer"],
  "drivers.revoke": ["system_admin", "verification_reviewer", "safety_operator"],
  "documents.view": ["system_admin", "verification_reviewer"],
  "sos.manage": ["system_admin", "safety_operator"],
  "students.verify": ["system_admin", "verification_reviewer"], // queue shows student ID documents
  "analytics.read": ALL,
  "dashboard.read": ALL,
  "carbon.read": ALL,
  "rides.monitor": ["system_admin", "safety_operator"],
  "rides.exactLocation": ["system_admin", "safety_operator"], // others get coarse (~110 m) positions
  "announcements.manage": ["system_admin", "support_operator"],
  "heatmap.read": ["system_admin", "safety_operator"], // ~1 km cells, sparse cells hidden
  "roster.import": ["system_admin"], // reviewers can search the roster but not replace it
  "exceptions.read": ["system_admin", "verification_reviewer"], // M5: the single review queue
  "affiliation.assign": ["system_admin", "verification_reviewer"], // M5: campus access, reason required
};

export const ADMIN_ROLE_LABELS: Record<AdminRoleKey, string> = {
  system_admin: "System Admin",
  support_operator: "Support Operator",
  verification_reviewer: "Verification Reviewer",
  safety_operator: "Safety Operator",
};

export function adminRoleLabel(role?: string | null): string {
  return (role && ADMIN_ROLE_LABELS[role as AdminRoleKey]) || "Unknown role";
}

/** True when the given admin role holds the capability. No role means no access. */
export function can(adminRole: string | null | undefined, capability: Capability): boolean {
  if (!adminRole) return false;
  return CAPABILITY_ROLES[capability].includes(adminRole as AdminRoleKey);
}

/**
 * Review #19: "Correct name" only where the server allows it. The server refuses your own account
 * (400) and any admin account unless you are a System Admin (403, AdminService.assertCanModerate).
 */
export function canCorrectUserName(
  adminRole: string | null | undefined,
  target: { isSelf: boolean; targetRole?: string | null },
): boolean {
  if (!target.targetRole || target.isSelf) return false;
  if (target.targetRole === "Admin" && adminRole !== "system_admin") return false;
  return can(adminRole, "users.correctName");
}
