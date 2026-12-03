import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sosStages,
  sosStaffLine,
  sosLocationLine,
  applyIncidentUpdate,
  sosLocationFromFix,
  raiseFirstAccepted,
  SOS_MAX_ACCURACY_METERS,
  type SosDelivery,
  type SosIncidentLike,
} from "./sos-status.ts";

const base = {
  _id: "64f0c0ffee0000000000abcd",
  createdAt: "2026-12-01T10:00:00.000Z",
  emergencyStatus: "triggered",
};

const rec = "2026-12-01T10:00:01.000Z";

test("before the staff alerts are recorded, nothing says 'nobody' yet", () => {
  const stages = sosStages({ ...base });
  assert.equal(stages.find((s) => s.key === "staff")!.text, "Alerting GreenRide safety staff...");
  assert.equal(stages.find((s) => s.key === "staff")!.state, "waiting");
});

test("nothing claims delivery that the server did not record", () => {
  const stages = sosStages({ ...base, delivery: { recordedAt: rec } });
  const text = stages.map((s) => s.text).join(" | ");
  assert.match(text, /No safety staff account is set up to receive alerts\. Call 112\./);
  assert.match(text, /not set up by LJ yet/);
  assert.doesNotMatch(text, /dispatch|security (has been|was) alerted|sent to campus security/i);
  assert.equal(stages.find((s) => s.key === "staff")?.state, "warning");
});

test("a simulated email is never reported as sent", () => {
  const stages = sosStages({
    ...base,
    delivery: {
      recordedAt: rec,
      staffNotified: { count: 2 },
      liveDelivered: { count: 1 },
      email: { status: "simulated" },
    },
  });
  const email = stages.find((s) => s.key === "email")!;
  assert.equal(email.state, "waiting");
  assert.match(email.text, /simulated .*no real email was sent/);
  assert.match(stages.find((s) => s.key === "staff")!.text, /Sent to 2 safety staff accounts/);
  assert.match(
    stages.find((s) => s.key === "live")!.text,
    /1 of them had GreenRide open and were alerted on screen/,
  );
});

test("each later stage appears only with its own evidence", () => {
  const acked = sosStages({
    ...base,
    acknowledgedAt: "2026-12-01T10:03:00.000Z",
    delivery: { email: { status: "accepted", at: "2026-12-01T10:00:05.000Z" } },
  });
  assert.equal(acked.find((s) => s.key === "ack")!.state, "done");
  assert.equal(acked.find((s) => s.key === "email")!.state, "done");
  assert.equal(
    acked.some((s) => s.key === "closed"),
    false,
  );
  const failed = sosStages({ ...base, delivery: { email: { status: "failed", attempts: 2 } } });
  assert.equal(failed.find((s) => s.key === "email")!.state, "warning");
  const closed = sosStages({
    ...base,
    emergencyStatus: "false_alarm",
    resolvedAt: "2026-12-01T10:10:00.000Z",
  });
  assert.match(closed.find((s) => s.key === "closed")!.text, /false alarm/);
});

test("email that is sending, gave up, or was stopped after staff responded is said plainly", () => {
  const e = (status: NonNullable<SosDelivery["email"]>["status"]) =>
    sosStages({ ...base, delivery: { recordedAt: rec, email: { status } } }).find(
      (s) => s.key === "email",
    )!;
  assert.match(e("sending").text, /Sending the alert email/);
  assert.equal(e("gave_up").state, "warning");
  assert.match(e("gave_up").text, /could not be sent/);
  assert.match(e("stopped").text, /already responded/);
  const acked = sosStages({ ...base, acknowledgedAt: "2026-12-01T10:03:00.000Z" });
  assert.match(acked.find((s) => s.key === "ack")!.text, /^GreenRide safety staff acknowledged/);
});

// --- re-review (sos-and-harnesses) ---

test("review #26: before the staff alerts are recorded the email stage never says 'not set up'", () => {
  for (const delivery of [undefined, { email: { status: "not_configured" as const } }]) {
    const email = sosStages({ ...base, delivery }).find((s) => s.key === "email")!;
    assert.equal(email.state, "waiting");
    assert.doesNotMatch(email.text, /not set up/i);
    assert.match(email.text, /Checking the alert email/);
  }
  // Once recorded, a missing inbox is said plainly.
  const recorded = sosStages({
    ...base,
    delivery: { recordedAt: rec, email: { status: "not_configured" } },
  });
  assert.match(recorded.find((s) => s.key === "email")!.text, /not set up by LJ yet/);
});

test("review #26: toasts never say 'no staff can receive it' before the alerts are recorded", () => {
  assert.equal(sosStaffLine({ ...base }), "Alerting GreenRide safety staff...");
  assert.equal(
    sosStaffLine({ ...base, delivery: { staffNotified: { count: 0 } } }),
    "Alerting GreenRide safety staff...",
  );
  assert.equal(
    sosStaffLine({ ...base, delivery: { recordedAt: rec, staffNotified: { count: 0 } } }),
    "No safety staff account can receive it yet.",
  );
  assert.equal(
    sosStaffLine({ ...base, delivery: { recordedAt: rec, staffNotified: { count: 2 } } }),
    "Sent to 2 GreenRide safety staff in the app.",
  );
});

