import { API_BASE_URL } from '../ride-api';
import { authFetch } from '../auth-fetch';

/**
 * Passenger: Request / Regenerate 6-digit Boarding OTP Credential
 */
export async function getBoardingCredential(bookingId: string, force = false) {
  const res = await authFetch(`${API_BASE_URL}/bookings/${bookingId}/boarding-credential`, {
    method: 'POST',
    body: JSON.stringify({ force }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to retrieve boarding code');
  return data.data as { otp: string; expiresAt: string };
}

export async function verifyBoardingCode(bookingId: string, otp: string) {
  const res = await authFetch(`${API_BASE_URL}/bookings/${bookingId}/verify-boarding`, {
    method: 'POST',
    body: JSON.stringify({ otp }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Boarding code verification failed');
  return data.data;
}

export async function startRide(rideId: string) {
  const res = await authFetch(`${API_BASE_URL}/rides/${rideId}/start`, {
    method: 'PATCH',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to start ride');
  return data.data;
}

export async function completeRide(rideId: string) {
  const res = await authFetch(`${API_BASE_URL}/rides/${rideId}/complete`, {
    method: 'PATCH',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to complete ride');
  return data.data;
}

export async function cancelBooking(bookingId: string, reason?: string) {
  const res = await authFetch(`${API_BASE_URL}/bookings/${bookingId}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to cancel booking');
  return data.data;
}

export async function cancelRide(rideId: string, reason?: string) {
  const res = await authFetch(`${API_BASE_URL}/rides/${rideId}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to cancel ride');
  return data.data;
}

export async function submitRideRating(bookingId: string, rating: number, comment?: string, tags?: string[]) {
  const res = await authFetch(`${API_BASE_URL}/bookings/${bookingId}/rating`, {
    method: 'POST',
    body: JSON.stringify({ rating, comment, tags }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to submit rating');
  return data.data;
}

export async function getMyGreenPoints() {
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  if (!token) return { totalPoints: 0, currentBalance: 0 };
  const res = await authFetch(`${API_BASE_URL}/green-points/my`, {
  });
  if (!res.ok) return { totalPoints: 0, currentBalance: 0 };
  const data = await res.json().catch(() => ({}));
  return data.data;
}

export async function getMyCarbonSavings() {
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  if (!token) return { totalCarbonSaved: 0 };
  const res = await authFetch(`${API_BASE_URL}/carbon-savings/my`, {
  });
  if (!res.ok) return { totalCarbonSaved: 0 };
  const data = await res.json().catch(() => ({}));
  return data.data;
}
