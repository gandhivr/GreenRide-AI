import { Link } from "@tanstack/react-router";
import { Leaf, Check } from "lucide-react";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function StepShell({
  role,
  steps,
  currentStep,
  title,
  subtitle,
  children,
  footer,
}: {
  role: "Student" | "Driver" | "Admin";
  steps: string[];
  currentStep: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-hero opacity-60" />
      <div className="pointer-events-none absolute -right-20 top-20 -z-10 h-96 w-96 rounded-full bg-primary/15 blur-[100px]" />

      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 pb-6 pt-[calc(1rem+var(--sat,3.25rem))] md:pt-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
            <Leaf className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">GreenRide<span className="text-primary">.AI</span></span>
        </Link>
        <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {role} onboarding
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-6 pb-[calc(4rem+var(--sab,3.75rem))] pt-4 md:grid-cols-[240px_1fr]">
        <ol className="hidden space-y-2 md:block">
          {steps.map((s, i) => {
            const done = i < currentStep;
            const active = i === currentStep;
            return (
              <motion.li
                key={s}
                initial={false}
                animate={{ opacity: 1, x: 0 }}
                className={cn(
                "flex items-center gap-3 rounded-2xl border p-3 text-sm transition-colors",
                active ? "border-primary/40 bg-emerald-soft text-foreground" : done ? "border-border/60 bg-card text-muted-foreground" : "border-border/60 bg-card/60 text-muted-foreground/60",
              )}>
                <span className={cn(
                  "grid h-7 w-7 place-items-center rounded-full text-xs font-bold",
                  done ? "bg-brand-gradient text-white" : active ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground",
                )}>
                  {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className="font-medium">{s}</span>
              </motion.li>
            );
          })}
        </ol>
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant md:p-10"
        >
          <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">Step {currentStep + 1} of {steps.length}</div>
          <h1 className="text-3xl font-black tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-6 border-t border-border/60 pt-6 text-center text-sm text-muted-foreground">{footer}</div>}
        </motion.div>
      </main>
    </div>
  );
}
