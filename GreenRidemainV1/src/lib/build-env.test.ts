import { test } from "node:test";
import assert from "node:assert/strict";
import { assertProductionApiUrl } from "./build-env.ts";

const build = { command: "build", mode: "production" } as const;

test("a production build without VITE_API_URL is refused", () => {
  assert.throws(() => assertProductionApiUrl({ ...build }), /VITE_API_URL/);
  assert.throws(() => assertProductionApiUrl({ ...build, VITE_API_URL: "" }), /VITE_API_URL/);
  assert.throws(() => assertProductionApiUrl({ ...build, VITE_API_URL: "   " }), /VITE_API_URL/);
});

test("a production build with a loopback VITE_API_URL is refused", () => {
  for (const url of [
    "https://localhost:5055/api",
    "https://127.0.0.1/api",
    "https://[::1]:5000/api",
    "http://localhost:5000/api",
  ]) {
    assert.throws(
      () => assertProductionApiUrl({ ...build, VITE_API_URL: url }),
      /VITE_API_URL/,
      url,
    );
  }
});

test("a production build with a plain-http or malformed VITE_API_URL is refused", () => {
  assert.throws(
    () => assertProductionApiUrl({ ...build, VITE_API_URL: "http://api.example.org/api" }),
    /https/,
  );
  assert.throws(
    () => assertProductionApiUrl({ ...build, VITE_API_URL: "api.example.org" }),
    /VITE_API_URL/,
  );
});

test("a production build with an https API URL passes", () => {
  assert.doesNotThrow(() =>
    assertProductionApiUrl({ ...build, VITE_API_URL: "https://greenride-ai.onrender.com/api" }),
  );
  assert.doesNotThrow(() =>
    assertProductionApiUrl({ ...build, VITE_API_URL: "https://ci.invalid/api" }),
  );
});

test("dev servers, previews and non-production builds never throw", () => {
  for (const VITE_API_URL of [undefined, "", "http://localhost:5055/api"]) {
    assert.doesNotThrow(() =>
      assertProductionApiUrl({ command: "serve", mode: "development", VITE_API_URL }),
    );
    assert.doesNotThrow(() =>
      assertProductionApiUrl({ command: "serve", mode: "production", VITE_API_URL }),
    );
    assert.doesNotThrow(() =>
      assertProductionApiUrl({ command: "build", mode: "development", VITE_API_URL }),
    );
    assert.doesNotThrow(() =>
      assertProductionApiUrl({ command: "build", mode: "demo", VITE_API_URL }),
    );
  }
});
