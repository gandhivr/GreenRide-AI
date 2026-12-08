import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveServer } from "../../capacitor.config.ts";

const VERCEL = "https://greenride-ai.vercel.app";
const REFUSAL = /CAP_SERVER_URL must be a loopback, emulator or private-LAN URL/;

test("unset CAP_SERVER_URL keeps the deployed https site", () => {
  for (const env of [{}, { CAP_SERVER_URL: "" }, { CAP_SERVER_URL: "  " }]) {
    const server = resolveServer(env);
    assert.equal(server.url, VERCEL);
    assert.equal(server.cleartext, false);
    assert.equal(server.androidScheme, "https");
  }
});

test("loopback, emulator and private-LAN dev servers are accepted", () => {
  for (const url of [
    "http://localhost:8085",
    "http://127.0.0.1:8085",
    "http://10.0.2.2:8085",
    "http://192.168.1.20:8085",
    "http://10.12.0.7:8085",
    "http://172.16.4.2:8085",
    "http://172.31.255.254:8085",
    "https://192.168.1.20:8443",
  ]) {
    const server = resolveServer({ CAP_SERVER_URL: url });
    assert.equal(server.url, url, url);
    assert.equal(server.cleartext, false, url);
  }
  // A trailing slash is tolerated and normalised.
  assert.equal(
    resolveServer({ CAP_SERVER_URL: "http://localhost:8085/" }).url,
    "http://localhost:8085",
  );
});

test("public hosts, missing ports and other schemes are refused", () => {
  for (const url of [
    "http://203.0.113.5:8085",
    "https://evil.example",
    "https://evil.example:443",
    "http://localhost",
    "http://192.168.1.20",
    "http://172.32.0.1:8085",
    "http://192.169.1.1:8085",
    "http://localhost.evil.example:8085",
    "ftp://localhost:8085",
    "localhost:8085",
    "http://user:pass@localhost:8085",
    "http://localhost:8085/some/path",
  ]) {
    assert.throws(() => resolveServer({ CAP_SERVER_URL: url }), REFUSAL, url);
  }
});

test("cleartext is never switched on, whatever the URL", () => {
  for (const env of [
    {},
    { CAP_SERVER_URL: "http://localhost:8085" },
    { CAP_SERVER_URL: "http://192.168.1.20:8085" },
  ]) {
    assert.equal(resolveServer(env).cleartext, false);
  }
});
