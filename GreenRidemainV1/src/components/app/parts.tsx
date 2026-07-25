import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-black tracking-tight md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  delta,
  icon,
  positive = true,
  tone = "default",
}: {
  label: string;
  value: string;
  delta?: string;
  icon?: ReactNode;
  positive?: boolean;
  tone?: "default" | "brand";
}) {
  return (
    <div className={cn(
      "rounded-3xl border border-border/60 p-5 shadow-elegant transition-transform hover:-translate-y-0.5",
      tone === "brand" ? "bg-brand-gradient text-brand-foreground" : "bg-card-gradient",
    )}>
      <div className="flex items-center justify-between">
        <div className={cn("text-xs uppercase tracking-widest", tone === "brand" ? "text-white/80" : "text-muted-foreground")}>{label}</div>
        {icon && (
          <div className={cn(
            "grid h-9 w-9 place-items-center rounded-xl",
            tone === "brand" ? "bg-white/15 text-white" : "bg-emerald-soft text-primary",
          )}>{icon}</div>
        )}
      </div>
      <div className="mt-3 text-3xl font-black tracking-tight">{value}</div>
      {delta && (
        <div className={cn("mt-1 text-xs font-medium", tone === "brand" ? "text-white/85" : positive ? "text-primary" : "text-destructive")}>
          {delta}
        </div>
      )}
    </div>
  );
}

export function Sparkline({ data, className }: { data: number[]; className?: string }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const w = 240;
  const h = 60;
  const step = w / (data.length - 1);
  const path = data
    .map((v, i) => {
      const x = i * step;
      const y = h - ((v - min) / (max - min || 1)) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const area = `${path} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("w-full", className)} preserveAspectRatio="none">
      <defs>
        <linearGradient id="spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#spark)" />
      <path d={path} fill="none" stroke="var(--color-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Bars({ data, labels }: { data: number[]; labels: string[] }) {
  const max = Math.max(...data);
  return (
    <div className="flex h-40 items-end gap-3">
      {data.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-2">
          <div
            className="w-full rounded-t-xl bg-brand-gradient transition-all hover:opacity-90"
            style={{ height: `${(v / max) * 100}%`, minHeight: 8 }}
            title={`${labels[i]}: ${v}`}
          />
          <div className="text-[10px] font-medium text-muted-foreground">{labels[i]}</div>
        </div>
      ))}
    </div>
  );
}
