import { test } from "node:test";
import assert from "node:assert/strict";
import { studentDecisionRequest } from "./student-review.ts";

// Review #33: a reviewer's Accept/Reject names the submission they opened (its notification id),
// so a stale queue item or an older dialog cannot decide a newer card the reviewer never saw.

test("the request names the student and the reviewed submission", () => {
  const item = { _id: "n1", userId: { _id: "u1", fullName: "Synthetic Person" } };
  assert.deepEqual(studentDecisionRequest(item, "approve"), {
    path: "/verification/approve/u1",
    body: { notificationId: "n1" },
  });
  assert.deepEqual(studentDecisionRequest(item, "reject", "Photo is blurred"), {
    path: "/verification/reject/u1",
    body: { notificationId: "n1", reason: "Photo is blurred" },
  });
});

test("an unpopulated user id works too", () => {
  assert.equal(
    studentDecisionRequest({ _id: "n2", userId: "u2" }, "approve")?.path,
    "/verification/approve/u2",
  );
});

test("without both ids there is no request (never the submission id used as the student id)", () => {
  assert.equal(studentDecisionRequest({ _id: "n3" }, "approve"), null);
  assert.equal(studentDecisionRequest({ userId: { _id: "u4" } }, "approve"), null);
  assert.equal(studentDecisionRequest(null, "reject"), null);
});
