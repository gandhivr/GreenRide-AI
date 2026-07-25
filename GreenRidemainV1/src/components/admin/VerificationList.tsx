import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle } from "lucide-react";

export type VerificationItem = {
  id: string;
  primary: string;
  secondary: string;
  avatar: ReactNode;
  badge: ReactNode;
};

export function VerificationList({ items }: { items: VerificationItem[] }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
      {items.map((p, i) => (
        <motion.div
          key={p.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 * i }}
          className={`group grid grid-cols-[1fr_auto] items-center gap-3 p-4 transition-colors hover:bg-secondary/30 sm:grid-cols-[1fr_auto_auto_auto] sm:gap-4 sm:p-5 ${i < items.length - 1 ? "border-b border-border/60" : ""}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{p.avatar}</div>
            <div className="min-w-0"><div className="truncate text-sm font-semibold">{p.primary}</div><div className="truncate text-xs text-muted-foreground">{p.secondary}</div></div>
          </div>
          <div className="hidden sm:block">{p.badge}</div>
          <Button size="sm" variant="outline" className="hidden border-destructive/30 text-destructive hover:bg-destructive/10 sm:inline-flex"><XCircle className="mr-1 h-4 w-4" /> Reject</Button>
          <Button size="sm" className="bg-brand-gradient text-brand-foreground shadow-sm"><CheckCircle2 className="mr-1 h-4 w-4" /> Approve</Button>
        </motion.div>
      ))}
    </div>
  );
}

export { Badge };