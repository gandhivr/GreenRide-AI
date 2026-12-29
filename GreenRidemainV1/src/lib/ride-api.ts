import {
  refreshAccessToken,
  decideAfterRefresh,
  shouldAttemptSilentRefresh,
} from "./session-refresh";
import { resolveApiBase } from "./api-base";

export interface RideVehicle {
  registrationNumber?: string;
  _id: string;
  company: string;
  model: string;
  seatCapacity: number;
}
export interface RideLocation {
  address: string;
  location: { type: "Point"; coordinates: [number, number] };
  /** M5: the campus gate this point is (checked by the server against the coordinates). */
  gateId?: string;
}
export interface DriverRide {
  _id: string;
  source: RideLocation;
  destination: RideLocation;
  intermediateStops?: { name: string; location: RideLocation["location"]; stopOrder: number }[];
  departureTime: string;
  availableSeats: number;
  bookedSeats: number;
  vehicleId: RideVehicle | null;
  rideStatus: string;
  pricePerSeat: number;
  allowLuggage: boolean;
  helmetAvailable: boolean;
}

const envObj = typeof import.meta !== "undefined" ? (import.meta as any).env : undefined;

// The rules live in ./api-base (pure, unit-tested). VITE_NATIVE_API_URL is the optional
// build-time override for the packaged Android/iOS app, where a loopback VITE_API_URL
// cannot reach the backend.
function getDynamicApiBase(): string {
  const hasWindow = typeof window !== "undefined";
  const isCapacitorNative =
    hasWindow &&
    Boolean(
      (window as any).Capacitor?.isNativePlatform?.() ||
      window.location.protocol === "capacitor:" ||
      window.location.protocol === "content:",
    );

  return resolveApiBase({
    rawApiUrl: envObj?.VITE_API_URL as string | undefined,
    nativeApiUrl: envObj?.VITE_NATIVE_API_URL as string | undefined,
    isNative: isCapacitorNative,
    pageHost: hasWindow ? window.location.hostname : undefined,
  });
}

export const API_BASE_URL: string = getDynamicApiBase();

export interface MyRidesResponse {
  rides: DriverRide[];
  total: number;
}

export async function getDriverRides(status?: string): Promise<DriverRide[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await apiRequest<MyRidesResponse | DriverRide[]>(`/rides/my${query}`);
  if (Array.isArray(res)) return res;
  if (res && Array.isArray((res as MyRidesResponse).rides)) return (res as MyRidesResponse).rides;
  return [];
}

/** The ride whose live location the driver is sharing, kept while they visit other pages. */
export const SHARING_RIDE_KEY = "greenride:sharing-ride";
const SHARING_RESUMES_FOR_MS = 6 * 60 * 60 * 1000;

/**
 * Whether GPS may start again without a tap: only for the ride that was being shared, while it is under
 * way and recent. A ride that nobody completed stays "ongoing" for days.
 */
export function resumesSharing(
  ride: Pick<DriverRide, "_id" | "rideStatus" | "departureTime">,
  sharedRideId: string | null,
  now = Date.now(),
): boolean {
  return (
    ride._id === sharedRideId &&
    ["ongoing", "active"].includes(ride.rideStatus) &&
    now - new Date(ride.departureTime).getTime() < SHARING_RESUMES_FOR_MS
  );
}

export function clearSessionAndNotify() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("token");
  localStorage.removeItem("authToken");
  localStorage.removeItem("user");
  localStorage.removeItem("userRole");
  localStorage.removeItem("userEmail");
  localStorage.removeItem("student_email");
  localStorage.removeItem("driver_email");
  localStorage.removeItem(SHARING_RIDE_KEY);
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (
      k &&
      (k.startsWith("boarding_otp_") ||
        k.startsWith("pending_student_") ||
        k === "driver_student_id" ||
        k === "driver_license" ||
        k === "driver_vehicle")
    ) {
      localStorage.removeItem(k);
    }
  }
  window.dispatchEvent(new Event("greenride-session-expired"));
}

export function isSafeInternalPath(url: unknown): url is string {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") && !url.includes("\\");
}

