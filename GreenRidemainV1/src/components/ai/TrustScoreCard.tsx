import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, ChevronDown, CheckCircle2, Clock, Ban, BadgeCheck,
  Smile, Star, Leaf,
} from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { PremiumRadial } from "@/components/premium/PremiumCharts";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

type Metric = {
  key: string;
  label: string;
  value: number; // 0-100
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
};

const METRICS: Metric[] = [
  { key: "completion", label: "Ride Completion", value: 98, detail: "142 of 145 rides completed", icon: CheckCircle2, tone: "text-emerald-600 bg-emerald-500/15" },
  { key: "cancel", label: "Cancellation Rate", value: 96, detail: "Only 3% cancellations · very low", icon: Ban, tone: "text-rose-500 bg-rose-500/15" },
  { key: "onTime", label: "On Time", value: 94, detail: "Avg arrival · 1.2 min early", icon: Clock, tone: "text-sky-600 bg-sky-500/15" },
  { key: "verify", label: "Verification", value: 100, detail: "ID · Vehicle · College verified", icon: BadgeCheck, tone: "text-primary bg-emerald-soft" },
  { key: "behavior", label: "Behaviour", value: 95, detail: "0 reports · polite feedback", icon: Smile, tone: "text-amber-600 bg-amber-500/15" },
  { key: "reviews", label: "Reviews", value: 97, detail: "4.9 rating from 128 riders", icon: Star, tone: "text-yellow-600 bg-yellow-500/15" },
  { key: "green", label: "Green Contribution", value: 92, detail: "48 kg CO₂ saved this month", icon: Leaf, tone: "text-emerald-600 bg-emerald-500/15" },
];

export function TrustScoreCard({ score = 96 }: { score?: number }) {
  const [open, setOpen] = useState(true);
  return (
    <GlassCard className="relative overflow-hidden p-6 md:p-8" glow>
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
      <div
        onClick={() => setOpen(!open)}
        className="relative flex cursor-pointer flex-col sm:flex-row items-start sm:items-center gap-6 text-left"
      >
        <div className="shrink-0 self-center sm:self-auto">
          <PremiumRadial value={score} label="Trust" size={110} />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-emerald-soft px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">
            <ShieldCheck className="h-3.5 w-3.5" /> Campus Trust Score
          </div>
          <h3 className="text-2xl font-black tracking-tight text-foreground leading-snug">Top 4% on campus</h3>
          <p className="text-xs font-medium text-muted-foreground leading-relaxed py-1.5 block">
            Composed of 7 verified safety & behavioral signals · click to toggle breakdown
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft px-2.5 py-0.5 text-xs font-semibold text-primary"><CheckCircle2 className="mr-1 h-3 w-3 inline" /> Verified Student</Badge>
            <Badge variant="outline" className="px-2.5 py-0.5 text-xs">Low Cancels</Badge>
            <Badge variant="outline" className="px-2.5 py-0.5 text-xs">On-Time Arrival</Badge>
          </div>
        </div>
        <motion.div
          animate={{ rotate: open ? 180 : 0 }}
          className="shrink-0 rounded-full border border-border/80 bg-card/90 p-2.5 shadow-sm hover:border-primary/40 transition-colors self-start sm:self-center"
        >
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </motion.div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden"
          >
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {METRICS.map((m, i) => {
                const Icon = m.icon;
                return (
                  <motion.div
                    key={m.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="flex flex-col justify-between rounded-2xl border border-border/60 bg-card/80 p-4 shadow-subtle backdrop-blur-md hover:border-primary/30 transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-bold ${m.tone}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-foreground">{m.label}</span>
                          <span className="text-sm font-black text-primary">{m.value}</span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium leading-normal py-0.5 text-muted-foreground">{m.detail}</p>
                      </div>
                    </div>
                    <div className="mt-3.5">
                      <Progress value={m.value} className="h-2 rounded-full" />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassCard>
  );
}
