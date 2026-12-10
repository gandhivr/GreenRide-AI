/** The driver's offer queue: one entry per offer, soonest expiry first. */
export interface QueuedOffer {
  offerId: string;
  requestId: string;
  round: number;
  expiresAt: string;
  serverNow: string;
  receivedAtMs: number;
  seats: number;
  pickupArea: { label: string; lat?: number; lng?: number; offRouteKm?: number };
  dropArea: { label: string; lat?: number; lng?: number };
  extraKm: number;
  extraMin: number;
  pickupEtaMin?: number | null;
}

export function upsertOffer(queue: QueuedOffer[], offer: QueuedOffer): QueuedOffer[] {
  const rest = queue.filter((o) => o.offerId !== offer.offerId);
  return [...rest, offer].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));
}

export function closeOffer(queue: QueuedOffer[], offerId: string): QueuedOffer[] {
  return queue.filter((o) => o.offerId !== offerId);
}
