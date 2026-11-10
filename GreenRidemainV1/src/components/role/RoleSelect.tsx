import { Link } from "@tanstack/react-router";
import { Leaf, ArrowRight, ShieldCheck, Sparkles, GraduationCap, Car } from "lucide-react";
import { ROLES, type Role } from "@/lib/greenride-roles";
import { cn } from "@/lib/utils";

const ICONS = { GraduationCap, Car, ShieldCheck };

export function RoleSelect({ mode }: { mode: "login" | "register" }) {
  const title = mode === "login" ? "Welcome back to GreenRide" : "Join GreenRide AI";
  const sub = mode === "login" ? "Choose how you want to sign in." : "Choose the role that fits you best.";

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-hero opacity-70" />
      <div className="pointer-events-none absolute -left-32 top-40 -z-10 h-96 w-96 rounded-full bg-primary/20 blur-[120px]" />
      <div className="pointer-events-none absolute -right-32 bottom-10 -z-10 h-96 w-96 rounded-full bg-info/20 blur-[120px]" />

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 pb-6 pt-safe-4 md:pt-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
            <Leaf className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">GreenRide<span className="text-primary">.AI</span></span>
        </Link>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Back to home</Link>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-24 pt-6 md:pt-14">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-primary/20 bg-emerald-soft px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" /> {mode === "login" ? "Sign in" : "Create your account"}
          </div>
          <h1 className="mt-5 text-4xl font-black tracking-tight md:text-5xl">{title}</h1>
          <p className="mt-3 text-muted-foreground">{sub}</p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {(Object.keys(ROLES) as Role[]).map((k) => {
            const r = ROLES[k];
            const Icon = ICONS[r.icon as keyof typeof ICONS] ?? GraduationCap;
            const to = k === "admin"
              ? "/admin/login"
              : `/${k}/${mode}`;
            return (
              <Link
                key={k}
                to={to}
                className={cn(
                  "group relative flex flex-col overflow-hidden rounded-3xl border border-border/60 bg-card p-6 text-left shadow-elegant transition-all",
                  "hover:-translate-y-1 hover:border-primary/40 hover:shadow-glow",
                )}
              >
                <div className={cn("pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r opacity-90", r.accent)} />
                <div className="flex items-center gap-3">
                  <div className={cn("grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-glow transition-transform group-hover:scale-105", r.accent)}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="text-3xl leading-none">{r.emoji}</div>
                </div>
                <div className="mt-6">
                  <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{r.tagline}</div>
                  <div className="mt-1 text-2xl font-black tracking-tight">{r.label}</div>
                  <p className="mt-2 text-sm text-muted-foreground">{r.description}</p>
                </div>
                <ul className="mt-5 space-y-1.5 text-sm">
                  {r.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2 text-muted-foreground">
                      <span className={cn("h-1.5 w-1.5 rounded-full bg-gradient-to-r", r.accent)} />
                      {b}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex items-center justify-between border-t border-border/60 pt-4 text-sm font-semibold text-primary">
                  {mode === "login" ? `Sign in as ${r.label}` : `Continue as ${r.label}`}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mt-14 flex flex-wrap items-center justify-center gap-6 text-xs text-muted-foreground">
          <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> Verified student network</span>
          <span>·</span>
          <span>End-to-end encrypted</span>
          <span>·</span>
          <span>SSO across 40+ campuses</span>
        </div>
      </main>
    </div>
  );
}
