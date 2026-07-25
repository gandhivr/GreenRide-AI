import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";

export function AdminStatTile({
  label,
  value,
  suffix,
  prefix,
  decimals,
  delta,
  icon,
  tone = "default",
  delay = 0,
}: {
  label: string;
  value: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  delta?: string;
  icon?: ReactNode;
  tone?: "default" | "brand" | "warning" | "danger" | "info";
  delay?: number;
}) {
  const tones = {
    default: "bg-card-gradient",
    brand: "bg-brand-gradient text-brand-foreground",
    warning: "bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-500/10 dark:to-orange-500/10",
    danger: "bg-gradient-to-br from-rose-50 to-red-100 dark:from-rose-500/10 dark:to-red-500/10",
    info: "bg-gradient-to-br from-sky-50 to-indigo-100 dark:from-sky-500/10 dark:to-indigo-500/10",
  } as const;
  const iconBg = {
    default: "bg-emerald-soft text-primary",
    brand: "bg-white/15 text-white",
    warning: "bg-amber-500/15 text-amber-600",
    danger: "bg-rose-500/15 text-rose-600",
    info: "bg-sky-500/15 text-sky-600",
  } as const;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className={cn(
        "group relative overflow-hidden rounded-3xl border border-border/60 p-5 shadow-elegant",
        tones[tone],
      )}
    >
      <div className="flex items-center justify-between">
        <div className={cn("text-[10px] font-semibold uppercase tracking-widest", tone === "brand" ? "text-white/80" : "text-muted-foreground")}>{label}</div>
        {icon && <div className={cn("grid h-9 w-9 place-items-center rounded-xl transition-transform group-hover:scale-110", iconBg[tone])}>{icon}</div>}
      </div>
      <div className="mt-3 text-3xl font-black tracking-tight">
        <AnimatedCounter value={value} prefix={prefix} suffix={suffix} decimals={decimals} />
      </div>
      {delta && (
        <div className={cn("mt-1 text-xs font-medium", tone === "brand" ? "text-white/85" : "text-primary")}>{delta}</div>
      )}
      <div className="pointer-events-none absolute -right-8 -bottom-8 h-24 w-24 rounded-full bg-white/10 blur-2xl" />
    </motion.div>
  );
}