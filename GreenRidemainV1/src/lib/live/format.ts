/**
 * M6 live commute wording (P9, P10). Eligible ("can take this route") and contacted ("asking now")
 * are always two numbers, never added together, and no line ever shows an id or a position.
 */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface PreviewCounts {
  nearbyOnline: number;
  eligibleForRoute: number;
  scopeKm: number;
  capped: boolean;
}

export function previewLine(c: PreviewCounts): string {
  if (c.nearbyOnline <= 0) return `No drivers online within ${c.scopeKm} km right now`;
  const nearby = `${plural(c.nearbyOnline, "driver", "drivers")} online within ${c.scopeKm} km${c.capped ? " (showing up to 20)" : ""}`;
  return `${nearby} · ${c.eligibleForRoute} can take this route now`;
}

export interface RequestLike {
  status: string;
  closeReason?: string | null;
  eligibleCount?: number;
  currentRound?: number;
  totalRounds?: number;
  rounds?: Array<{ round: number; eligible?: number; contacted: number }>;
  booking?: { status: string } | null;
}

export function searchingLine(r: RequestLike): string {
  const round =
    r.rounds?.find((x) => x.round === r.currentRound) ?? r.rounds?.[r.rounds.length - 1];
  const eligible = r.eligibleCount ?? 0;
  const asking = round?.contacted ?? 0;
  return `${plural(eligible, "driver", "drivers")} can take this route · asking ${asking} now · round ${r.currentRound ?? 1} of ${r.totalRounds ?? 2}`;
}

/** The booking made from an accepted request has ended (completed, cancelled or not boarded). */
export function bookingFinished(r: Pick<RequestLike, "status" | "booking">): boolean {
  return (
    r.status === "accepted" &&
    ["completed", "cancelled", "no_show"].includes(r.booking?.status ?? "")
  );
}

export function requestHeadline(
  r: Pick<RequestLike, "status" | "closeReason" | "booking">,
): string {
  switch (r.status) {
    case "searching":
      return "Looking for a driver…";
    case "accepted":
      switch (r.booking?.status) {
        case "ongoing":
          return "You're on your way";
        case "completed":
          return "Your ride is complete";
        case "cancelled":
          return "This booking was cancelled";
        case "no_show":
          return "This ride ended without you on board";
        default:
          return "Your driver is coming";
      }
    case "no_match":
      return r.closeReason === "no_eligible_drivers"
        ? "No driver can take this route right now"
        : "No driver accepted in time";
    case "cancelled":
      return "You cancelled this request";
    default:
      return "Your request timed out";
  }
}

export interface OfferLike {
  seats: number;
  pickupArea: { label: string; offRouteKm?: number };
  dropArea: { label: string };
  extraKm: number;
  extraMin: number;
  pickupEtaMin?: number | null;
}

export function offerSummary<T extends OfferLike>(o: T): string {
  const pickup = o.pickupArea.label.replace(/^Near /, "near ");
  const off =
    typeof o.pickupArea.offRouteKm === "number"
      ? ` (${o.pickupArea.offRouteKm} km off your route)`
      : "";
  const eta = typeof o.pickupEtaMin === "number" ? ` · pickup in ~${o.pickupEtaMin} min` : "";
  return `Pickup ${pickup}${off} → ${o.dropArea.label} · ${plural(o.seats, "seat", "seats")} · +${o.extraKm} km · +${o.extraMin} min${eta}`;
}

export function ineligibleText(reason: string | null | undefined): string {
  switch (reason) {
    case "gps_required":
      return "Not receiving offers: waiting for your location";
    case "gps_stale":
      return "Not receiving offers: your location is out of date";
    case "app_inactive":
      return "Not receiving offers: keep GreenRide open on this device";
    case "seats_full":
      return "Your seats are full: no more offers";
    case "affiliation_pending":
      return "Not receiving offers: your campus needs a reviewer's confirmation";
    default:
      return reason ? "Not receiving offers right now" : "";
  }
}

export function endReasonText(reason: string | null | undefined): string {
  switch (reason) {
    case "driver_offline":
      return "You went offline";
    case "expired":
      return "Your online time ended";
    case "heartbeat_lost":
      return "The app was closed or lost connection, so you were taken offline";
    case "arrived":
      return "You arrived";
    case "suspended":
      return "Your account was suspended";
    case "driver_revoked":
      return "Your driver approval was withdrawn";
    case "vehicle_revoked":
      return "Your vehicle approval was withdrawn";
    case "ride_cancelled":
      return "The ride was cancelled";
    case "ride_completed":
      return "The ride was completed";
    default:
      return "You are offline";
  }
}
