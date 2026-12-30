import { test } from "node:test";
import assert from "node:assert/strict";
import { backAction, OPEN_OVERLAY } from "./back-button.ts";

test("home pages put the app in the background, also with history", () => {
  for (const path of ["/", "/student/dashboard", "/driver/dashboard", "/admin/dashboard"])
    assert.equal(backAction(path, true), "minimize", path);
});

test("login goes to the start page, with or without history", () => {
  assert.equal(backAction("/login", true), "start");
  assert.equal(backAction("/login", false), "start");
});

test("other pages go back, and the first page of the session is left in the background", () => {
  assert.equal(backAction("/student/profile", true), "back");
  assert.equal(backAction("/student/profile", false), "minimize");
});

test("a confirmation dialog counts as open", () => {
  assert.match(OPEN_OVERLAY, /\[role="alertdialog"\]\[data-state="open"\]/);
});
