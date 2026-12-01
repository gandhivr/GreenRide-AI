/**
 * What a driver is told about a passenger's identity. Every passenger has a verified LJ email
 * (that is what lets them ride); a student-ID check against the LJ roster, or by a reviewer, is
 * separate and optional, so the badge says which of the two the driver can rely on.
 */
export type StudentVerificationStatus =
  | "none"
  | "pending"
  | "roster_verified"
  | "admin_verified"
  | "rejected";

export function passengerIdLabel(status?: string | null): { text: string; verified: boolean } {
  if (status === "roster_verified" || status === "admin_verified") {
    return { text: "ID verified", verified: true };
  }
  return { text: "LJ email only", verified: false };
}
