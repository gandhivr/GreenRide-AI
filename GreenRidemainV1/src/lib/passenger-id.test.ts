import { test } from "node:test";
import assert from "node:assert/strict";
import { passengerIdLabel } from "./passenger-id.ts";

test("only a roster match or a reviewer approval reads as ID verified", () => {
  assert.deepEqual(passengerIdLabel("roster_verified"), { text: "ID verified", verified: true });
  assert.deepEqual(passengerIdLabel("admin_verified"), { text: "ID verified", verified: true });
  for (const s of ["pending", "rejected", "none", undefined, null, "anything"]) {
    assert.deepEqual(
      passengerIdLabel(s as string),
      { text: "LJ email only", verified: false },
      String(s),
    );
  }
});
