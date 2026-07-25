import * as Icons from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Role } from "@/lib/greenride-roles";
import { ROLES } from "@/lib/greenride-roles";
import { cn } from "@/lib/utils";

export function QuickActions({ role, columns = 4 }: { role: Role; columns?: number }) {
  const cfg = ROLES[role];
  return (
    <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold">Quick actions</div>
          <div className="text-xs text-muted-foreground">One-tap {cfg.label.toLowerCase()} commands</div>
        </div>
      </div>
      <div className={cn("mt-4 grid gap-2", columns === 3 ? "grid-cols-3" : columns === 5 ? "grid-cols-2 md:grid-cols-5" : "grid-cols-2 md:grid-cols-4")}>
        {cfg.quickActions.map((q) => {
          const IconC = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[q.icon] ?? Icons.Zap;
          const isSOS = q.label === "SOS";
          const Content = (
            <div
              className={cn(
                "group flex h-full flex-col justify-between rounded-2xl border p-4 transition-all hover:-translate-y-0.5",
                isSOS
                  ? "border-destructive/30 bg-destructive/10 hover:border-destructive/60"
                  : "border-border/60 bg-secondary/40 hover:border-primary/40 hover:bg-emerald-soft",
              )}
            >
              <IconC className={cn("h-5 w-5", isSOS ? "text-destructive" : "text-primary")} />
              <div className={cn("mt-3 text-sm font-semibold", isSOS && "text-destructive")}>{q.label}</div>
            </div>
          );
          return q.href ? (
            <Link key={q.label} to={q.href}>{Content}</Link>
          ) : (
            <button key={q.label} type="button" className="text-left">{Content}</button>
          );
        })}
      </div>
    </div>
  );
}
