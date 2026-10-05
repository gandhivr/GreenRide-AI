import React from "react";
import { CheckCircle2, Clock, Car, Navigation, ShieldCheck, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type RideLifecycleStep = "requested" | "confirmed" | "boarding" | "ongoing" | "completed" | "cancelled";

interface RideStatusTimelineProps {
  currentStatus: string;
  className?: string;
}

export function RideStatusTimeline({ currentStatus, className = "" }: RideStatusTimelineProps) {
  const normStatus = (currentStatus || "").toLowerCase();

  const isCancelled = normStatus === "cancelled" || normStatus === "rejected";

  const steps: { key: RideLifecycleStep; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: "requested", label: "Requested", icon: Clock },
    { key: "confirmed", label: "Confirmed", icon: ShieldCheck },
    { key: "ongoing", label: "Live Commute", icon: Navigation },
    { key: "completed", label: "Completed", icon: CheckCircle2 },
  ];

  function getStepState(stepKey: RideLifecycleStep): "done" | "current" | "upcoming" {
    if (isCancelled) return "upcoming";

    if (normStatus === "completed") return "done";

    if (normStatus === "ongoing" || normStatus === "in_progress") {
      if (stepKey === "requested" || stepKey === "confirmed") return "done";
      if (stepKey === "ongoing") return "current";
      return "upcoming";
    }

    if (normStatus === "confirmed" || normStatus === "accepted") {
      if (stepKey === "requested") return "done";
      if (stepKey === "confirmed") return "current";
      return "upcoming";
    }

    if (normStatus === "pending" || normStatus === "requested") {
      if (stepKey === "requested") return "current";
      return "upcoming";
    }

    return "upcoming";
  }

  if (isCancelled) {
    return (
      <div className={cn("flex items-center gap-2 rounded-2xl bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive", className)}>
        <XCircle className="h-4 w-4 shrink-0" />
        <span className="font-semibold">This ride booking is {normStatus}.</span>
      </div>
    );
  }

  return (
    <div className={cn("w-full py-2", className)}>
      <div className="flex items-center justify-between relative">
        {/* Connecting progress line */}
        <div className="absolute left-4 right-4 top-1/2 -translate-y-1/2 h-0.5 bg-border -z-0" />

        {steps.map((s, idx) => {
          const state = getStepState(s.key);
          const Icon = s.icon;

          return (
            <div key={s.key} className="relative z-10 flex flex-col items-center">
              <div
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full transition-all duration-300",
                  state === "done" && "bg-emerald-600 text-white shadow-sm",
                  state === "current" && "bg-brand-gradient text-white ring-4 ring-emerald-500/20 shadow-glow",
                  state === "upcoming" && "bg-secondary text-muted-foreground border border-border"
                )}
              >
                {state === "done" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Icon className={cn("h-4 w-4", state === "current" && "animate-pulse")} />
                )}
              </div>
              <span
                className={cn(
                  "mt-1.5 text-[10px] font-medium tracking-tight",
                  state === "done" && "text-emerald-700 dark:text-emerald-400 font-semibold",
                  state === "current" && "text-foreground font-bold",
                  state === "upcoming" && "text-muted-foreground"
                )}
              >
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
