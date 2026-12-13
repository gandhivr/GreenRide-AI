import { test } from "node:test";
import assert from "node:assert/strict";
import { isRoutinePaused } from "./commute-routine.ts";

// N52: GET /commute/profile returns the routine as `template.status` ("ACTIVE" | "PAUSED" | "CANCELLED").
test("a routine the API reports as PAUSED is paused, so the page offers Resume", () => {
  assert.equal(isRoutinePaused({ status: "PAUSED" }), true);
});

test("an active routine, or no routine, is not paused", () => {
  assert.equal(isRoutinePaused({ status: "ACTIVE" }), false);
  assert.equal(isRoutinePaused(null), false);
  assert.equal(isRoutinePaused(undefined), false);
});

test("the old field the page read (templateStatus) is not what the API sends", () => {
  assert.equal(isRoutinePaused({ templateStatus: "paused" } as never), false);
});
