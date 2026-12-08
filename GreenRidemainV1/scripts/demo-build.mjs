#!/usr/bin/env node
/**
 * Build the web app for the LOCAL DEMO as a production bundle that runs on plain Node.js.
 *
 * Why: the development server (`npm run dev`) compiles pages on demand, so a page appears before its
 * form is live and early typing can be cleared. A production bundle is ready almost at once.
 *
 * - `--mode demo` reads `.env.demo` (API = the local demo stack on http://localhost:5055/api).
 * - NITRO_PRESET=node-server builds a Node server instead of the Cloudflare default used for deploys,
 *   so it runs with `npm run demo:serve` and needs nothing else installed.
 * - Writes `.output/greenride-demo-build.json` so `demo:serve` can refuse any other build.
 *
 * Usage (from GreenRidemainV1/): npm run demo:build
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const started = Date.now();
// Run Vite's own CLI with this Node (no shell, so nothing is re-parsed).
const viteCli = join(webRoot, "node_modules", "vite", "bin", "vite.js");
const result = spawnSync(process.execPath, [viteCli, "build", "--mode", "demo"], {
  cwd: webRoot,
  stdio: "inherit",
  env: { ...process.env, NITRO_PRESET: "node-server" },
});
if (result.status !== 0) {
  console.error("[demo:build] the build failed; see the output above.");
  process.exit(result.status ?? 1);
}
const git = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: webRoot, encoding: "utf8" });
writeFileSync(
  join(webRoot, ".output", "greenride-demo-build.json"),
  JSON.stringify(
    {
      purpose: "local demo only (synthetic accounts, API http://localhost:5055/api)",
      mode: "demo",
      preset: "node-server",
      commit: (git.stdout || "unknown").trim(),
      builtAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log(
  `[demo:build] done in ${Math.round((Date.now() - started) / 1000)} s. Start it with: npm run demo:serve`,
);
