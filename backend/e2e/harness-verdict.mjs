/**
 * Shared pass/publish rules for the browser harnesses (review #44).
 *
 * A Playwright wait that times out throws straight past the recorded checks, so "every recorded
 * check passed" is not enough: a run passes only when its scenario reached the end (`completed`)
 * AND every recorded check passed. Committed evidence is replaced only by such a run.
 */
import fs from 'fs';

/** m2/m3/m4: one scenario with recorded checks. */
export function scenarioPassed({ completed, results }) {
  return completed === true && Array.isArray(results) && results.length > 0 && results.every((r) => r && r.ok === true);
}

/** m1: every requested run ran to the end and passed. */
export function runsPassed({ completed, expectedRuns, results }) {
  return (
    completed === true &&
    Number.isInteger(expectedRuns) &&
    expectedRuns > 0 &&
    Array.isArray(results) &&
    results.length === expectedRuns &&
    results.every((r) => r && r.result === 'PASS')
  );
}

/** A run is written to a temp folder; committed evidence is replaced only by a passing run. */
export function publishEvidence({ passed, out, trackedOut, explicitOut }) {
  if (explicitOut) return;
  if (passed === true) {
    fs.mkdirSync(trackedOut, { recursive: true });
    fs.cpSync(out, trackedOut, { recursive: true });
    console.log(`evidence updated: ${trackedOut}`);
  } else {
    console.log(`FAILED run kept in ${out}; committed evidence in ${trackedOut} left untouched`);
  }
}

/**
 * Wait until React has hydrated the element (it carries React's props), so typed values are not
 * reset by hydration. In the dev server hydration finishes 2-4 s after the load event on this
 * machine, after Playwright's networkidle; typing earlier was silently wiped (3 Dec re-run).
 */
export async function waitForHydration(page, selector = 'input[type=email]', timeout = 30_000) {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps'));
    },
    selector,
    { timeout },
  );
}
