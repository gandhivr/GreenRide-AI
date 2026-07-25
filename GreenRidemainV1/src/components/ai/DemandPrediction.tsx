import { motion } from "framer-motion";
import { Sunrise, Sunset, Flame, TrendingUp } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { PremiumAreaChart } from "@/components/premium/PremiumCharts";

const CURVE = [
  { h: "6a", demand: 12 },
  { h: "7a", demand: 34 },
  { h: "8a", demand: 82 },
  { h: "9a", demand: 74 },
  { h: "12p", demand: 40 },
  { h: "3p", demand: 48 },
  { h: "5p", demand: 78 },
  { h: "6p", demand: 92 },
  { h: "8p", demand: 46 },
  { h: "10p", demand: 22 },
];

const HEAT = [
  { name: "North Gate Hostel", level: 92, tone: "from-rose-500 to-orange-500" },
  { name: "Engineering Block", level: 84, tone: "from-orange-500 to-amber-500" },
  { name: "Innovation Hub", level: 71, tone: "from-amber-500 to-yellow-400" },
  { name: "Sports Complex", level: 55, tone: "from-emerald-500 to-teal-500" },
  { name: "Library Lane", level: 41, tone: "from-teal-500 to-sky-500" },
  { name: "South Gate", level: 33, tone: "from-sky-500 to-indigo-500" },
];

export function DemandPrediction() {
  return (
    <GlassCard>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">AI Demand Prediction</div>
          <h3 className="mt-1 text-xl font-black">Tomorrow, across campus</h3>
        </div>
        <div className="inline-flex items-center gap-1 rounded-full bg-brand-gradient px-3 py-1 text-xs font-semibold text-white">
          <TrendingUp className="h-3 w-3" /> +18% vs today
        </div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 to-orange-500/10 p-4">
          <div className="flex items-center gap-2 text-amber-600"><Sunrise className="h-4 w-4" /><span className="text-xs font-bold uppercase tracking-wider">Morning rush</span></div>
          <div className="mt-1 text-2xl font-black">7:45 – 9:15 AM</div>
          <div className="mt-1 text-xs text-muted-foreground">Peak 82% · North Gate → Engineering</div>
        </div>
        <div className="rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-500/10 to-fuchsia-500/10 p-4">
          <div className="flex items-center gap-2 text-rose-600"><Sunset className="h-4 w-4" /><span className="text-xs font-bold uppercase tracking-wider">Evening rush</span></div>
          <div className="mt-1 text-2xl font-black">5:30 – 7:00 PM</div>
          <div className="mt-1 text-xs text-muted-foreground">Peak 92% · Blocks → Hostels</div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-border/50 bg-card/60 p-3 backdrop-blur-md">
        <PremiumAreaChart
          data={CURVE}
          dataKeys={[{ key: "demand", name: "Predicted demand", color: "oklch(0.6 0.17 158)" }]}
          height={180}
        />
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          <Flame className="h-3.5 w-3.5 text-rose-500" /> Popular areas · heat cards
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          {HEAT.map((h, i) => (
            <motion.div
              key={h.name}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: 0.04 * i }}
              className="relative overflow-hidden rounded-2xl border border-border/50 bg-card p-3"
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${h.tone} opacity-20`} />
              <div className="relative">
                <div className="text-sm font-semibold">{h.name}</div>
                <div className="mt-1 flex items-center justify-between">
                  <div className="text-xs text-muted-foreground">Heat</div>
                  <div className="text-lg font-black">{h.level}</div>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary/60">
                  <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${h.level}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.9, delay: 0.1 + 0.05 * i }}
                    className={`h-full bg-gradient-to-r ${h.tone}`}
                  />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </GlassCard>
  );
}