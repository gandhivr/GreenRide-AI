import type { ReactNode } from "react";
import { PageHeader } from "@/components/app/parts";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export function SectionPage({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-8"
    >
      <PageHeader title={title} subtitle={subtitle} action={action} />
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-8"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export function DataTable<T extends { id: string | number }>({
  columns,
  rows,
  render,
}: {
  columns: string[];
  rows: T[];
  render: (row: T) => ReactNode[];
}) {
  return (
    <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
      <div className="grid border-b border-border/60 bg-secondary/40 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground"
        style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
        {columns.map((c) => <div key={c}>{c}</div>)}
      </div>
      <div className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.id} className="grid items-center px-5 py-4 text-sm"
            style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
            {render(r).map((cell, i) => <div key={i}>{cell}</div>)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function InfoCard({ title, subtitle, children, className }: { title: string; subtitle?: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-3xl border border-border/60 bg-card p-6 shadow-elegant", className)}>
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-sm font-semibold">{title}</div>
          {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
