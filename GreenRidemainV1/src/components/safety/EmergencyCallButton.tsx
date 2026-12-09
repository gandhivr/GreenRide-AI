import { Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { EMERGENCY_NUMBER } from "@/lib/features";

/**
 * Opens the phone's dialer with 112. It sends nothing to GreenRide or the college: SOS is switched off
 * by college decision (9 Dec 2026), and nobody at the college watches for alerts.
 */
export function EmergencyCallButton({
  className,
  label = `Call ${EMERGENCY_NUMBER}`,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <a
      href={`tel:${EMERGENCY_NUMBER}`}
      aria-label={`Emergency: call ${EMERGENCY_NUMBER}. Opens your phone's dialer; GreenRide is not told.`}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl bg-destructive px-3 text-xs font-bold text-white shadow-xs hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
    >
      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </a>
  );
}
