import { test } from "node:test";
import assert from "node:assert/strict";
import { isOwnSentMessage } from "./admin-sos-chat.ts";

// Review #19 (re-review): the room broadcasts every participant's message. The send flow may only
// treat the operator's own message (same ride, same sender, same text) as delivered.
test("only the operator's own message counts as delivered", () => {
  const sent = { rideId: "ride-1", senderId: "admin-1", text: "Please stay in the car" };
  const own = { rideId: "ride-1", sender: { _id: "admin-1" }, message: "Please stay in the car" };
  assert.equal(isOwnSentMessage(own, sent), true);
  assert.equal(
    isOwnSentMessage({ ...own, sender: { _id: "passenger-9" }, message: "Where are you?" }, sent),
    false,
    "another participant's message",
  );
  assert.equal(
    isOwnSentMessage({ ...own, message: "An earlier note" }, sent),
    false,
    "same sender, other text",
  );
  assert.equal(isOwnSentMessage({ ...own, rideId: "ride-2" }, sent), false, "another ride");
  assert.equal(
    isOwnSentMessage({ ...own, sender: "admin-1" }, sent),
    true,
    "sender sent as a bare id",
  );
  assert.equal(
    isOwnSentMessage(own, { ...sent, senderId: undefined }),
    false,
    "unknown operator id",
  );
  assert.equal(isOwnSentMessage(null, sent), false);
});
