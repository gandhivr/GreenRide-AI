import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { LEADERS } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Trophy, TrendingUp, Leaf, ShieldCheck, Crown, Calendar, CalendarDays } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";

type TabKey = "riders" | "green" | "trusted" | "weekly" | "monthly";

const TABS: { key: TabKey; label: string; icon: React.ElementType; grad: string }[] = [
  { key: "riders", label: "Top Riders", icon: Trophy, grad: "from-amber-500 to-orange-500" },
  { key: "green", label: "Top Green Heroes", icon: Leaf, grad: "from-emerald-500 to-teal-500" },
  { key: "trusted", label: "Top Trusted", icon: ShieldCheck, grad: "from-sky-500 to-indigo-500" },
  { key: "weekly", label: "Weekly Winners", icon: Calendar, grad: "from-fuchsia-500 to-purple-500" },
  { key: "monthly", label: "Monthly Winners", icon: CalendarDays, grad: "from-rose-500 to-pink-500" },
];

function getBoard(tab: TabKey) {
  const rand = (seed: number) => ((Math.sin(seed) + 1) / 2) * 100;
  return LEADERS.map((u, i) => {
    const key = `${tab}-${i}`;
    const hash = key.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
    const base =
      tab === "riders" ? u.rides * 34 :
      tab === "green" ? u.points + Math.round(rand(hash) * 200) :
      tab === "trusted" ? 3500 + Math.round(rand(hash) * 900) :
      tab === "weekly" ? 180 + Math.round(rand(hash) * 120) :
      1200 + Math.round(rand(hash) * 700);
    return { ...u, score: base };
  })
    .sort((a, b) => b.score - a.score)
    .map((u, i) => ({ ...u, rank: i + 1 }));
}

function Podium({ users, grad }: { users: ReturnType<typeof getBoard>; grad: string }) {
  const order = [users[1], users[0], users[2]].filter(Boolean);
  const heights = ["h-32", "h-40", "h-28"];
  return (
    <div className="grid grid-cols-3 items-end gap-3">
      {order.map((u, i) => (
        <motion.div
          key={u.rank}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.05 * i }}
          className={`relative overflow-hidden rounded-3xl border border-white/40 bg-white/50 p-4 text-center backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] ${heights[i]}`}
        >
          <div className={`absolute inset-0 bg-gradient-to-b ${grad} opacity-15`} />
          <div className="relative flex flex-col items-center gap-1">
            {u.rank === 1 && <Crown className="h-5 w-5 text-amber-500" />}
            <div className={`grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br ${grad} text-sm font-bold text-white shadow-glow`}>{u.avatar}</div>
            <div className="text-xs font-bold">{u.name}</div>
            <div className="text-[10px] text-muted-foreground">#{u.rank}</div>
            <div className="text-lg font-black"><AnimatedCounter value={u.score} /></div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function LeaderboardPage() {
  const [tab, setTab] = useState<TabKey>("riders");
  const board = useMemo(() => getBoard(tab), [tab]);
  const active = TABS.find((t) => t.key === tab)!;

  return (
    <SectionPage
      title="Campus leaderboard"
      subtitle="Top green riders, trusted students and weekly champions."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Trophy className="h-3 w-3" /> Season 3</Badge>}
    >
      <GlassCard>
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const activeTab = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  activeTab
                    ? `border-transparent bg-gradient-to-r ${t.grad} text-white shadow-glow`
                    : "border-border/60 bg-card/60 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </GlassCard>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
          className="space-y-6"
        >
          <GlassCard glow>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Podium</div>
                <div className="text-lg font-black">{active.label}</div>
              </div>
              <Badge variant="outline"><TrendingUp className="mr-1 h-3 w-3" /> Live rankings</Badge>
            </div>
            <Podium users={board.slice(0, 3)} grad={active.grad} />
          </GlassCard>

          <GlassCard className="p-0">
            <div className="grid grid-cols-[40px_1fr_auto_auto_auto] items-center gap-4 border-b border-border/40 px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <div>#</div>
              <div>Rider</div>
              <div>Rides</div>
              <div>Trend</div>
              <div>Score</div>
            </div>
            {board.map((u, i) => (
              <motion.div
                key={u.rank}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25, delay: 0.02 * i }}
                className="grid grid-cols-[40px_1fr_auto_auto_auto] items-center gap-4 border-b border-border/40 px-5 py-3 last:border-b-0 hover:bg-white/40 dark:hover:bg-white/[0.03]"
              >
                <div className={`text-sm font-black ${u.rank <= 3 ? "text-primary" : "text-muted-foreground"}`}>#{u.rank}</div>
                <div className="flex items-center gap-3">
                  <div className={`grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br ${active.grad} text-xs font-bold text-white`}>{u.avatar}</div>
                  <div>
                    <div className="text-sm font-semibold">{u.name}</div>
                    <div className="text-xs text-muted-foreground">{u.college}</div>
                  </div>
                </div>
                <Badge variant="outline" className="text-xs">{u.rides}</Badge>
                <div className="flex items-center gap-1 text-xs text-primary"><TrendingUp className="h-3 w-3" /> {u.trend}</div>
                <div className="text-sm font-black tabular-nums">
                  <AnimatedCounter value={u.score} />
                </div>
              </motion.div>
            ))}
          </GlassCard>
        </motion.div>
      </AnimatePresence>
    </SectionPage>
  );
}

export const Route = createFileRoute("/student/_app/leaderboard")({
  component: LeaderboardPage,
});
