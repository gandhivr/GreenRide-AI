/**
 * Honest SOS progress (M4): every line is backed by a separate piece of evidence the server
 * recorded. Nothing here says "dispatched" or "security alerted" unless that actually happened.
 */
export type SosDelivery = {
  recordedAt?: string;
  staffNotified?: { count?: number; at?: string };
  liveDelivered?: { count?: number; at?: string };
  email?: {
    status?: "not_configured" | "sending" | "simulated" | "accepted" | "failed" | "gave_up" | "stopped";
    at?: string;
    attempts?: number;
  };
};

export type SosIncidentLike = {
  _id: string;
  createdAt: string;
  emergencyStatus: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  delivery?: SosDelivery;
};

export type SosStage = { key: string; state: "done" | "waiting" | "warning"; text: string };

const time = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

export function sosStages(incident: SosIncidentLike): SosStage[] {
  const d = incident.delivery || {};
  const staff = d.staffNotified?.count ?? 0;
  const live = d.liveDelivered?.count ?? 0;
  const ref = incident._id.slice(-6).toUpperCase();
  const closed =
    incident.emergencyStatus === "resolved" || incident.emergencyStatus === "false_alarm";
  // Until the server says the staff alerts went out, 0 means "not yet", not "nobody" (review #26).
  const recorded = !!d.recordedAt;
  const stages: SosStage[] = [
    {
      key: "received",
      state: "done",
      text: `Alert received by GreenRide at ${time(incident.createdAt)} (ref #${ref})`,
    },
    !recorded
      ? { key: "staff", state: "waiting", text: "Alerting GreenRide safety staff..." }
      : staff > 0
      ? {
          key: "staff",
          state: "done",
          text: `Sent to ${staff} safety staff account${staff === 1 ? "" : "s"} in the GreenRide app`,
        }
      : {
          key: "staff",
          state: "warning",
          text: "No safety staff account is set up to receive alerts. Call 112.",
        },
    !recorded
      ? { key: "live", state: "waiting", text: "Checking who has the app open..." }
      : live > 0
      ? {
          key: "live",
          state: "done",
          text: `${live} of them had GreenRide open and were alerted on screen`,
        }
      : {
          key: "live",
          state: "waiting",
          text: "No safety staff had the app open. They will see it when they next open it; call 112 if you need help now.",
        },
  ];
  const email = d.email?.status;
  if (email === "accepted")
    stages.push({
      key: "email",
      state: "done",
      text: `Alert email accepted by the mail service at ${time(d.email?.at)}`,
    });
  else if (email === "failed")
    stages.push({
      key: "email",
      state: "warning",
      text: `Alert email failed; retrying${d.email?.attempts ? ` (attempt ${d.email.attempts})` : ""}`,
    });
  else if (email === "sending")
    stages.push({ key: "email", state: "waiting", text: "Sending the alert email..." });
  else if (email === "gave_up")
    stages.push({ key: "email", state: "warning", text: "The alert email could not be sent" });
  else if (email === "stopped")
    stages.push({ key: "email", state: "waiting", text: "Alert email not needed: safety staff already responded" });
  else if (email === "simulated")
    stages.push({
      key: "email",
      state: "waiting",
      text: "Alert email simulated (demo setup: no real email was sent)",
    });
  else stages.push({ key: "email", state: "waiting", text: "Alert email is not set up by LJ yet" });

  stages.push(
    incident.acknowledgedAt
      ? {
          key: "ack",
          state: "done",
          text: `GreenRide safety staff acknowledged your alert at ${time(incident.acknowledgedAt)}`,
        }
      : {
          key: "ack",
          state: closed ? "done" : "waiting",
          text: closed
            ? "Closed by GreenRide safety staff"
            : "Waiting for GreenRide safety staff to acknowledge",
        },
  );
  if (closed) {
    stages.push({
      key: "closed",
      state: "done",
      text: `${incident.emergencyStatus === "false_alarm" ? "Closed as a false alarm" : "Marked resolved"} at ${time(incident.resolvedAt)}`,
    });
  }
  return stages;
}
