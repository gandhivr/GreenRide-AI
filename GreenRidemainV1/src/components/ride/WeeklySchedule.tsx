import { motion } from "framer-motion";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Repeat, PalmtreeIcon, CalendarX, Plus, Clock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type SlotKind = "ride" | "recurring" | "holiday" | "unavailable";

type Slot = {
  time: string;
  label: string;
  kind: SlotKind;
  from?: string;
  to?: string;
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const DEFAULT_SCHEDULE: Record<(typeof DAYS)[number], Slot[]> = {
  Monday:    [{ time: "08:15", label: "Campus loop", kind: "recurring", from: "North Gate", to: "Block A" },
              { time: "17:45", label: "Return trip", kind: "recurring", from: "Block A", to: "North Gate" }],
  Tuesday:   [{ time: "08:15", label: "Campus loop", kind: "recurring", from: "North Gate", to: "Block A" }],
  Wednesday: [{ time: "09:00", label: "Innovation Hub", kind: "ride", from: "Library", to: "Innov Hub" },
              { time: "18:00", label: "Return trip", kind: "recurring", from: "Block A", to: "North Gate" }],
  Thursday:  [{ time: "08:15", label: "Campus loop", kind: "recurring", from: "North Gate", to: "Block A" }],
  Friday:    [{ time: "07:45", label: "Sports Complex", kind: "ride", from: "South Gate", to: "Sports" },
              { time: "20:15", label: "Late night", kind: "unavailable" }],
  Saturday:  [{ time: "All day", label: "Weekend off", kind: "unavailable" }],
  Sunday:    [{ time: "All day", label: "Holiday", kind: "holiday" }],
};

const TONE: Record<SlotKind, { bg: string; text: string; icon: React.ReactNode; label: string }> = {
  ride:         { bg: "bg-emerald-soft border-primary/30",     text: "text-primary",             icon: <Clock className="h-3 w-3" />,      label: "Ride" },
  recurring:    { bg: "bg-sky-100 border-sky-300/60",          text: "text-sky-700",             icon: <Repeat className="h-3 w-3" />,     label: "Recurring" },
  holiday:      { bg: "bg-amber-100 border-amber-300/60",      text: "text-amber-700",           icon: <PalmtreeIcon className="h-3 w-3" />, label: "Holiday" },
  unavailable:  { bg: "bg-muted border-border/70",             text: "text-muted-foreground",    icon: <CalendarX className="h-3 w-3" />,  label: "Unavailable" },
};

export function WeeklySchedule({ schedule = DEFAULT_SCHEDULE }: {
  schedule?: Record<(typeof DAYS)[number], Slot[]>;
}) {
  const [selected, setSelected] = useState<(typeof DAYS)[number]>("Monday");
  const slots = schedule[selected];

  return (
    <div className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">Weekly schedule</div>
          <div className="text-xs text-muted-foreground">Plan recurring rides, holidays and unavailable slots.</div>
        </div>
        <div className="flex gap-1.5 text-[10px]">
          {(Object.keys(TONE) as SlotKind[]).map((k) => (
            <Badge key={k} variant="outline" className={cn("gap-1", TONE[k].bg, TONE[k].text)}>
              {TONE[k].icon} {TONE[k].label}
            </Badge>
          ))}
        </div>
      </div>

      {/* Day columns */}
      <div className="mt-5 grid grid-cols-7 gap-2">
        {DAYS.map((d) => {
          const active = d === selected;
          const count = schedule[d].length;
          return (
            <motion.button
              key={d}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setSelected(d)}
              className={cn(
                "flex flex-col items-center rounded-2xl border p-2 text-xs transition-colors",
                active
                  ? "border-primary/40 bg-brand-gradient text-white shadow-glow"
                  : "border-border/60 bg-secondary/40 hover:border-primary/40 hover:bg-emerald-soft",
              )}
            >
              <div className={cn("text-[10px] uppercase tracking-widest", active ? "text-white/80" : "text-muted-foreground")}>
                {d.slice(0, 3)}
              </div>
              <div className="mt-1 text-lg font-bold">{count || "—"}</div>
              <div className={cn("text-[10px]", active ? "text-white/80" : "text-muted-foreground")}>
                {count === 1 ? "slot" : "slots"}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Slots for selected day */}
      <motion.ul
        key={selected}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-5 space-y-2"
      >
        {slots.length === 0 && (
          <li className="rounded-2xl border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
            Nothing scheduled — enjoy your {selected}.
          </li>
        )}
        {slots.map((s, i) => {
          const tone = TONE[s.kind];
          return (
            <li key={i} className={cn("flex items-center gap-3 rounded-2xl border p-3", tone.bg)}>
              <div className={cn("grid h-9 w-9 place-items-center rounded-xl bg-white/70", tone.text)}>
                {tone.icon}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {s.label}
                  <Badge variant="outline" className={cn("text-[10px]", tone.text)}>{tone.label}</Badge>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {s.time}</span>
                  {s.from && <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-primary" /> {s.from}</span>}
                  {s.to && <span className="flex items-center gap-1">→ {s.to}</span>}
                </div>
              </div>
            </li>
          );
        })}
      </motion.ul>

      <Button variant="outline" className="mt-4 w-full rounded-2xl">
        <Plus className="mr-1 h-4 w-4" /> Add slot to {selected}
      </Button>
    </div>
  );
}
