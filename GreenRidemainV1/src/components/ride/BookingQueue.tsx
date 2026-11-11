import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { Loader2, UserX, UserCheck, Car, Hourglass, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type Attempt = {
  name: string;
  avatar: string;
  vehicle: string;
  eta: string;
  outcome: "rejected" | "accepted";
};

const DEFAULT_QUEUE: Attempt[] = [
  { name: "Driver A · Rahul K.",  avatar: "RK", vehicle: "Tesla Model 3",  eta: "5 min",  outcome: "rejected" },
  { name: "Driver B · Aditi S.",  avatar: "AS", vehicle: "Hyundai Ioniq",  eta: "4 min",  outcome: "accepted" },
];

type Phase = "searching" | "found" | "waiting" | "accepted";

export function BookingQueue({
  queue = DEFAULT_QUEUE,
  onAccepted,
}: {
  queue?: Attempt[];
  onAccepted?: (a: Attempt) => void;
}) {
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>("searching");
  const [attempts, setAttempts] = useState<Attempt[]>([]);

  useEffect(() => {
    if (i >= queue.length) return;
    const a = queue[i];

    const t1 = setTimeout(() => setPhase("found"), 1200);
    const t2 = setTimeout(() => setPhase("waiting"), 2600);
    const t3 = setTimeout(() => {
      if (a.outcome === "accepted") {
        setPhase("accepted");
        setAttempts((prev) => [...prev, a]);
        onAccepted?.(a);
      } else {
        setAttempts((prev) => [...prev, a]);
        setPhase("searching");
        setI((n) => n + 1);
      }
    }, 4400);

    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [i, queue, onAccepted]);

  const active = queue[Math.min(i, queue.length - 1)];

  return (
    <div className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold">Finding your driver</div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-primary">
          <Sparkles className="h-3 w-3" /> Smart queue
        </div>
      </div>

      {/* Active status card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${i}-${phase}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.3 }}
          className={cn(
            "mt-4 relative overflow-hidden rounded-2xl border p-4",
            phase === "accepted"
              ? "border-primary/30 bg-emerald-soft"
              : "border-border/70 bg-secondary/40",
          )}
        >
          {phase !== "accepted" && (
            <motion.span
              aria-hidden
              className="absolute inset-y-0 -left-1 w-1 bg-brand-gradient"
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            />
          )}
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
              {active.avatar}
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold">
                {phase === "searching" && "Searching another driver…"}
                {phase === "found" && `${active.name} found`}
                {phase === "waiting" && "Waiting for response…"}
                {phase === "accepted" && "Driver accepted request"}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <Car className="h-3 w-3" /> {active.vehicle} · ETA {active.eta}
              </div>
            </div>
            <StatusIcon phase={phase} />
          </div>

          <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/60">
            <motion.div
              key={`${i}-bar-${phase}`}
              className={cn(
                "h-full rounded-full",
                phase === "accepted" ? "bg-primary" : "bg-brand-gradient",
              )}
              initial={{ width: "5%" }}
              animate={{
                width:
                  phase === "searching" ? "25%" :
                  phase === "found"     ? "55%" :
                  phase === "waiting"   ? "85%" : "100%",
              }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
          </div>
        </motion.div>
      </AnimatePresence>

      {/* History */}
      {attempts.length > 0 && (
        <ul className="mt-4 space-y-2">
          {attempts.map((a, idx) => (
            <motion.li
              key={idx}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-3 rounded-xl bg-secondary/40 px-3 py-2 text-xs"
            >
              {a.outcome === "accepted" ? (
                <UserCheck className="h-3.5 w-3.5 text-primary" />
              ) : (
                <UserX className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <span className="flex-1 truncate">
                {a.name} · {a.vehicle}
              </span>
              <span className={a.outcome === "accepted" ? "font-semibold text-primary" : "text-muted-foreground"}>
                {a.outcome === "accepted" ? "Accepted" : "Rejected"}
              </span>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatusIcon({ phase }: { phase: Phase }) {
  if (phase === "accepted") return <UserCheck className="h-5 w-5 text-primary" />;
  if (phase === "waiting")  return <Hourglass className="h-5 w-5 text-primary" />;
  return <Loader2 className="h-5 w-5 animate-spin text-primary" />;
}
