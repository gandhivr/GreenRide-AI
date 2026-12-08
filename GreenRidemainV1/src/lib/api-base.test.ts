import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveApiBase } from "./api-base.ts";

const DEMO_API = "http://localhost:5055/api";
const RENDER_API = "https://greenride-ai.onrender.com/api";

test("(a) native shell on the adb-reversed dev server keeps the loopback demo API", () => {
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: true, pageHost: "localhost" }),
    DEMO_API,
  );
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: true, pageHost: "127.0.0.1" }),
    DEMO_API,
  );
});

test("(b) a phone browser on the LAN talks to the laptop, not to itself", () => {
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: false, pageHost: "192.168.1.20" }),
    "http://192.168.1.20:5055/api",
  );
});

test("(c) native shell loaded from a LAN dev server keeps the demo API port", () => {
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: true, pageHost: "192.168.1.20" }),
    "http://192.168.1.20:5055/api",
  );
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: true, pageHost: "10.0.2.2" }),
    "http://10.0.2.2:5055/api",
  );
  assert.equal(
    resolveApiBase({
      rawApiUrl: "http://127.0.0.1:5055/api",
      isNative: false,
      pageHost: "172.20.4.9",
    }),
    "http://172.20.4.9:5055/api",
  );
});

test("(d) bundled native app with VITE_NATIVE_API_URL uses that URL", () => {
  assert.equal(
    resolveApiBase({
      rawApiUrl: DEMO_API,
      nativeApiUrl: "https://api.example.org/api/",
      isNative: true,
      pageHost: "localhost",
    }),
    "https://api.example.org/api",
  );
});

test("(e) production pages keep their https API URL unchanged", () => {
  for (const isNative of [false, true]) {
    assert.equal(
      resolveApiBase({
        rawApiUrl: `${RENDER_API}/`,
        isNative,
        pageHost: "greenride-ai.vercel.app",
      }),
      RENDER_API,
    );
  }
  // Server-side render (no window) with a configured URL.
  assert.equal(resolveApiBase({ rawApiUrl: RENDER_API, isNative: false }), RENDER_API);
});

test("today's fallbacks are unchanged when VITE_API_URL is unset", () => {
  assert.equal(
    resolveApiBase({ isNative: false, pageHost: "localhost" }),
    "http://localhost:5000/api",
  );
  assert.equal(
    resolveApiBase({ isNative: false, pageHost: "192.168.1.20" }),
    "http://192.168.1.20:5000/api",
  );
  assert.equal(resolveApiBase({ isNative: true, pageHost: "greenride-ai.vercel.app" }), RENDER_API);
  assert.equal(
    resolveApiBase({
      isNative: true,
      pageHost: "greenride-ai.vercel.app",
      nativeApiUrl: "https://api.example.org/api",
    }),
    "https://api.example.org/api",
  );
  assert.equal(resolveApiBase({ isNative: false }), "http://localhost:5000/api");
});

test("a loopback URL is never rewritten onto a public page host", () => {
  // Desktop browser on some public host with a loopback build: unchanged from today.
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: false, pageHost: "example.com" }),
    DEMO_API,
  );
  // Not a private range: 172.32.x and 192.169.x stay on the old fallback rules.
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: false, pageHost: "172.32.0.1" }),
    DEMO_API,
  );
  assert.equal(
    resolveApiBase({ rawApiUrl: DEMO_API, isNative: false, pageHost: "192.169.1.1" }),
    DEMO_API,
  );
});
