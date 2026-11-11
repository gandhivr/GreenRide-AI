import { apiRequest } from '../ride-api';

export interface UpdateLocationPayload {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  heading?: number;
  speed?: number;
  clientTimestamp?: number;
}

export interface TrackingLocationData {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  heading?: number;
  speed?: number;
  capturedAt?: string;
  updatedAt?: string;
}

export interface RideTrackingStatus {
  driver?: {
    _id: string;
    fullName: string;
    phone?: string;
    profileImage?: string;
  };
  vehicle?: {
    company?: string;
    model?: string;
    type?: string;
    registrationNumber?: string;
  };
  route?: {source:{address:string;location:{coordinates:[number,number]}};destination:{address:string;location:{coordinates:[number,number]}};departureTime:string};
  rideId: string;
  rideStatus: string;
  trackingActive: boolean;
  location: TrackingLocationData | null;
  isStale: boolean;
  secondsSinceUpdate?: number;
  message?: string;
}

export async function updateDriverLocation(rideId: string, payload: UpdateLocationPayload) {
  return apiRequest<{
    rideId: string;
    currentLocation: any;
    locationCapturedAt: string;
    locationUpdatedAt: string;
    locationSequence: number;
    ignoredStaleSample: boolean;
  }>(`/rides/${rideId}/location`, 'PATCH', payload);
}

export async function getRideTracking(rideId: string): Promise<RideTrackingStatus> {
  return apiRequest<RideTrackingStatus>(`/rides/${rideId}/location`, 'GET');
}
