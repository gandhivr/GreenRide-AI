import { test } from "node:test";
import assert from "node:assert/strict";
import { can, CAPABILITY_ROLES } from "./admin-permissions.ts";

// The admin menu and action buttons use this map; it must match the server's checks
// (requireAdminRole on each route) so nobody is shown an action the server refuses.
test("menu/action capabilities mirror the server's role checks", () => {
  assert.deepEqual(CAPABILITY_ROLES["heatmap.read"], ["system_admin", "safety_operator"]);
  assert.deepEqual(CAPABILITY_ROLES["roster.import"], ["system_admin"]);
  assert.deepEqual(CAPABILITY_ROLES["users.mfaReset"], ["system_admin"]);
  assert.deepEqual(CAPABILITY_ROLES["documents.view"], ["system_admin", "verification_reviewer"]);
  assert.deepEqual(CAPABILITY_ROLES["sos.manage"], ["system_admin", "safety_operator"]);
});

test("a support operator is offered none of the restricted actions", () => {
  for (const c of [
    "heatmap.read",
    "roster.import",
    "users.mfaReset",
    "documents.view",
    "sos.manage",
    "students.verify",
  ] as const) {
    assert.equal(can("support_operator", c), false, c);
  }
  assert.equal(can(undefined, "heatmap.read"), false);
});
