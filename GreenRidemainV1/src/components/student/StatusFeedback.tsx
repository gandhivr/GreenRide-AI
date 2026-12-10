import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, XCircle, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type FeedbackKind = "success" | "error" | "loading" | "warning" | null;

const CONFIG = {
  success: { icon: CheckCircle2, ring: "ring-primary/30", bg: "bg-emerald-soft text-primary" },
  error: { icon: XCircle, ring: "ring-destructive/30", bg: "bg-destructive/10 text-destructive" },
  loading: { icon: Loader2, ring: "ring-primary/30", bg: "bg-emerald-soft text-primary" },
  warning: { icon: AlertCircle, ring: "ring-warning/40", bg: "bg-warning/15 text-warning" },
} as const;

export function StatusFeedback({
  kind,
  title,
  message,
  className,
}: {
  kind: FeedbackKind;
  title?: string;
  message?: string;
  className?: string;
}) {
  // C10: errors interrupt the screen reader (assertive); success/progress wait for a pause (polite).
  const assertive = kind === "error" || kind === "warning";
  return (
    <AnimatePresence mode="wait">
      {kind && (
        <motion.div
          key={kind + (title ?? "")}
          role={assertive ? "alert" : "status"}
          aria-live={assertive ? "assertive" : "polite"}
          aria-atomic="true"
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={{ duration: 0.25 }}
          className={cn(
            "flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-3 ring-1",
            CONFIG[kind].ring,
            className,
          )}
        >
          <div className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", CONFIG[kind].bg)}>
            {(() => {
              const I = CONFIG[kind].icon;
              return <I className={cn("h-4 w-4", kind === "loading" && "animate-spin")} />;
            })()}
          </div>
          <div className="min-w-0">
            {title && <div className="text-sm font-semibold">{title}</div>}
            {message && <div className="text-xs text-muted-foreground">{message}</div>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}