import { motion } from "framer-motion";
import { Sparkles, MapPin, Clock, Route, ShieldCheck, Zap } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { PremiumRadial } from "@/components/premium/PremiumCharts";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";

const REASONS = [
  { icon: Route, label: "Same route", detail: "98% overlap with your usual path", tone: "bg-emerald-500/15 text-emerald-600" },
  { icon: MapPin, label: "Pickup 250 m away", detail: "3 min walk from your hostel", tone: "bg-sky-500/15 text-sky-600" },
  { icon: Clock, label: "Leaves in 6 minutes", detail: "Perfectly matches your calendar", tone: "bg-amber-500/15 text-amber-600" },
  { icon: ShieldCheck, label: "High trust driver", detail: "Trust score 96 · 142 verified rides", tone: "bg-primary/15 text-primary" },
];

export function AIMatchScore({ score = 98 }: { score?: number }) {
  return (
    <GlassCard className="relative">
      <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/25 blur-3xl" />
      <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-emerald-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-primary">
            <Sparkles className="h-3 w-3" /> AI Match Score
          </div>
          <h3 className="mt-3 text-2xl font-black tracking-tight">Aditi Sharma → Block A</h3>
          <p className="mt-1 text-sm text-muted-foreground">Our model ranks this the #1 ride for you right now.</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="text-5xl font-black leading-none text-primary">
              <AnimatedCounter value={score} suffix="%" />
            </div>
            <div className="text-xs font-medium text-muted-foreground">
              <div className="flex items-center gap-1 text-primary"><Zap className="h-3 w-3" /> Confidence: very high</div>
              <div>Better than 96% of matches today</div>
            </div>
          </div>
        </div>
        <PremiumRadial value={score} label="Match" />
      </div>

      <div className="relative mt-6 grid gap-3 md:grid-cols-2">
        {REASONS.map((r, i) => {
          const Icon = r.icon;
          return (
            <motion.div
              key={r.label}
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: 0.05 * i }}
              className="flex items-start gap-3 rounded-2xl border border-border/50 bg-card/60 p-3 backdrop-blur-md"
            >
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${r.tone}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold">{r.label}</div>
                <div className="text-xs text-muted-foreground">{r.detail}</div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </GlassCard>
  );
}