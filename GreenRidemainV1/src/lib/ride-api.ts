import {
  refreshAccessToken,
  decideAfterRefresh,
  shouldAttemptSilentRefresh,
} from "./session-refresh";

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
const rawApiUrl = (envObj?.VITE_API_URL as string | undefined)?.replace(/\/+$/, "");
// Optional build-time override used by the packaged Android/iOS app, where a loopback
// VITE_API_URL can never reach the backend (see getDynamicApiBase below).
const nativeApiUrl = (envObj?.VITE_NATIVE_API_URL as string | undefined)?.replace(/\/+$/, "");

const LOOPBACK_API_URL = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i;

function getDynamicApiBase(): string {
  const isCapacitorNative =
    typeof window !== "undefined" &&
    ((window as any).Capacitor?.isNativePlatform?.() ||
      window.location.protocol === "capacitor:" ||
      window.location.protocol === "content:");

  // Inside the native shell `localhost` is the phone itself, so a loopback URL baked at
  // build time would send every request to the device instead of the API host.
  if (rawApiUrl && !(isCapacitorNative && LOOPBACK_API_URL.test(rawApiUrl))) return rawApiUrl;

  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    // When loaded via localhost (e.g. local browser or USB reverse proxy on physical device)
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://localhost:5000/api";
    }
    // When loaded on mobile via Wi-Fi IP or emulator host (e.g. 192.168.x.x, 10.0.2.2)
    if (host && !host.includes("vercel.app")) {
      return `http://${host}:5000/api`;
    }
    if (isCapacitorNative) {
      return nativeApiUrl || "https://greenride-ai.onrender.com/api";
    }
  }

  return "http://localhost:5000/api";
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

export function clearSessionAndNotify() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("token");
  localStorage.removeItem("authToken");
  localStorage.removeItem("user");
  localStorage.removeItem("userRole");
  window.dispatchEvent(new Event("greenride-session-expired"));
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

export class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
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
