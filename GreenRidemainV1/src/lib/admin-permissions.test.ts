import { test } from "node:test";
import assert from "node:assert/strict";
import { can, canCorrectUserName, CAPABILITY_ROLES } from "./admin-permissions.ts";

// The admin menu and action buttons use this map; it must match the server's checks
// (requireAdminRole on each route) so nobody is shown an action the server refuses.
test("menu/action capabilities mirror the server's role checks", () => {
  assert.deepEqual(CAPABILITY_ROLES["heatmap.read"], ["system_admin", "safety_operator"]);
  assert.deepEqual(CAPABILITY_ROLES["roster.import"], ["system_admin"]);
  assert.deepEqual(CAPABILITY_ROLES["users.mfaReset"], ["system_admin"]);
  assert.deepEqual(CAPABILITY_ROLES["documents.view"], ["system_admin", "verification_reviewer"]);
  assert.deepEqual(CAPABILITY_ROLES["sos.manage"], ["system_admin", "safety_operator"]);
  // M5: the exceptions queue and campus-access decisions (server: ADMIN_CAPABILITIES.exceptionsRead / affiliationAssign).
  assert.deepEqual(CAPABILITY_ROLES["exceptions.read"], ["system_admin", "verification_reviewer"]);
  assert.deepEqual(CAPABILITY_ROLES["affiliation.assign"], [
    "system_admin",
    "verification_reviewer",
  ]);
});

test("a support operator is offered none of the restricted actions", () => {
  for (const c of [
    "heatmap.read",
    "roster.import",
    "users.mfaReset",
    "documents.view",
    "sos.manage",
    "students.verify",
    "exceptions.read",
    "affiliation.assign",
  ] as const) {
    assert.equal(can("support_operator", c), false, c);
  }
  assert.equal(can(undefined, "heatmap.read"), false);
});

// Review #19 (re-review): the server refuses a rename of your own account (400) and of any admin
// account unless you are a System Admin (403). The button is shown only when the server would allow it.
test("'Correct name' is offered only where the server allows the rename", () => {
  const driver = { isSelf: false, targetRole: "Driver" };
  const student = { isSelf: false, targetRole: "User" };
  const admin = { isSelf: false, targetRole: "Admin" };
  assert.equal(canCorrectUserName("verification_reviewer", driver), true);
  assert.equal(canCorrectUserName("verification_reviewer", student), true);
  assert.equal(
    canCorrectUserName("verification_reviewer", admin),
    false,
    "reviewer on an admin: server 403",
  );
  assert.equal(canCorrectUserName("system_admin", admin), true);
  assert.equal(
    canCorrectUserName("system_admin", { isSelf: true, targetRole: "Admin" }),
    false,
    "own name: server 400",
  );
  assert.equal(canCorrectUserName("support_operator", driver), false);
  assert.equal(canCorrectUserName("safety_operator", driver), false);
  assert.equal(canCorrectUserName(undefined, driver), false);
  assert.equal(
    canCorrectUserName("system_admin", { isSelf: false, targetRole: undefined }),
    false,
    "no target loaded",
  );
});
