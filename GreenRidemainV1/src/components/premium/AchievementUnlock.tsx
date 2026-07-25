import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Award, Sparkles, X } from "lucide-react";

export type Achievement = {
  name: string;
  desc: string;
  color: string;
  earned: boolean;
};

export const ACHIEVEMENTS: Achievement[] = [
  { name: "Eco Hero", desc: "Saved 40+ kg CO₂", earned: true, color: "from-emerald-500 to-teal-500" },
  { name: "Trusted Driver", desc: "Trust score 95+", earned: true, color: "from-sky-500 to-indigo-500" },
  { name: "Campus Champion", desc: "Top 10 leaderboard", earned: false, color: "from-fuchsia-500 to-purple-600" },
  { name: "Gold Rider", desc: "50 five-star trips", earned: true, color: "from-yellow-500 to-amber-500" },
  { name: "100 Ride Club", desc: "100 shared rides", earned: true, color: "from-amber-500 to-orange-500" },
  { name: "500 Ride Club", desc: "500 shared rides", earned: false, color: "from-rose-500 to-pink-600" },
  { name: "Carbon Saver", desc: "Prevented 25 kg", earned: true, color: "from-lime-500 to-emerald-500" },
];

export function AchievementGrid({ items = ACHIEVEMENTS, onUnlock }: { items?: Achievement[]; onUnlock?: (a: Achievement) => void }) {
  return (
    <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-4">
      {items.map((b, i) => (
        <motion.button
          type="button"
          key={b.name}
          onClick={() => b.earned && onUnlock?.(b)}
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true }}
          whileHover={b.earned ? { y: -3 } : {}}
          transition={{ duration: 0.4, delay: 0.04 * i }}
          className={`relative overflow-hidden rounded-2xl border p-5 text-left transition-all ${
            b.earned
              ? "border-primary/30 bg-white/60 backdrop-blur-md dark:bg-white/[0.04] hover:shadow-glow"
              : "border-dashed border-border/60 bg-secondary/30 opacity-70"
          }`}
        >
          {b.earned && <div className={`absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${b.color} opacity-30 blur-2xl`} />}
          <div className={`relative grid h-12 w-12 place-items-center rounded-2xl ${b.earned ? `bg-gradient-to-br ${b.color} text-white shadow-glow` : "bg-secondary text-muted-foreground"}`}>
            <Award className="h-5 w-5" />
          </div>
          <div className="relative mt-4 text-sm font-bold">{b.name}</div>
          <div className="relative text-xs text-muted-foreground">{b.desc}</div>
          <div className={`relative mt-3 text-[10px] font-bold uppercase tracking-widest ${b.earned ? "text-primary" : "text-muted-foreground"}`}>
            {b.earned ? "Unlocked · tap to view" : "Locked"}
          </div>
        </motion.button>
      ))}
    </div>
  );
}

export function AchievementUnlockModal({ achievement, onClose }: { achievement: Achievement | null; onClose: () => void }) {
  const [confetti, setConfetti] = useState<{ x: number; d: number; c: string }[]>([]);

  useEffect(() => {
    if (!achievement) return;
    const items = Array.from({ length: 22 }).map(() => ({
      x: Math.random() * 100,
      d: Math.random() * 0.6,
      c: ["#10b981", "#0ea5e9", "#f59e0b", "#ec4899", "#8b5cf6"][Math.floor(Math.random() * 5)],
    }));
    setConfetti(items);
  }, [achievement]);

  return (
    <AnimatePresence>
      {achievement && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 grid place-items-center bg-background/70 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {confetti.map((p, i) => (
              <motion.span
                key={i}
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: "100vh", opacity: [0, 1, 0], rotate: 720 }}
                transition={{ duration: 2.4 + p.d, delay: p.d, ease: "easeIn" }}
                className="absolute top-0 h-2 w-2 rounded-sm"
                style={{ left: `${p.x}%`, background: p.c }}
              />
            ))}
          </div>
          <motion.div
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            initial={{ scale: 0.7, opacity: 0, y: 30 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", stiffness: 240, damping: 22 }}
            className="relative w-full max-w-sm overflow-hidden rounded-3xl border border-white/40 bg-card p-8 text-center shadow-glow dark:border-white/10"
          >
            <button onClick={onClose} className="absolute right-3 top-3 rounded-full p-1.5 text-muted-foreground hover:bg-secondary">
              <X className="h-4 w-4" />
            </button>
            <div className={`absolute -inset-24 -z-0 bg-gradient-to-br ${achievement.color} opacity-20 blur-3xl`} />
            <div className="relative">
              <div className="mx-auto inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                <Sparkles className="h-3 w-3" /> Achievement unlocked
              </div>
              <motion.div
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.15 }}
                className={`mx-auto mt-5 grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br ${achievement.color} text-white shadow-glow`}
              >
                <Award className="h-12 w-12" />
              </motion.div>
              <h3 className="mt-5 text-2xl font-black">{achievement.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{achievement.desc}</p>
              <div className="mt-6 rounded-2xl bg-emerald-soft p-3 text-xs text-primary">
                +50 Green Coins · shared to your community
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
