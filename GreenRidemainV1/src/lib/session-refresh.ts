export interface RefreshStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RefreshOptions {
  apiBase: string;
  fetchImpl?: typeof fetch;
  storage?: RefreshStorage;
}

/**
 * ok: new access token obtained. invalid: the server rejected the refresh token (401/403), so the
 * session is really over. transient: network error, 429, 5xx or a malformed reply; the session may
 * still be fine, so callers must not clear it.
 */
export type RefreshResult =
  { status: "ok"; accessToken: string } | { status: "invalid" } | { status: "transient" };

export type RefreshDecision =
  { action: "retry"; token: string } | { action: "fail" } | { action: "clear" };

/**
 * Auth-flow endpoints answer 401 for wrong credentials or codes, not for an expired access token,
 * so a silent refresh there would be wrong. Every other path — including signed-in /auth/me and
 * /auth/settings — must refresh once before the session is treated as over.
 */
const AUTH_FLOW_PATH =
  /^\/auth\/(login|logout|register|refresh-token|verify-otp|resend-otp|forgot-password|reset-password|mfa\/verify)(\/|\?|$)/;

export function shouldAttemptSilentRefresh(path: string): boolean {
  return !AUTH_FLOW_PATH.test(path);
}

/**
 * Pure decision after a refresh attempt. `tokenAtStart` is the access token the failed request used;
 * `tokenNow` is what localStorage holds now. If another tab already rotated the tokens (our refresh
 * token was then rejected), use its access token instead of wiping the shared session.
 */
export function decideAfterRefresh(
  result: RefreshResult,
  tokenAtStart: string | null,
  tokenNow: string | null,
): RefreshDecision {
  if (result.status === "ok") return { action: "retry", token: result.accessToken };
  if (result.status === "transient") return { action: "fail" };
  if (tokenNow && tokenNow !== tokenAtStart) return { action: "retry", token: tokenNow };
  return { action: "clear" };
}

let inFlight: Promise<RefreshResult> | null = null;

/**
 * Exchange the stored refresh token for a new access token.
 * Single-flight: concurrent callers share one network request (the backend rotates refresh
 * tokens, so a second parallel call would be rejected and log the user out).
 */
export function refreshAccessToken(opts: RefreshOptions): Promise<RefreshResult> {
  if (inFlight) return inFlight;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const storage = opts.storage ?? localStorage;

  inFlight = (async (): Promise<RefreshResult> => {
    try {
      const response = await fetchImpl(`${opts.apiBase}/auth/refresh-token`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: storage.getItem("refreshToken") }),
      });
      if (response.status === 401 || response.status === 403) return { status: "invalid" };
      if (!response.ok) return { status: "transient" };
      const result = await response.json().catch(() => null);
      const accessToken = result?.data?.accessToken;
      if (!accessToken) return { status: "transient" };
      storage.setItem("accessToken", accessToken);
      if (result.data.refreshToken) storage.setItem("refreshToken", result.data.refreshToken);
      return { status: "ok", accessToken: accessToken as string };
    } catch {
      return { status: "transient" };
    }
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
