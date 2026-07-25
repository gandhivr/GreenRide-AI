import { motion } from "framer-motion";
import { Bus, Train, GraduationCap, ShieldCheck, MapPin, Navigation2 } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";

const POINTS = [
  { icon: Bus, label: "Nearest bus stop", detail: "Gate 3 stand · 180 m", eta: "2 min walk", tone: "text-amber-600 bg-amber-500/15" },
  { icon: Train, label: "Metro station", detail: "MIT Line · 640 m", eta: "7 min walk", tone: "text-sky-600 bg-sky-500/15" },
  { icon: GraduationCap, label: "College gate", detail: "Main Gate · 90 m", eta: "1 min walk", tone: "text-primary bg-emerald-soft" },
  { icon: ShieldCheck, label: "Safe pickup zone", detail: "CCTV + Security post", eta: "24×7 monitored", tone: "text-emerald-600 bg-emerald-500/15" },
];

export function SmartPickup() {
  return (
    <GlassCard>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Smart Pickup</div>
          <h3 className="mt-1 text-xl font-black">AI-recommended pickup points</h3>
        </div>
        <button className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/70 px-3 py-1.5 text-xs font-semibold text-primary backdrop-blur">
          <Navigation2 className="h-3 w-3" /> Navigate
        </button>
      </div>
      <div className="mt-5 grid gap-2.5">
        {POINTS.map((p, i) => {
          const Icon = p.icon;
          return (
            <motion.div
              key={p.label}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: 0.05 * i }}
              className="group flex items-center gap-3 rounded-2xl border border-border/40 bg-white/50 p-3 backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-primary/40 dark:bg-white/[0.03]"
            >
              <div className={`grid h-11 w-11 place-items-center rounded-xl ${p.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{p.label}</div>
                <div className="text-xs text-muted-foreground">{p.detail}</div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-primary">{p.eta}</div>
                <div className="flex items-center justify-end text-[10px] text-muted-foreground"><MapPin className="mr-0.5 h-2.5 w-2.5" /> Live</div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </GlassCard>
  );
}