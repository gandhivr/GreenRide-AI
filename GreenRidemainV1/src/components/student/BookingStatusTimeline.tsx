import { motion } from "framer-motion";
import { Check, Clock, X, CheckCircle2, CircleDashed } from "lucide-react";
import { cn } from "@/lib/utils";

export type BookingStatus =
  | "requested"
  | "waiting"
  | "accepted"
  | "confirmed"
  | "rejected"
  | "cancelled";

type Step = { key: BookingStatus; label: string; desc: string };

const STEPS: Step[] = [
  { key: "requested", label: "Ride requested", desc: "You sent a booking request." },
  { key: "waiting", label: "Waiting for driver", desc: "Driver notified — awaiting response." },
  { key: "accepted", label: "Accepted", desc: "Driver accepted your seat request." },
  { key: "confirmed", label: "Confirmed", desc: "Seat locked. See you at the pickup point." },
];

export function BookingStatusTimeline({ status }: { status: BookingStatus }) {
  const terminal = status === "rejected" || status === "cancelled";
  const currentIdx = terminal ? STEPS.findIndex((s) => s.key === "waiting") : STEPS.findIndex((s) => s.key === status);

  return (
    <ol className="relative space-y-4 pl-8">
      <span className="absolute left-3 top-3 bottom-3 w-px bg-border" aria-hidden />
      {STEPS.map((s, i) => {
        const done = i < currentIdx;
        const active = i === currentIdx && !terminal;
        return (
          <motion.li
            key={s.key}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
            className="relative"
          >
            <span
              className={cn(
                "absolute -left-8 top-0 grid h-6 w-6 place-items-center rounded-full ring-4 ring-background",
                done && "bg-primary text-primary-foreground",
                active && "bg-brand-gradient text-white",
                !done && !active && "bg-secondary text-muted-foreground",
              )}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : active ? <Clock className="h-3.5 w-3.5 animate-pulse" /> : <CircleDashed className="h-3 w-3" />}
            </span>
            <div className="flex items-baseline justify-between gap-3">
              <div className={cn("text-sm font-semibold", !done && !active && "text-muted-foreground")}>{s.label}</div>
              {active && (
                <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">In progress</span>
              )}
              {done && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">{s.desc}</div>
          </motion.li>
        );
      })}
      {terminal && (
        <motion.li
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.24 }}
          className="relative"
        >
          <span
            className={cn(
              "absolute -left-8 top-0 grid h-6 w-6 place-items-center rounded-full ring-4 ring-background",
              status === "rejected" ? "bg-destructive text-destructive-foreground" : "bg-warning/80 text-white",
            )}
          >
            <X className="h-3.5 w-3.5" />
          </span>
          <div className="text-sm font-semibold">
            {status === "rejected" ? "Rejected by driver" : "Cancelled"}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {status === "rejected"
              ? "Try another AI-matched ride nearby."
              : "This booking was cancelled. No charge applied."}
          </div>
        </motion.li>
      )}
    </ol>
  );
}