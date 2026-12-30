import { test } from "node:test";
import assert from "node:assert/strict";
import { broadcastWhen, needsRideFirst, requestCard } from "./request-card.ts";

const broadcast = {
  requestStatus: "broadcasting",
  effectiveStatus: "broadcasting",
  rideId: null,
  pickupPoint: { address: "Iscon Cross Road, Satellite, Ahmedabad" },
  dropPoint: { address: "LJ Campus Main Gate, Sarkhej, Ahmedabad" },
  seatsRequested: 1,
  departureTime: "2026-12-30T04:00:00.000Z",
};
const ride = {
  source: { address: "Pakwan, Ahmedabad" },
  destination: { address: "LJ Campus, Ahmedabad" },
  departureTime: "2026-12-30T05:00:00.000Z",
  availableSeats: 3,
  bookedSeats: 1,
};

test("an open broadcast shows its own places, travel time and a clear label", () => {
  const card = requestCard(broadcast, false);
  assert.equal(card.title, "Iscon Cross Road → LJ Campus Main Gate");
  assert.equal(card.label, "Asking nearby drivers");
  assert.equal(card.wantedTime, "2026-12-30T04:00:00.000Z");
});

test("old broadcasts without a travel time show none", () => {
  assert.equal(requestCard({ ...broadcast, departureTime: undefined }, false).wantedTime, null);
});

test("the student can cancel an open broadcast, the driver can accept or reject it", () => {
  assert.equal(requestCard(broadcast, false).buttons, "cancel");
  assert.equal(requestCard(broadcast, true).buttons, "accept_reject");
  assert.equal(requestCard(broadcast, true).acceptBlocked, false);
  // rideId is missing instead of null
  assert.equal(requestCard({ ...broadcast, rideId: undefined }, true).acceptBlocked, false);
});

test("closed broadcasts have the matching label and no buttons", () => {
  for (const [status, label] of [
    ["expired", "expired"],
    ["cancelled", "cancelled"],
    ["rejected", "declined"],
  ]) {
    for (const driver of [false, true]) {
      const card = requestCard({ ...broadcast, effectiveStatus: status }, driver);
      assert.equal(card.label, label);
      assert.equal(card.buttons, "none");
      assert.equal(card.title, "Iscon Cross Road → LJ Campus Main Gate");
    }
  }
});

test("'Ride unavailable' only when the ride is gone and there are no places", () => {
  const gone = { requestStatus: "pending", effectiveStatus: "cancelled", seatsRequested: 1 };
  assert.equal(requestCard({ ...gone, rideId: null }, false).title, "Ride unavailable");
  assert.equal(
    requestCard({ ...gone, rideId: null, pickupPoint: broadcast.pickupPoint }, false).title,
    "Ride unavailable",
  );
  assert.equal(
    requestCard({ ...broadcast, ...gone, rideId: null }, false).title,
    "Iscon Cross Road → LJ Campus Main Gate",
  );
});

test("a request for a published ride is shown as before", () => {
  const pending = {
    ...broadcast,
    requestStatus: "pending",
    effectiveStatus: "pending",
    rideId: ride,
    seatsRequested: 2,
  };
  const card = requestCard(pending, true);
  assert.equal(card.title, "Pakwan, Ahmedabad → LJ Campus, Ahmedabad");
  assert.equal(card.label, "pending");
  assert.equal(card.wantedTime, null);
  assert.equal(card.buttons, "accept_reject");
  assert.equal(card.acceptBlocked, false);
  assert.equal(requestCard({ ...pending, seatsRequested: 3 }, true).acceptBlocked, true);
  assert.equal(requestCard({ ...pending, rideId: null }, true).acceptBlocked, true);
  assert.equal(requestCard(pending, false).buttons, "cancel");
  assert.equal(requestCard({ ...pending, effectiveStatus: "rejected" }, false).label, "rejected");
  assert.equal(requestCard({ ...pending, effectiveStatus: "accepted" }, false).buttons, "none");
});

test("only the 'publish a ride first' answer offers the publish button", () => {
  const text = "Publish a ride for this route first, then accept this request.";
  assert.equal(needsRideFirst(404, text), true);
  assert.equal(needsRideFirst(404, "Request not found"), false);
  assert.equal(needsRideFirst(409, "This request was already taken."), false);
});

test("a broadcast for a later day needs a time, so drivers are not told the student travels now", () => {
  const now = Date.parse("2026-12-29T06:00:00.000Z");
  assert.equal(broadcastWhen("2026-12-30", "", now), null);
  assert.equal(broadcastWhen("2026-12-30", "09:30", now), "2026-12-30T04:00:00.000Z");
  assert.equal(broadcastWhen("2026-12-29", "", now), "2026-12-29T06:00:00.000Z");
  assert.equal(broadcastWhen("", "", now), "2026-12-29T06:00:00.000Z");
});
