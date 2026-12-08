#!/usr/bin/env node
/**
 * ESLint ratchet for CI (M9). The lint debt in this app is not zero and eslint.config.js may not be
 * changed without the owner (N25), so CI does not require a clean run. It fails when any rule's
 * problem count RISES above lint-baseline.json; a fall passes and suggests tightening the baseline.
 *
 * `prettier/prettier` is excluded: its count depends on whether the checkout has CRLF or LF line
 * endings (Windows vs the Linux runner), so it cannot be compared across machines.
 *
 * Usage (from GreenRidemainV1/):
 *   npm run lint:ratchet                       run ESLint (same flags as CI) and compare
 *   node scripts/lint-ratchet.mjs --run --write   run ESLint and rewrite lint-baseline.json
 *   node scripts/lint-ratchet.mjs <eslint.json> [lint-baseline.json] [--write]
 *       compare (or write) using an existing `eslint -f json` report
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_BASELINE = join(webRoot, "lint-baseline.json");
const ESLINT_ARGS = [".", "--ignore-pattern", "android/**", "-f", "json"];
export const EXCLUDED_RULES = ["prettier/prettier"];

/** Problems per rule; messages without a rule get a descriptive bucket. */
export function countByRule(report) {
  const counts = {};
  for (const file of report) {
    for (const message of file.messages ?? []) {
      let key = message.ruleId;
      if (!key) {
        if (message.fatal) key = "(parse-error)";
        else if (/^Unused eslint-disable directive/.test(message.message ?? ""))
          key = "(unused-eslint-disable)";
        else key = "(no-rule)";
      }
      if (EXCLUDED_RULES.includes(key)) continue;
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

/** Rules whose count rose (failures) and rules that fell (baseline can be tightened). */
export function compareCounts(current, baselineRules) {
  const rises = [];
  const falls = [];
  const rules = new Set([...Object.keys(current), ...Object.keys(baselineRules)]);
  for (const rule of [...rules].sort()) {
    if (EXCLUDED_RULES.includes(rule)) continue;
    const now = current[rule] ?? 0;
    const allowed = baselineRules[rule] ?? 0;
    if (now > allowed) rises.push({ rule, now, allowed });
    else if (now < allowed) falls.push({ rule, now, allowed });
  }
  return { rises, falls };
}

function runEslint() {
  const dir = mkdtempSync(join(tmpdir(), "greenride-eslint-"));
  const out = join(dir, "eslint.json");
  try {
    const eslintBin = join(webRoot, "node_modules", "eslint", "bin", "eslint.js");
    console.log(`[lint-ratchet] eslint ${ESLINT_ARGS.join(" ")}`);
    const result = spawnSync(process.execPath, [eslintBin, ...ESLINT_ARGS, "-o", out], {
      cwd: webRoot,
      stdio: ["ignore", "inherit", "inherit"],
    });
    if (result.error) throw result.error;
    // 0 = clean, 1 = problems found (expected while there is lint debt), 2+ = ESLint itself failed.
    if (result.status !== 0 && result.status !== 1) {
      throw new Error(`ESLint failed to run (exit ${result.status})`);
    }
    return JSON.parse(readFileSync(out, "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function main() {
  const argv = process.argv.slice(2);
  const write = argv.includes("--write");
  const runMode = argv.includes("--run");
  const positional = argv.filter((a) => !a.startsWith("--"));
  const unknown = argv.filter((a) => a.startsWith("--") && a !== "--write" && a !== "--run");
  if (unknown.length || (!runMode && positional.length === 0)) {
    console.error(
      "usage: lint-ratchet.mjs --run [--write] | <eslint.json> [lint-baseline.json] [--write]",
    );
    process.exit(2);
  }

  const report = runMode ? runEslint() : JSON.parse(readFileSync(resolve(positional[0]), "utf8"));
  const baselinePath = resolve(
    runMode ? (positional[0] ?? DEFAULT_BASELINE) : (positional[1] ?? DEFAULT_BASELINE),
  );
  const current = countByRule(report);

  if (write) {
    const baseline = {
      about:
        "ESLint problem counts per rule that CI may not exceed (scripts/lint-ratchet.mjs). " +
        "Lower a number when the debt falls; never raise one to make CI pass.",
      command: `eslint ${ESLINT_ARGS.map((a) => (a.includes("*") ? `"${a}"` : a)).join(" ")}`,
      excludedRules: EXCLUDED_RULES,
      filesLinted: report.length,
      generatedAt: new Date().toISOString(),
      rules: current,
    };
    writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
    console.log(
      `[lint-ratchet] wrote ${baselinePath} (${Object.keys(current).length} rules, ${report.length} files)`,
    );
    return;
  }

  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  const { rises, falls } = compareCounts(current, baseline.rules ?? {});
  for (const [rule, now] of Object.entries(current)) {
    const allowed = baseline.rules?.[rule] ?? 0;
    console.log(`  ${now > allowed ? "RISE" : "ok  "} ${rule}: ${now} (baseline ${allowed})`);
  }
  for (const f of falls) {
    if (!(f.rule in current)) console.log(`  ok   ${f.rule}: 0 (baseline ${f.allowed})`);
  }
  if (falls.length) {
    console.log(
      `[lint-ratchet] ${falls.length} rule(s) below baseline: run \`node scripts/lint-ratchet.mjs --run --write\` to tighten it.`,
    );
  }
  if (rises.length) {
    console.error(
      `[lint-ratchet] FAILED: ${rises.map((r) => `${r.rule} ${r.allowed} -> ${r.now}`).join(", ")}. ` +
        "Fix the new problems; do not raise the baseline.",
    );
    process.exit(1);
  }
  console.log(
    `[lint-ratchet] passed (${report.length} files; ${EXCLUDED_RULES.join(", ")} excluded)`,
  );
}

main();
