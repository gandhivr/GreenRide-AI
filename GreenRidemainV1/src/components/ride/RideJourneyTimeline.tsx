import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Search, Sparkles, ListChecks, FileText, CalendarCheck, Hourglass,
  UserCheck, Car, MapPin, PlayCircle, Flag, Star, Coins, History,
  type LucideIcon,
} from "lucide-react";

export type JourneyStage =
  | "search" | "searching" | "results" | "details" | "book"
  | "waiting" | "accepted" | "coming" | "arrived"
  | "started" | "completed" | "rating" | "coins" | "history";

const STAGES: { key: JourneyStage; label: string; desc: string; icon: LucideIcon }[] = [
  { key: "search",    label: "Search Ride",        desc: "Enter pickup, drop and preferences.",     icon: Search },
  { key: "searching", label: "AI Searching",       desc: "Matching you with the safest driver.",    icon: Sparkles },
  { key: "results",   label: "Ride Cards",         desc: "Live matches with match score & ETA.",    icon: ListChecks },
  { key: "details",   label: "Ride Details",       desc: "Driver, vehicle, fare, safety score.",    icon: FileText },
  { key: "book",      label: "Book Ride",          desc: "Confirm seat and fare split.",            icon: CalendarCheck },
  { key: "waiting",   label: "Waiting for Driver", desc: "Notifying nearby verified drivers.",      icon: Hourglass },
  { key: "accepted",  label: "Driver Accepted",    desc: "Aditi accepted your request.",            icon: UserCheck },
  { key: "coming",    label: "Driver Coming",      desc: "En route to pickup — 4 min away.",        icon: Car },
  { key: "arrived",   label: "Driver Arrived",     desc: "Look for KA-05-GR-4421 at North Gate.",   icon: MapPin },
  { key: "started",   label: "Ride Started",       desc: "Live tracking + trusted contacts.",       icon: PlayCircle },
  { key: "completed", label: "Ride Completed",     desc: "You reached Block A safely.",             icon: Flag },
  { key: "rating",    label: "Rate Ride",          desc: "How was Aditi's driving?",                icon: Star },
  { key: "coins",     label: "Green Coins Awarded",desc: "Green Coins and CO₂ saved are added to your trip.", icon: Coins },
  { key: "history",   label: "Ride History Updated",desc: "Added to your history & carbon log.",    icon: History },
];

export function RideJourneyTimeline({
  current = "coming",
  compact = false,
}: { current?: JourneyStage; compact?: boolean }) {
  const activeIdx = STAGES.findIndex((s) => s.key === current);

  return (
    <div className="relative">
      <div className="pointer-events-none absolute left-0 right-0 top-6 h-px bg-border md:top-7" aria-hidden />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-0 top-6 h-px bg-brand-gradient md:top-7"
        initial={{ width: 0 }}
        animate={{ width: `${(activeIdx / (STAGES.length - 1)) * 100}%` }}
        transition={{ duration: 0.8, ease: "easeOut" }}
      />
      <ol
        className={cn(
          "relative grid gap-4",
          compact ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7",
        )}
      >
        {STAGES.map((s, i) => {
          const state: "done" | "current" | "pending" =
            i < activeIdx ? "done" : i === activeIdx ? "current" : "pending";
          const Icon = s.icon;
          return (
            <motion.li
              key={s.key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.35 }}
              className="relative flex flex-col items-center text-center"
            >
              <motion.span
                animate={state === "current" ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                transition={{ duration: 1.6, repeat: state === "current" ? Infinity : 0 }}
                className={cn(
                  "relative grid h-12 w-12 place-items-center rounded-2xl ring-4 ring-background md:h-14 md:w-14",
                  state === "done" && "bg-brand-gradient text-white shadow-glow",
                  state === "current" && "bg-brand-gradient text-white shadow-glow",
                  state === "pending" && "bg-secondary text-muted-foreground",
                )}
              >
                <Icon className="h-5 w-5 md:h-6 md:w-6" />
                <AnimatePresence>
                  {state === "current" && (
                    <motion.span
                      key="ring"
                      className="absolute inset-0 rounded-2xl border-2 border-primary/50"
                      animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0, 0.6] }}
                      transition={{ duration: 1.8, repeat: Infinity }}
                    />
                  )}
                </AnimatePresence>
              </motion.span>
              <div className={cn("mt-2 text-[11px] font-semibold uppercase tracking-wider",
                state === "pending" ? "text-muted-foreground" : "text-foreground")}>
                {s.label}
              </div>
              {!compact && (
                <div className="mt-1 max-w-[140px] text-[11px] text-muted-foreground">{s.desc}</div>
              )}
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
