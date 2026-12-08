import { test } from "node:test";
import assert from "node:assert/strict";
import {
  affiliationLabel,
  gateOptions,
  permittedCampusIds,
  applyCampusLocations,
  applyCampusCoordinates,
  campusErrorText,
} from "./campus-model.ts";

const cfg = {
  campuses: [
    {
      id: "lj-main",
      name: "LJ University Campus",
      centre: { lat: 22.9925, lng: 72.4888 },
      radiusM: 900,
      gates: [
        {
          id: "lj-main-gate",
          name: "LJ Campus Main Gate",
          address: "Gate 1",
          lat: 22.9975,
          lng: 72.4888,
        },
        {
          id: "lj-sanand-gate",
          name: "LJ Campus Sanand Circle Gate",
          address: "Gate 2",
          lat: 22.9875,
          lng: 72.4887,
        },
      ],
    },
    {
      id: "east",
      name: "East Campus",
      centre: { lat: 23.05, lng: 72.65 },
      radiusM: 600,
      gates: [{ id: "east-gate", name: "East Gate", address: "East", lat: 23.05, lng: 72.65 }],
    },
  ],
  meetingPoints: [
    { id: "iscon", name: "Iscon Cross Roads", address: "Iscon", lat: 23.0273, lng: 72.5075 },
  ],
};

test("affiliationLabel: plain words for each status, unknown means not confirmed", () => {
  assert.equal(affiliationLabel("verified"), "Campus confirmed");
  assert.equal(affiliationLabel("pending"), "Waiting for a reviewer");
  assert.equal(affiliationLabel("unassigned"), "Campus not confirmed yet");
  assert.equal(affiliationLabel(undefined), "Campus not confirmed yet");
});

test("gateOptions lists every gate of every campus, permitted only for the given campuses", () => {
  const opts = gateOptions(cfg, ["lj-main"]);
  assert.deepEqual(
    opts.map((o) => [o.id, o.campusId, o.permitted]),
    [
      ["lj-main-gate", "lj-main", true],
      ["lj-sanand-gate", "lj-main", true],
      ["east-gate", "east", false],
    ],
  );
  assert.ok(gateOptions(cfg, []).every((o) => !o.permitted));
  assert.deepEqual(gateOptions(null, ["lj-main"]), []);
});

test("permittedCampusIds: only a verified affiliation grants campuses", () => {
  assert.deepEqual(permittedCampusIds({ status: "verified", campusIds: ["lj-main"] }), ["lj-main"]);
  assert.deepEqual(permittedCampusIds({ status: "pending", campusIds: ["lj-main"] }), []);
  assert.deepEqual(permittedCampusIds(undefined), []);
});

test("applyCampusLocations overwrites chip coordinates by id and adds missing gates (N19)", () => {
  const presets = [
    { id: "lj-main-gate", name: "Old name", address: "old", lat: 1, lng: 2 },
    { id: "iscon", name: "Iscon", address: "old", lat: 3, lng: 4 },
    { id: "bapunagar", name: "Bapunagar", address: "x", lat: 23.03, lng: 72.63 },
  ];
  applyCampusLocations(presets, cfg);
  const byId = Object.fromEntries(presets.map((p) => [p.id, p]));
  assert.deepEqual(
    [byId["lj-main-gate"].lat, byId["lj-main-gate"].lng, byId["lj-main-gate"].name],
    [22.9975, 72.4888, "LJ Campus Main Gate"],
  );
  assert.deepEqual([byId.iscon.lat, byId.iscon.lng], [23.0273, 72.5075]);
  assert.ok(byId["lj-sanand-gate"], "second gate added");
  assert.equal(byId.bapunagar.lat, 23.03, "other chips untouched");
});

test("applyCampusCoordinates moves search entries by id and keeps their names", () => {
  const list = [
    {
      id: "lj-sanand-gate",
      name: "LJ Campus Sanand Circle Gate",
      area: "Sarkhej - Sanand Road",
      latitude: 1,
      longitude: 2,
    },
    {
      id: "lj-university",
      name: "LJ University",
      area: "x",
      latitude: 22.9975,
      longitude: 72.4888,
    },
  ];
  applyCampusCoordinates(list, cfg);
  assert.deepEqual(
    [list[0].latitude, list[0].longitude, list[0].name, list[0].area],
    [22.9875, 72.4887, "LJ Campus Sanand Circle Gate", "Sarkhej - Sanand Road"],
  );
  assert.deepEqual(
    [list[1].latitude, list[1].longitude],
    [22.9975, 72.4888],
    "ids not in the config are untouched",
  );
});

test("campusErrorText maps the server's gate codes and keeps other messages", () => {
  assert.match(campusErrorText("GATE_REQUIRED", "x"), /campus gate/);
  assert.match(campusErrorText("UNKNOWN_GATE", "x"), /Choose the gate again/);
  assert.equal(campusErrorText(undefined, "fallback"), "fallback");
});
