/** Small display decisions for the admin user detail sheet (kept pure so they can be unit tested). */

/**
 * Review #15: Support Operators and Verification Reviewers get the SOS count but no entries.
 * Never say "No SOS alerts" while the count is above zero.
 */
export function sosSectionState(s: { count: number; entries: number }): "list" | "none" | "hidden" {
  if (s.entries > 0) return "list";
  return s.count > 0 ? "hidden" : "none";
}

export type NameEdit = { userId: string; name: string; reason: string };

/**
 * Review #19: the sheet stays mounted while the selected user changes. The name editor belongs to the
 * user it was opened for, so it is never shown or saved for anyone else.
 */
export function nameEditFor(
  edit: NameEdit | null,
  displayedUserId: string | null,
): NameEdit | null {
  return edit && displayedUserId && edit.userId === displayedUserId ? edit : null;
}