test("an older response never replaces a newer pushed state of the same alert", () => {
  const sending: SosIncidentLike = {
    ...base,
    version: 1,
    delivery: { recordedAt: rec, email: { status: "sending" as const } },
  };
  const simulated: SosIncidentLike = {
    ...base,
    version: 2,
    delivery: { recordedAt: rec, email: { status: "simulated" as const } },
  };
  // The push (v2) was applied first; the trigger response (v1) arrives late.
  assert.equal(applyIncidentUpdate(simulated, sending), simulated);
  assert.equal(applyIncidentUpdate(sending, simulated), simulated);
  assert.equal(applyIncidentUpdate(null, sending), sending);
  // Same version (e.g. the response and its own push): either is fine, the newest call wins.
  const again = { ...simulated };
  assert.equal(applyIncidentUpdate(simulated, again), again);
  // A push about another, older alert never replaces an open one.
  const openOther = { ...base, _id: "64f0c0ffee0000000000ffff", version: 5 };
  const closedOlder = { ...base, emergencyStatus: "resolved", version: 9 };
  assert.equal(applyIncidentUpdate(openOther, closedOlder), openOther);
});

test("review #28: a very rough GPS fix is sent capped at the server limit, never refused", () => {
  assert.deepEqual(sosLocationFromFix({ latitude: 23.02, longitude: 72.5, accuracy: 80_000 }), {
    latitude: 23.02,
    longitude: 72.5,
    accuracyMeters: SOS_MAX_ACCURACY_METERS,
  });
  assert.deepEqual(sosLocationFromFix({ latitude: 23.02, longitude: 72.5, accuracy: 12 }), {
    latitude: 23.02,
    longitude: 72.5,
    accuracyMeters: 12,
  });
  // No usable position: send no location fields at all.
  assert.deepEqual(sosLocationFromFix({ latitude: Number.NaN, longitude: 72.5, accuracy: 5 }), {});
  assert.deepEqual(sosLocationFromFix({}), {});
  // Unknown accuracy: position only.
  assert.deepEqual(sosLocationFromFix({ latitude: 23.02, longitude: 72.5, accuracy: Number.NaN }), {
    latitude: 23.02,
    longitude: 72.5,
  });
});

test("review #28: the toast says what location was sent", () => {
  assert.equal(sosLocationLine({ ...base }), "Sent without your location.");
  const at = { address: "x", location: { type: "Point", coordinates: [72.5, 23.02] } };
  assert.equal(
    sosLocationLine({ ...base, currentLocation: at, accuracyMeters: 15 }),
    "Sent with your location.",
  );
  assert.equal(
    sosLocationLine({ ...base, currentLocation: at, accuracyMeters: 4_200 }),
    "Sent with a rough location (about 4 km).",
  );
  assert.equal(
    sosLocationLine({ ...base, currentLocation: at, accuracyMeters: SOS_MAX_ACCURACY_METERS }),
    "Sent with a very rough location (50 km or more).",
  );
});

test("review #28: the alert is tried until the server accepts it; a server error is not retried", async () => {
  const refused = Object.assign(new Error("Accuracy cannot exceed 50000 meters"), { status: 400 });
  const calls: string[] = [];
  const ok = await raiseFirstAccepted([
    async () => {
      calls.push("ride");
      throw refused;
    },
    async () => {
      calls.push("standalone");
      throw refused;
    },
    async () => {
      calls.push("no-gps");
      return "recorded";
    },
  ]);
  assert.deepEqual(ok, { result: "recorded", index: 2 });
  assert.deepEqual(calls, ["ride", "standalone", "no-gps"]);
  const down = Object.assign(new Error("Server error"), { status: 503 });
  await assert.rejects(
    raiseFirstAccepted([
      async () => {
        throw down;
      },
      async () => "never",
    ]),
    /Server error/,
  );
  await assert.rejects(raiseFirstAccepted([async () => Promise.reject(refused), null]), /Accuracy/);
});

test("round 3: a lost connection (no status) still tries the next way; a server error (5xx) still stops", async () => {
  // What apiRequest throws when the request never got an answer: no status at all.
  const offline = new Error("Unable to connect. Please try again.");
  const calls: string[] = [];
  const ok = await raiseFirstAccepted([
    async () => {
      calls.push("ride");
      throw offline;
    },
    async () => {
      calls.push("standalone");
      return "recorded";
    },
  ]);
  assert.deepEqual(ok, { result: "recorded", index: 1 });
  assert.deepEqual(calls, ["ride", "standalone"]);

  // Every way lost its connection: the last error is reported, so the person is told to call 112.
  await assert.rejects(
    raiseFirstAccepted([
      async () => {
        throw offline;
      },
      async () => {
        throw offline;
      },
    ]),
    /Unable to connect/,
  );

  // A server error after a lost connection is still thrown at once; no further way is tried.
  const down = Object.assign(new Error("Server error"), { status: 503 });
  const tried: string[] = [];
  await assert.rejects(
    raiseFirstAccepted([
      async () => {
        tried.push("ride");
        throw offline;
      },
      async () => {
        tried.push("standalone");
        throw down;
      },
      async () => {
        tried.push("no-gps");
        return "never";
      },
    ]),
    /Server error/,
  );
  assert.deepEqual(tried, ["ride", "standalone"]);
});
