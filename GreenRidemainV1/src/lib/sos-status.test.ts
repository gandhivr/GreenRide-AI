import { test } from "node:test";
import assert from "node:assert/strict";
import { sosStages } from "./sos-status.ts";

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
  assert.match(stages.find((s) => s.key === "live")!.text, /1 of them had GreenRide open and were alerted on screen/);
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
  const e = (status: any) => sosStages({ ...base, delivery: { recordedAt: rec, email: { status } } }).find((s) => s.key === "email")!;
  assert.match(e("sending").text, /Sending the alert email/);
  assert.equal(e("gave_up").state, "warning");
  assert.match(e("gave_up").text, /could not be sent/);
  assert.match(e("stopped").text, /already responded/);
  const acked = sosStages({ ...base, acknowledgedAt: "2026-12-01T10:03:00.000Z" });
  assert.match(acked.find((s) => s.key === "ack")!.text, /^GreenRide safety staff acknowledged/);
});
