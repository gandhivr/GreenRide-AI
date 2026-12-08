import { test } from "node:test";
import assert from "node:assert/strict";
import {
  refreshAccessToken,
  decideAfterRefresh,
  shouldAttemptSilentRefresh,
} from "./session-refresh.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}
const jsonRes = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

test("single-flight: concurrent callers share one request", async () => {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 10));
    return jsonRes(200, { data: { accessToken: "new-a", refreshToken: "new-r" } });
  }) as typeof fetch;
  const storage = memoryStorage({ refreshToken: "old-r" });
  const [a, b] = await Promise.all([
    refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage }),
    refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage }),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, { status: "ok", accessToken: "new-a" });
  assert.deepEqual(b, { status: "ok", accessToken: "new-a" });
});

test("success stores new tokens and sends the stored refresh token with credentials", async () => {
  let seen: { url: string; init: RequestInit } | undefined;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return jsonRes(200, { data: { accessToken: "A2", refreshToken: "R2" } });
  }) as unknown as typeof fetch;
  const storage = memoryStorage({ refreshToken: "R1" });
  const t = await refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage });
  assert.deepEqual(t, { status: "ok", accessToken: "A2" });
  assert.equal(storage.getItem("accessToken"), "A2");
  assert.equal(storage.getItem("refreshToken"), "R2");
  assert.equal(seen!.url, "http://x/api/auth/refresh-token");
  assert.equal(seen!.init.credentials, "include");
  assert.deepEqual(JSON.parse(seen!.init.body as string), { refreshToken: "R1" });
});

test("401 and 403 are classified invalid; storage untouched; a later call can retry", async () => {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    return calls === 1
      ? jsonRes(401, { message: "no" })
      : jsonRes(200, { data: { accessToken: "ok" } });
  }) as typeof fetch;
  const storage = memoryStorage({ refreshToken: "R1" });
  assert.deepEqual(await refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage }), {
    status: "invalid",
  });
  assert.equal(storage.getItem("accessToken"), null);
  assert.deepEqual(await refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage }), {
    status: "ok",
    accessToken: "ok",
  });
  const f403 = (async () => jsonRes(403, {})) as typeof fetch;
  assert.deepEqual(
    await refreshAccessToken({ apiBase: "http://x/api", fetchImpl: f403, storage }),
    { status: "invalid" },
  );
});

test("429, 5xx and network errors are transient (must not log the user out)", async () => {
  for (const status of [429, 500, 502, 503]) {
    const fetchImpl = (async () => jsonRes(status, {})) as typeof fetch;
    assert.deepEqual(
      await refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage: memoryStorage() }),
      { status: "transient" },
      String(status),
    );
  }
  const offline = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  assert.deepEqual(
    await refreshAccessToken({
      apiBase: "http://x/api",
      fetchImpl: offline,
      storage: memoryStorage(),
    }),
    { status: "transient" },
  );
});

test("200 without an access token is treated as transient, not a logout", async () => {
  const fetchImpl = (async () => jsonRes(200, { data: {} })) as typeof fetch;
  assert.deepEqual(
    await refreshAccessToken({ apiBase: "http://x/api", fetchImpl, storage: memoryStorage() }),
    { status: "transient" },
  );
});

test("decideAfterRefresh: ok retries with the new token", () => {
  assert.deepEqual(decideAfterRefresh({ status: "ok", accessToken: "N" }, "old", "N"), {
    action: "retry",
    token: "N",
  });
});

test("decideAfterRefresh: transient fails the request without clearing the session", () => {
  assert.deepEqual(decideAfterRefresh({ status: "transient" }, "old", "old"), { action: "fail" });
});

test("decideAfterRefresh: invalid + storage unchanged clears the session", () => {
  assert.deepEqual(decideAfterRefresh({ status: "invalid" }, "old", "old"), { action: "clear" });
  assert.deepEqual(decideAfterRefresh({ status: "invalid" }, "old", null), { action: "clear" });
});

test("decideAfterRefresh: invalid but another tab already refreshed -> retry with its token", () => {
  assert.deepEqual(decideAfterRefresh({ status: "invalid" }, "old", "tab2-new"), {
    action: "retry",
    token: "tab2-new",
  });
});

// Regression (N29): every role layout calls GET /auth/me; skipping the refresh for all /auth/*
// paths signed users out 15 minutes after their access token was issued.
test("shouldAttemptSilentRefresh: signed-in /auth endpoints refresh before ending the session", () => {
  for (const path of [
    "/auth/me",
    "/auth/settings",
    "/auth/sessions/revoke-others",
    "/rides/my",
    "/ride-requests/incoming",
  ]) {
    assert.equal(shouldAttemptSilentRefresh(path), true, path);
  }
});

test("shouldAttemptSilentRefresh: auth-flow endpoints never trigger a refresh", () => {
  for (const path of [
    "/auth/login",
    "/auth/logout",
    "/auth/register/student",
    "/auth/register/driver",
    "/auth/refresh-token",
    "/auth/verify-otp",
    "/auth/resend-otp",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/mfa/verify",
  ]) {
    assert.equal(shouldAttemptSilentRefresh(path), false, path);
  }
});
