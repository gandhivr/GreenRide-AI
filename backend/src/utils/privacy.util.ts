/**
 * Privacy helpers for data shown to people who are NOT in a confirmed ride together
 * (e.g. the live corridor radar that every searching student can see).
 */

/** "Rahul Dilipbhai Patel" -> "Rahul P." */
export function radarDisplayName(fullName?: string | null): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Campus Driver';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

/**
 * Round a coordinate to 3 decimals (~110 m). Enough to show "a driver is near you",
 * not enough to follow someone to their exact door.
 */
export function coarsenCoordinate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Public-facing display name: "Aditi Sharma" -> "Aditi S.". Single names are kept as-is.
 * Shared by the student leaderboard and the admin dashboard so full names never leak.
 */
export function safeDisplayName(fullName?: string | null, fallback = 'Campus Rider'): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}
