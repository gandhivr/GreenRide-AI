/** Helpers for the admin SOS chat drawer (kept pure so they can be unit tested). */

const idOf = (v: unknown): string | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v === "object") {
    const id = (v as { _id?: unknown; id?: unknown })._id ?? (v as { id?: unknown }).id;
    return id === undefined || id === null ? undefined : String(id);
  }
  return String(v);
};

/**
 * Review #19: the ride room broadcasts every participant's message. Only the operator's own message
 * (same ride, same sender, same text) confirms that a reply was delivered.
 */
export function isOwnSentMessage(
  m: unknown,
  sent: { rideId: string; senderId?: string | null; text: string },
): boolean {
  if (!m || typeof m !== "object" || !sent.senderId) return false;
  const msg = m as { rideId?: unknown; sender?: unknown; message?: unknown };
  if (msg.rideId !== undefined && idOf(msg.rideId) !== sent.rideId) return false;
  return idOf(msg.sender) === String(sent.senderId) && msg.message === sent.text;
}
