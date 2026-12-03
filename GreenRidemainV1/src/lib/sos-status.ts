/**
 * Honest SOS progress (M4): every line is backed by a separate piece of evidence the server
 * recorded. Nothing here says "dispatched" or "security alerted" unless that actually happened.
 */
export type SosDelivery = {
  recordedAt?: string;
  staffNotified?: { count?: number; at?: string };
  liveDelivered?: { count?: number; at?: string };
  email?: {
    status?:
      "not_configured" | "sending" | "simulated" | "accepted" | "failed" | "gave_up" | "stopped";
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
  /** Server version of this state: higher is newer. */
  version?: number;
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
  if (!recorded && (!email || email === "not_configured"))
    // Nothing was tried yet: never say "not set up" before the staff alerts are recorded (review #26).
    stages.push({ key: "email", state: "waiting", text: "Checking the alert email..." });
  else if (email === "accepted")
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
    stages.push({
      key: "email",
      state: "waiting",
      text: "Alert email not needed: safety staff already responded",
    });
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

const isOpen = (i: SosIncidentLike) =>
  i.emergencyStatus === "triggered" || i.emergencyStatus === "acknowledged";

/** The staff line of an SOS toast. Before the alerts are recorded, 0 means "not yet" (review #26). */
export function sosStaffLine(incident: SosIncidentLike): string {
  if (!incident.delivery?.recordedAt) return "Alerting GreenRide safety staff...";
  const staff = incident.delivery.staffNotified?.count ?? 0;
  return staff > 0
    ? `Sent to ${staff} GreenRide safety staff in the app.`
    : "No safety staff account can receive it yet.";
}

/**
 * Which alert the page shows after a response or a live push arrives. The same alert is replaced
 * only by a state at least as new (server version), so a late HTTP response never undoes a newer
 * push. A push about another alert never replaces an open one.
 */
export function applyIncidentUpdate<T extends SosIncidentLike>(shown: T | null, incoming: T): T {
  if (!shown) return incoming;
  if (shown._id === incoming._id)
    return (incoming.version ?? 0) >= (shown.version ?? 0) ? incoming : shown;
  return isOpen(shown) ? shown : isOpen(incoming) ? incoming : shown;
}

/** Says what location went with the alert (review #28). */
export function sosLocationLine(
  incident: SosIncidentLike & { currentLocation?: unknown; accuracyMeters?: number },
): string {
  if (!incident.currentLocation) return "Sent without your location.";
  const acc = incident.accuracyMeters;
  if (acc !== undefined && acc >= SOS_MAX_ACCURACY_METERS)
    return "Sent with a very rough location (50 km or more).";
  if (acc !== undefined && acc > 1000)
    return `Sent with a rough location (about ${Math.round(acc / 1000)} km).`;
  return "Sent with your location.";
}

/**
 * Tries each way of raising the alert in order and stops at the first one the server accepts.
 * A refusal (4xx) or an error with no status (no answer came back, e.g. the connection dropped)
 * moves on to the next way, so on a flaky connection the next way is a second attempt. A server
 * error (5xx) is thrown at once so the person is told to call 112.
 */
export async function raiseFirstAccepted<T>(
  attempts: Array<(() => Promise<T>) | null | undefined>,
): Promise<{ result: T; index: number }> {
  let lastErr: unknown = new Error("No way to send the alert");
  for (const [index, attempt] of attempts.entries()) {
    if (!attempt) continue;
    try {
      return { result: await attempt(), index };
    } catch (err) {
      const status = (err as { status?: unknown })?.status;
      if (typeof status === "number" && status >= 500) throw err;
      lastErr = err;
    }
  }
  throw lastErr;
}

/** The server refuses a larger accuracy value; it means "50 km or worse". */
export const SOS_MAX_ACCURACY_METERS = 50000;

/**
 * The location fields of an SOS from a device fix (review #28). A very rough fix (network or IP
 * location can be tens of km) is sent capped at the server's limit instead of getting the whole
 * alert refused; a fix with no usable position sends no location at all.
 */
export function sosLocationFromFix(fix: {
  latitude?: number;
  longitude?: number;
  accuracy?: number;
}): { latitude?: number; longitude?: number; accuracyMeters?: number } {
  const { latitude, longitude, accuracy } = fix;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  )
    return {};
  if (typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0)
    return { latitude, longitude };
  return { latitude, longitude, accuracyMeters: Math.min(accuracy, SOS_MAX_ACCURACY_METERS) };
}
