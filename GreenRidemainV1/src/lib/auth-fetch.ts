import { API_BASE_URL, clearSessionAndNotify } from './ride-api';
import { refreshAccessToken, decideAfterRefresh } from './session-refresh';

function currentToken(): string | null {
  return (
    localStorage.getItem('accessToken') ||
    localStorage.getItem('token') ||
    localStorage.getItem('authToken')
  );
}

function withAuth(init: RequestInit, token: string | null): RequestInit {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body !== undefined && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return { credentials: 'include', ...init, headers };
}

/**
 * fetch to the GreenRide backend with the bearer token. On a 401 it silently refreshes once and
 * retries, so the 15-minute access-token lifetime doesn't end the session. Only a definitive
 * refresh rejection (and no newer token from another tab) clears the session; network/429/5xx
 * refresh problems return the original 401 response untouched.
 */
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const tokenAtStart = currentToken();
  const res = await fetch(url, withAuth(init, tokenAtStart));
  if (res.status !== 401) return res;

  const result = await refreshAccessToken({ apiBase: API_BASE_URL });
  const decision = decideAfterRefresh(result, tokenAtStart, localStorage.getItem('accessToken'));
  if (decision.action === 'retry') {
    const retried = await fetch(url, withAuth(init, decision.token));
    if (retried.status === 401) clearSessionAndNotify();
    return retried;
  }
  if (decision.action === 'clear') clearSessionAndNotify();
  return res;
}
