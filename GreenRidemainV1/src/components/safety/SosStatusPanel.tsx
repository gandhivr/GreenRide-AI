import { AlertTriangle, CheckCircle2, Circle } from "lucide-react";
import { sosStages, type SosIncidentLike } from "@/lib/sos-status";

/** Step-by-step SOS progress, each line backed by server-recorded evidence (M4). */
export function SosStatusPanel({ incident }: { incident: SosIncidentLike }) {
  const stages = sosStages(incident);
  return (
    <section
      aria-live="polite"
      aria-label="SOS status"
      className="space-y-2 rounded-2xl border border-border/80 bg-secondary/60 p-3.5 text-left"
    >
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        What has happened so far
      </div>
      <ol className="space-y-2">
        {stages.map((s) => (
          <li
            key={s.key}
            data-stage={s.key}
            data-state={s.state}
            className="flex items-start gap-2 text-xs"
          >
            {s.state === "done" ? (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
            ) : s.state === "warning" ? (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
            ) : (
              <Circle
                className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <span
              className={
                s.state === "warning"
                  ? "font-semibold text-amber-700 dark:text-amber-300"
                  : "text-foreground"
              }
            >
              {s.text}
            </span>
          </li>
        ))}
      </ol>
      <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
        GreenRide is not a 24/7 emergency service. If you are in danger, call 112 first.
      </p>
    </section>
  );
}
