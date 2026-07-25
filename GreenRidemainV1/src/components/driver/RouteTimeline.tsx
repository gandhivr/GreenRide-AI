import { motion } from "framer-motion";
import { MapPin, Navigation, Users, Circle } from "lucide-react";

export type RouteStop = {
  label: string;
  sub?: string;
  time: string;
  pax?: number;
  kind: "pickup" | "stop" | "drop";
  status?: "done" | "current" | "pending";
};

export function RouteTimeline({ stops }: { stops: RouteStop[] }) {
  return (
    <div className="relative">
      <div className="absolute left-[19px] top-2 bottom-2 w-px bg-gradient-to-b from-primary via-primary/40 to-border" />
      <div className="space-y-4">
        {stops.map((s, i) => {
          const Icon = s.kind === "pickup" ? MapPin : s.kind === "drop" ? Navigation : Circle;
          const status = s.status ?? "pending";
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.08 }}
              className="relative flex items-start gap-4"
            >
              <div
                className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 ${
                  status === "done"
                    ? "border-primary bg-primary text-white"
                    : status === "current"
                      ? "border-primary bg-emerald-soft text-primary shadow-glow"
                      : "border-border bg-card text-muted-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {status === "current" && (
                  <span className="absolute inset-0 animate-ping rounded-full border-2 border-primary/60" />
                )}
              </div>
              <div className="flex-1 rounded-2xl border border-border/60 bg-card p-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold">{s.label}</div>
                    {s.sub && <div className="text-xs text-muted-foreground">{s.sub}</div>}
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold">{s.time}</div>
                    {typeof s.pax === "number" && (
                      <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
                        <Users className="h-3 w-3" /> {s.pax}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function SeatOccupancy({ total, filled }: { total: number; filled: number }) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`h-8 w-6 rounded-md border ${
            i < filled ? "border-primary bg-emerald-soft" : "border-dashed border-border bg-secondary/40"
          }`}
        />
      ))}
      <div className="ml-2 text-xs text-muted-foreground">{filled}/{total} seats</div>
    </div>
  );
}