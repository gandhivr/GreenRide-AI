#!/usr/bin/env node
/**
 * Serve the LOCAL DEMO build made by `npm run demo:build` on http://localhost:8085.
 * Refuses to start if `.output` holds any other build (for example a Cloudflare deploy build).
 *
 * Usage (from GreenRidemainV1/): npm run demo:serve      (Ctrl+C to stop)
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const marker = join(webRoot, ".output", "greenride-demo-build.json");
const entry = join(webRoot, ".output", "server", "index.mjs");

if (!existsSync(marker) || !existsSync(entry)) {
  console.error(
    "[demo:serve] No demo build found. Run `npm run demo:build` first (takes about 30 s).",
  );
  process.exit(1);
}
const info = JSON.parse(readFileSync(marker, "utf8"));
process.env.PORT = process.env.PORT || "8085";
console.log(
  `[demo:serve] demo build of commit ${info.commit} (built ${info.builtAt}) on http://localhost:${process.env.PORT}`,
);
await import(pathToFileURL(entry).href);
