export interface RideVehicle {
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
  departureTime: string;
  availableSeats: number;
  bookedSeats: number;
  vehicleId: RideVehicle | null;
  rideStatus: string;
  pricePerSeat: number;
  allowLuggage: boolean;
  helmetAvailable: boolean;
}

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "");
export const API_BASE_URL: string =
  rawApiUrl ||
  (import.meta.env.PROD ? "/api" : "http://localhost:5000/api");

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

export async function apiRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = localStorage.getItem("accessToken");
  if (!token) throw new Error("Please sign in to your GreenRide account.");
  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        method,
        credentials: "include",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      },
    );
  } catch {
    throw new Error("Unable to connect. Please try again.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      response.status >= 500
        ? "Unable to process this ride. Please try again."
        : result?.message || "Unable to process this ride.",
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
export interface RideSearchResult {
  rides: PassengerRide[];
  total: number;
  page: number;
  pages: number;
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
