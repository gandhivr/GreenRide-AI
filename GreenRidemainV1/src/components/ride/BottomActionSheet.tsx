import { motion, AnimatePresence } from "framer-motion";
import { useState, type ReactNode } from "react";
import { ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  defaultExpanded?: boolean;
  className?: string;
};

/** Uber-style dockable bottom sheet. Two states: peek + expanded. */
export function BottomActionSheet({
  title, subtitle, actions, children, defaultExpanded = true, className,
}: Props) {
  const [open, setOpen] = useState(defaultExpanded);

  return (
    <motion.aside
      initial={{ y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 180, damping: 22 }}
      className={cn(
        "relative rounded-3xl border border-border/60 bg-card/95 shadow-elegant backdrop-blur",
        className,
      )}
    >
      {/* Drag handle */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-center pt-2"
        aria-label={open ? "Collapse" : "Expand"}
      >
        <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30 transition-colors hover:bg-muted-foreground/50" />
      </button>

      <div className="flex items-center justify-between gap-3 px-5 pt-3">
        <div className="min-w-0">
          {title && <div className="truncate text-sm font-semibold">{title}</div>}
          {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          <button
            onClick={() => setOpen((v) => !v)}
            className="grid h-8 w-8 place-items-center rounded-full bg-secondary hover:bg-secondary/70"
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-4 px-5 pb-5 pt-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
