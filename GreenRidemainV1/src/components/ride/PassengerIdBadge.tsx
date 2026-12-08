import { BadgeCheck, Mail } from "lucide-react";
import { passengerIdLabel } from "@/lib/passenger-id";

/** Small inline pill shown to drivers next to a passenger's name. */
export function PassengerIdBadge({ status }: { status?: string | null }) {
  const { text, verified } = passengerIdLabel(status);
  const Icon = verified ? BadgeCheck : Mail;
  return (
    <span
      className={
        "ml-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 align-middle text-[11px] font-semibold " +
        (verified
          ? "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
          : "border-border bg-muted text-muted-foreground")
      }
      title={
        verified
          ? "Student ID checked against the LJ roster or by a reviewer"
          : "Signed up with a verified LJ email; student ID not checked"
      }
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {text}
    </span>
  );
}
