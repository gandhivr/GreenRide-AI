import { API_BASE_URL } from '../ride-api';

/**
 * Fetch authentication headers from localStorage
 */
function getAuthHeaders(): Record<string, string> {
  const token =
    localStorage.getItem('accessToken') ||
    localStorage.getItem('token') ||
    localStorage.getItem('authToken');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Passenger: Request / Regenerate 6-digit Boarding OTP Credential
 */
export async function getBoardingCredential(bookingId: string) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/boarding-credential`, {
    method: 'POST',
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to retrieve boarding code');
  return data.data as { otp: string; expiresAt: string };
}

/**
 * Driver: Verify Passenger Boarding OTP
 */
export async function verifyBoardingCode(bookingId: string, otp: string) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/verify-boarding`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ otp }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Boarding code verification failed');
  return data.data;
}

/**
 * Driver: Start Ride
 */
export async function startRide(rideId: string) {
  const res = await fetch(`${API_BASE_URL}/rides/${rideId}/start`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to start ride');
  return data.data;
}

/**
 * Driver: Complete Ride
 */
export async function completeRide(rideId: string) {
  const res = await fetch(`${API_BASE_URL}/rides/${rideId}/complete`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to complete ride');
  return data.data;
}

/**
 * Passenger: Cancel Confirmed Booking
 */
export async function cancelBooking(bookingId: string, reason?: string) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/cancel`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to cancel booking');
  return data.data;
}

/**
 * Driver: Cancel Ride
 */
export async function cancelRide(rideId: string, reason?: string) {
  const res = await fetch(`${API_BASE_URL}/rides/${rideId}/cancel`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to cancel ride');
  return data.data;
}

/**
 * Passenger: Submit Rating & Review
 */
export async function submitRideRating(bookingId: string, rating: number, comment?: string, tags?: string[]) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/rating`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ rating, comment, tags }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to submit rating');
  return data.data;
}

/**
 * Authenticated User: Get My Green Points
 */
export async function getMyGreenPoints() {
  const res = await fetch(`${API_BASE_URL}/green-points/my`, {
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load Green Points');
  return data.data;
}

/**
 * Authenticated User: Get My Carbon Savings
 */
export async function getMyCarbonSavings() {
  const res = await fetch(`${API_BASE_URL}/carbon-savings/my`, {
    headers: getAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to load Carbon Savings');
  return data.data;
}
