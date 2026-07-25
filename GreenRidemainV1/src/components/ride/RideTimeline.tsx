import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type TimelineStep = {
  label: string;
  time?: string;
  desc?: string;
  status: "done" | "current" | "pending";
};

export function RideTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="relative space-y-5 pl-8">
      <span className="absolute left-3 top-2 bottom-2 w-px bg-border" aria-hidden />
      {steps.map((s, i) => {
        const isDone = s.status === "done";
        const isCurrent = s.status === "current";
        return (
          <li key={i} className="relative">
            <span
              className={cn(
                "absolute -left-8 top-0 grid h-6 w-6 place-items-center rounded-full ring-4 ring-background",
                isDone && "bg-primary text-primary-foreground",
                isCurrent && "bg-brand-gradient text-white animate-pulse",
                !isDone && !isCurrent && "bg-secondary text-muted-foreground",
              )}
            >
              {isDone ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : isCurrent ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Circle className="h-3 w-3" />
              )}
            </span>
            <div className="flex items-baseline justify-between gap-3">
              <div className={cn("text-sm font-semibold", !isDone && !isCurrent && "text-muted-foreground")}>
                {s.label}
              </div>
              {s.time && <div className="text-[11px] text-muted-foreground">{s.time}</div>}
            </div>
            {s.desc && <div className="mt-0.5 text-xs text-muted-foreground">{s.desc}</div>}
          </li>
        );
      })}
    </ol>
  );
}
