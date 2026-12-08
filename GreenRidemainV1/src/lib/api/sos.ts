import { apiRequest } from "../ride-api";
import { sosLocationFromFix } from "../sos-status";

export interface TriggerSOSPayload {
  emergencyType?: string;
  message?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  address?: string;
}

export interface SOSIncident {
  _id: string;
  userId: { _id: string; fullName: string; email?: string; phone?: string; profileImage?: string };
  /** Absent for a standalone SOS raised while not on a ride. */
  rideId?: {
    _id: string;
    source: { address: string };
    destination: { address: string };
    departureTime: string;
    rideStatus: string;
    driverId?: { fullName: string; email?: string; phone?: string };
  };
  actorRole: "passenger" | "driver";
  emergencyType: string;
  currentLocation?: { address: string; location: { type: string; coordinates: [number, number] } };
  accuracyMeters?: number;
  emergencyMessage: string;
  emergencyStatus: string;
  createdAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: { fullName: string };
  resolvedAt?: string;
  resolutionNotes?: string;
  /** Reporter view only: server version of this state (higher is newer). */
  version?: number;
  /** Evidence for each stage (M4): in-app staff alerts, live delivery, email provider result. */
  delivery?: {
    staffNotified?: { count?: number; at?: string };
    liveDelivered?: { count?: number; at?: string };
    recordedAt?: string;
    email?: {
      status?:
        "not_configured" | "sending" | "simulated" | "accepted" | "failed" | "gave_up" | "stopped";
      at?: string;
      attempts?: number;
    };
  };
}

/** The signed-in user's open alert (or one closed in the last 24 h), so the page survives a reload. */
export async function getMySOS() {
  return apiRequest<{ incident: SOSIncident | null }>(`/sos/mine`, "GET");
}

export async function getGPSLocationSnapshot(timeoutMs = 2500): Promise<{
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
}> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return {};
  }
  try {
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve({}), timeoutMs);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          // A very rough fix is capped at the server's limit, never sent so that it gets refused (review #28).
          resolve(
            sosLocationFromFix({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
            }),
          );
        },
        () => {
          clearTimeout(timer);
          resolve({});
        },
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 10000 },
      );
    });
  } catch {
    return {};
  }
}

export async function triggerRideSOS(rideId: string, payload: TriggerSOSPayload) {
  return apiRequest<{ incident: SOSIncident; isDuplicate: boolean; smsStatus: string }>(
    `/rides/${rideId}/sos`,
    "POST",
    payload,
  );
}

/** SOS that is not tied to a ride (student on campus, walking to a pickup, etc.). */
export async function triggerStandaloneSOS(payload: TriggerSOSPayload) {
  return apiRequest<{ incident: SOSIncident; isDuplicate: boolean; smsStatus: string }>(
    `/sos`,
    "POST",
    payload,
  );
}

export async function triggerEmergencySOS(
  rideId: string,
  options?: {
    emergencyType?: string;
    message?: string;
    includeGps?: boolean;
    gpsTimeoutMs?: number;
  },
) {
  let coords = {};
  if (options?.includeGps !== false) {
    coords = await getGPSLocationSnapshot(options?.gpsTimeoutMs || 2500);
  }
  return triggerRideSOS(rideId, {
    emergencyType: options?.emergencyType || "other",
    message: options?.message,
    ...coords,
  });
}

export async function getActiveSOSIncidents(page = 1, limit = 20) {
  return apiRequest<{
    incidents: SOSIncident[];
    pagination: { page: number; limit: number; totalCount: number; totalPages: number };
  }>(`/sos/active?page=${page}&limit=${limit}`, "GET");
}

export async function acknowledgeSOSIncident(incidentId: string) {
  return apiRequest<SOSIncident>(`/sos/${incidentId}/acknowledge`, "PATCH");
}

export async function resolveSOSIncident(
  incidentId: string,
  resolutionNotes: string,
  status = "resolved",
) {
  return apiRequest<SOSIncident>(`/sos/${incidentId}/resolve`, "PATCH", {
    resolutionNotes,
    status,
  });
}
