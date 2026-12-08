import { test } from "node:test";
import assert from "node:assert/strict";
import { idReviewView } from "./id-review-status.ts";

test("each real status gets its own honest message", () => {
  assert.equal(idReviewView("roster_verified").title, "ID verified");
  assert.equal(idReviewView("admin_verified").tone, "success");
  assert.match(idReviewView("pending").body, /no fixed time/i);
  assert.equal(idReviewView("rejected", "Photo is blurred").body, "Reviewer's reason: Photo is blurred");
  assert.equal(idReviewView("rejected").action?.to, "/student/id-upload");
  assert.equal(idReviewView(undefined).title, "No ID submitted yet");
});

test("no message promises a time, an email or an AI check", () => {
  for (const s of ["roster_verified", "pending", "rejected", "none", undefined]) {
    const v = idReviewView(s, "x");
    assert.doesNotMatch(`${v.title} ${v.body}`, /minute|email you|AI|database/i);
  }
});
