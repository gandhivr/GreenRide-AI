/**
 * M6 live commute API (one place, so a path change touches one file). Server: backend
 * routes/liveCommute.routes.ts. Actions return 404 LIVE_COMMUTE_DISABLED while the flag is off; the two
 * state reads answer `enabled: false`, which hides the live cards.
 */
import { apiRequest } from "../ride-api";

export type LiveDirection = "to_campus" | "from_campus";

export interface SessionView {
  id: string;
  status: "online" | "ended";
  phase: "waiting_at_origin" | "moving" | "arrived";
  direction: LiveDirection;
  origin: { kind: string; label: string; gateId?: string };
  destination: { kind: string; label: string; gateId?: string };
  seatsOffered: number;
  seatsFree: number;
  departAt: string;
  startedAt: string;
  expiresAt: string;
  eligible: boolean;
  ineligibleReason: string | null;
  gpsState: "not_needed" | "missing" | "stale" | "fresh";
  endReason: string | null;
  endedAt: string | null;
  rideId: string | null;
  rideOrigin?: string;
  heartbeatSec: number;
  serverNow: string;
}

export interface OfferView {
  offerId: string;
  requestId: string;
  round: number;
  status?: string;
  expiresAt: string;
  serverNow: string;
  seats: number;
  direction?: LiveDirection;
  pickupArea: { label: string; lat?: number; lng?: number; offRouteKm?: number };
  dropArea: { label: string; lat?: number; lng?: number };
  extraKm: number;
  extraMin: number;
  pickupEtaMin?: number | null;
}

export interface DriverLiveState {
  enabled: boolean;
  serverNow: string;
  session: SessionView | null;
  lastSession: SessionView | null;
  openOffers: OfferView[];
  ride: {
    id: string;
    departureTime: string;
    rideStatus: string;
    bookedSeats: number;
    availableSeats: number;
  } | null;
  prepared: {
    gate: { id: string; label: string };
    homeArea: { label: string };
    vehicle: { id: string; label: string; seatCapacity: number };
    seatsDefault: number;
    seatsMax: number;
    departInMinOptions: number[];
    suggestedDirection: LiveDirection | null;
  } | null;
  blockers: { code: string; message: string }[];
}

export interface RequestView {
  id: string;
  status: "searching" | "accepted" | "no_match" | "cancelled" | "expired";
  closeReason: string | null;
  direction: LiveDirection;
  pickup: { label: string };
  destination: { label: string; gateId?: string };
  seats: number;
  createdAt: string;
  expiresAt: string;
  closedAt: string | null;
  eligibleCount: number;
  currentRound: number;
  totalRounds: number;
  rounds: { round: number; eligible: number; contacted: number; startedAt: string }[];
  booking: {
    id: string;
    rideId: string;
    status: string;
    seats: number;
    driverFirstName: string;
    vehicleLabel: string;
    pickupEtaMin?: number;
  } | null;
  fallbackSearch: {
    sourceLat: number;
    sourceLng: number;
    destinationLat: number;
    destinationLng: number;
    departureDate: string;
  } | null;
  serverNow: string;
}

export interface PreviewCounts {
  nearbyOnline: number;
  eligibleForRoute: number;
  scopeKm: number;
  capped: boolean;
  computedAt: string;
}

export interface TripInput {
  pickup: { lat: number; lng: number; label: string; refId?: string; gateId?: string };
  destination: { gateId?: string; lat?: number; lng?: number; label?: string };
  seats: number;
}

export const liveApi = {
  driverState: () => apiRequest<DriverLiveState>("/commute/live"),
  goOnline: (body: {
    direction: LiveDirection;
    seats?: number;
    departInMin?: number;
    rideId?: string;
    confirmReuse?: string;
  }) =>
    apiRequest<{
      session: SessionView;
      ride: { id: string; departureTime: string; remainingSeats: number };
      rideOrigin: string;
    }>("/commute/live/online", "POST", body),
  heartbeat: (fix?: { lat: number; lng: number; accuracyM?: number; capturedAt?: string }) =>
    apiRequest<{
      phase: string;
      eligible: boolean;
      ineligibleReason: string | null;
      gpsState: string;
      expiresAt: string;
      session: SessionView;
    }>("/commute/live/heartbeat", "POST", fix ?? {}),
  extend: (minutes = 30) =>
    apiRequest<{ session: SessionView }>("/commute/live/extend", "POST", { minutes }),
  goOffline: () =>
    apiRequest<{
      session: SessionView;
      ride: { id: string | null; kept: boolean; cancelled: boolean };
    }>("/commute/live/offline", "POST", {}),
  offers: () => apiRequest<{ offers: OfferView[] }>("/ride-requests/live/offers"),
  accept: (requestId: string, offerId: string) =>
    apiRequest<{
      request: { id: string; status: string };
      booking: { id: string; rideId: string; status: string; seats: number } | null;
    }>(`/ride-requests/${requestId}/offers/${offerId}/accept`, "PATCH"),
  decline: (requestId: string, offerId: string) =>
    apiRequest<{ request: { id: string; status: string } }>(
      `/ride-requests/${requestId}/offers/${offerId}/decline`,
      "PATCH",
    ),

  preview: (trip: TripInput) =>
    apiRequest<PreviewCounts>("/ride-requests/live/preview", "POST", trip),
  request: (trip: TripInput & { clientRequestId: string }) =>
    apiRequest<{ request: RequestView }>("/ride-requests/live", "POST", trip),
  current: () =>
    apiRequest<{ enabled: boolean; serverNow: string; request: RequestView | null }>(
      "/ride-requests/live/current",
    ),
  cancel: (requestId: string) =>
    apiRequest<{ request: RequestView }>(`/ride-requests/${requestId}/cancel`, "PATCH"),
};

/** A fresh id per tap, so a retried request is never created twice. */
export function newClientRequestId(): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `web-${rnd}`;
}
