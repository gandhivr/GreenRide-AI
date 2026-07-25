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
  { key: "reviews", label: "Reviews", value: 97, detail: "4.9★ from 128 riders", icon: Star, tone: "text-yellow-600 bg-yellow-500/15" },
  { key: "green", label: "Green Contribution", value: 92, detail: "48 kg CO₂ saved this month", icon: Leaf, tone: "text-emerald-600 bg-emerald-500/15" },
];

export function TrustScoreCard({ score = 96 }: { score?: number }) {
  const [open, setOpen] = useState(true);
  return (
    <GlassCard className="relative" glow>
      <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
      <button
        onClick={() => setOpen(!open)}
        className="relative flex w-full items-center gap-5 text-left"
      >
        <PremiumRadial value={score} label="Trust" size={128} />
        <div className="flex-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-emerald-soft px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
            <ShieldCheck className="h-3 w-3" /> Trust Score
          </div>
          <h3 className="mt-2 text-2xl font-black tracking-tight">Top 4% on campus</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Composed of 7 signals · click to expand full breakdown
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">Verified</Badge>
            <Badge variant="outline" className="text-xs">Low cancels</Badge>
            <Badge variant="outline" className="text-xs">On-time</Badge>
          </div>
        </div>
        <motion.div animate={{ rotate: open ? 180 : 0 }} className="shrink-0 rounded-full border border-border bg-card p-2">
          <ChevronDown className="h-4 w-4" />
        </motion.div>
      </button>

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
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {METRICS.map((m, i) => {
                const Icon = m.icon;
                return (
                  <motion.div
                    key={m.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="rounded-2xl border border-border/50 bg-card/70 p-4 backdrop-blur-md"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`grid h-9 w-9 place-items-center rounded-xl ${m.tone}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-baseline justify-between">
                          <div className="text-sm font-semibold">{m.label}</div>
                          <div className="text-sm font-black text-primary">{m.value}</div>
                        </div>
                        <div className="text-[11px] text-muted-foreground">{m.detail}</div>
                      </div>
                    </div>
                    <Progress value={m.value} className="mt-3 h-1.5" />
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
