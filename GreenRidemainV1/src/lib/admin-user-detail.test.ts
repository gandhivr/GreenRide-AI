import { test } from "node:test";
import assert from "node:assert/strict";
import { nameEditFor, sosSectionState } from "./admin-user-detail.ts";

// Review #15 (re-review): Support Operators and Verification Reviewers get the SOS count but no
// entries. The section must never say "No SOS alerts" while the count is above zero.
test("SOS section: list, none, or hidden for this role", () => {
  assert.equal(sosSectionState({ count: 2, entries: 0 }), "hidden");
  assert.equal(sosSectionState({ count: 0, entries: 0 }), "none");
  assert.equal(sosSectionState({ count: 2, entries: 2 }), "list");
  assert.equal(sosSectionState({ count: 9, entries: 5 }), "list", "the newest 5 of 9");
});

// Review #19 (re-review): the sheet stays mounted while the selected user changes. An editor
// opened for one user must never be shown, or saved, for another.
test("name editor belongs only to the user it was opened for", () => {
  const edit = { userId: "user-a", name: "Ravi K Patel", reason: "Matches the ID card" };
  assert.deepEqual(nameEditFor(edit, "user-a"), edit);
  assert.equal(nameEditFor(edit, "user-b"), null, "another user: no editor, nothing to save");
  assert.equal(nameEditFor(edit, null), null, "sheet closed");
  assert.equal(nameEditFor(null, "user-a"), null);
});