/**
 * Revoke the server-side session. Sends the refresh token in the body so logout works even when
 * the access token has expired. Never throws: local credentials are cleared by the caller regardless.
 */
export async function serverLogout(): Promise<void> {
  try {
    const access = localStorage.getItem("accessToken");
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: JSON.stringify({ refreshToken: localStorage.getItem("refreshToken") }),
    });
  } catch {
    // offline: ignore
  }
}

/** What the server sends with an error code (M5 campus codes; never documents or secrets). */
export interface ApiErrorDetails {
  requested?: { campusId?: string; gateId?: string; gateName?: string; via?: string };
  affiliationStatus?: "unassigned" | "pending" | "verified";
  reason?: string;
  permittedCampusIds?: string[];
  gates?: Array<{ id: string; name: string }>;
  [key: string]: unknown;
}

export class ApiRequestError extends Error {
  status: number;
  /** Machine-readable reason from the server (e.g. AFFILIATION_PENDING, GATE_REQUIRED). */
  code?: string;
  /** Structured data that comes with `code` (never documents or secrets). */
  details?: ApiErrorDetails;
  constructor(message: string, status: number, code?: string, details?: ApiErrorDetails) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    if (code) this.code = code;
    if (details) this.details = details;
  }
}

export async function apiRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = localStorage.getItem("accessToken");
  if (!token) throw new Error("Please sign in to your GreenRide account.");
  const send = (t: string) =>
    fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: "include",
      headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  let response: Response;
  let refreshFailedTransiently = false;
  try {
    const tokenAtStart = token;
    response = await send(token);
    // Access tokens are short-lived: try one silent refresh + retry before ending the session.
    if (response.status === 401 && shouldAttemptSilentRefresh(path)) {
      const result = await refreshAccessToken({ apiBase: API_BASE_URL });
      // If another tab already rotated the tokens, our refresh is rejected: use its token.
      const decision = decideAfterRefresh(
        result,
        tokenAtStart,
        localStorage.getItem("accessToken"),
      );
      if (decision.action === "retry") response = await send(decision.token);
      else if (decision.action === "fail") refreshFailedTransiently = true;
    }
  } catch {
    throw new Error("Unable to connect. Please try again.");
  }

  // A temporary refresh problem (offline, 429, 5xx) must not sign the user out.
  if (refreshFailedTransiently)
    throw new Error("Couldn't refresh your session right now. Please try again.");

  if (response.status === 401) {
    clearSessionAndNotify();
    throw new Error("Your session has expired. Please sign in again.");
  }

  const result = await response.json().catch(() => null);
  if (response.status === 403 && result?.code === "MFA_ENROLLMENT_REQUIRED") {
    // S4: administrators must set up two-factor before anything else.
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/admin/login")) {
      window.location.assign("/admin/login?enrol=1");
    }
    throw new ApiRequestError("Set up two-factor authentication to continue.", 403);
  }
  if (!response.ok)
    throw new ApiRequestError(
      result?.message ||
        (response.status >= 500
          ? "Unable to process this ride. Please try again."
          : "Unable to process this request."),
      response.status,
      typeof result?.code === "string" ? result.code : undefined,
      result?.details && typeof result.details === "object" ? result.details : undefined,
    );
  return result.data;
}
export const rideStatusLabel = (status: string) =>
  ["upcoming", "scheduled"].includes(status)
    ? "Published"
    : status.charAt(0).toUpperCase() + status.slice(1);

export interface PassengerRide extends DriverRide {
  driverId: { _id: string; fullName: string; profileImage?: string };
  remainingSeats?: number;
  matchScore?: number;
  matchLabel?: string;
  pickupDistance?: number;
  destinationDistance?: number;
  matchReasons?: string[];
}
export interface SearchSuggestion {
  type: string;
  title: string;
  description: string;
  criteriaOverride: Record<string, any>;
}

export interface RideSearchResult {
  rides: PassengerRide[];
  total: number;
  page: number;
  pages: number;
  suggestions?: SearchSuggestion[];
}
export const campusDateTime = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));

export function rideRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  return apiRequest<T>("/rides" + path, method, body);
}
