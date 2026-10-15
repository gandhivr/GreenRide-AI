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

function handle401(res: Response) {
  if (res.status === 401) {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('token');
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('userRole');
    window.dispatchEvent(new Event('greenride-session-expired'));
  }
}

/**
 * Passenger: Request / Regenerate 6-digit Boarding OTP Credential
 */
export async function getBoardingCredential(bookingId: string, force = false) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/boarding-credential`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ force }),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to retrieve boarding code');
  return data.data as { otp: string; expiresAt: string };
}

export async function verifyBoardingCode(bookingId: string, otp: string) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/verify-boarding`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ otp }),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Boarding code verification failed');
  return data.data;
}

export async function startRide(rideId: string) {
  const res = await fetch(`${API_BASE_URL}/rides/${rideId}/start`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to start ride');
  return data.data;
}

export async function completeRide(rideId: string) {
  const res = await fetch(`${API_BASE_URL}/rides/${rideId}/complete`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to complete ride');
  return data.data;
}

export async function cancelBooking(bookingId: string, reason?: string) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/cancel`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ reason }),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to cancel booking');
  return data.data;
}

export async function cancelRide(rideId: string, reason?: string) {
  const res = await fetch(`${API_BASE_URL}/rides/${rideId}/cancel`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({ reason }),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to cancel ride');
  return data.data;
}

export async function submitRideRating(bookingId: string, rating: number, comment?: string, tags?: string[]) {
  const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/rating`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ rating, comment, tags }),
  });
  handle401(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Failed to submit rating');
  return data.data;
}

export async function getMyGreenPoints() {
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  if (!token) return { totalPoints: 0, currentBalance: 0 };
  const res = await fetch(`${API_BASE_URL}/green-points/my`, {
    headers: getAuthHeaders(),
  });
  handle401(res);
  if (!res.ok) return { totalPoints: 0, currentBalance: 0 };
  const data = await res.json().catch(() => ({}));
  return data.data;
}

export async function getMyCarbonSavings() {
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  if (!token) return { totalCarbonSaved: 0 };
  const res = await fetch(`${API_BASE_URL}/carbon-savings/my`, {
    headers: getAuthHeaders(),
  });
  handle401(res);
  if (!res.ok) return { totalCarbonSaved: 0 };
  const data = await res.json().catch(() => ({}));
  return data.data;
}
