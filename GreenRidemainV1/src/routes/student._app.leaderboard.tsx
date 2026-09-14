import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Trophy, Leaf, Crown, Sparkles } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import { apiRequest } from "@/lib/ride-api";

export interface LeaderboardUser {
  rank: number;
  displayName: string;
  points: number;
  role: string;
}

export const Route = createFileRoute("/student/_app/leaderboard")({
  component: LeaderboardPage,
});

function LeaderboardPage() {
  const [board, setBoard] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLeaderboard() {
      try {
        setLoading(true);
        const res = await apiRequest<{ leaderboard: LeaderboardUser[] }>("/leaderboard");
        if (res?.leaderboard) {
          setBoard(res.leaderboard);
        }
      } catch (err) {
        // Fallback
      } finally {
        setLoading(false);
      }
    }

    loadLeaderboard();
  }, []);

  const top3 = board.slice(0, 3);
  const rest = board.slice(3);

  return (
    <SectionPage
      title="Campus Leaderboard"
      subtitle="Top LJ University green riders derived from authentic backend points."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Trophy className="h-3 w-3" /> Season Rankings</Badge>}
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-muted-foreground animate-pulse">Loading campus leaderboard…</div>
      ) : board.length === 0 ? (
        <GlassCard className="py-12 text-center text-xs text-muted-foreground">
          No campus leaderboard rankings recorded yet. Complete green rides to earn points and claim top rank!
        </GlassCard>
      ) : (
        <div className="space-y-6">
          {/* Top 3 Podium */}
          {top3.length > 0 && (
            <GlassCard glow>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Podium</div>
                  <div className="text-lg font-black">Top Campus Champions</div>
                </div>
                <Badge variant="outline"><Sparkles className="mr-1 h-3 w-3" /> Authentic Points</Badge>
              </div>

              <div className="grid grid-cols-3 items-end gap-3">
                {top3.map((u) => (
                  <motion.div
                    key={u.rank}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`relative overflow-hidden rounded-3xl border border-border/60 bg-card p-4 text-center ${
                      u.rank === 1 ? "h-40 border-primary/40 bg-emerald-soft/30 shadow-glow" : "h-32"
                    }`}
                  >
                    <div className="flex flex-col items-center gap-1">
                      {u.rank === 1 && <Crown className="h-5 w-5 text-amber-500" />}
                      <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white uppercase">
                        {u.displayName.slice(0, 2)}
                      </div>
                      <div className="text-xs font-bold truncate max-w-[100px]">{u.displayName}</div>
                      <div className="text-[10px] text-muted-foreground">Rank #{u.rank}</div>
                      <div className="text-base font-black text-primary">
                        <AnimatedCounter value={u.points} suffix=" pts" />
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </GlassCard>
          )}

          {/* Full Rankings List */}
          <GlassCard className="p-0 overflow-hidden">
            <div className="grid grid-cols-[50px_1fr_auto] items-center gap-4 border-b border-border/60 px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <div>Rank</div>
              <div>Student / Driver</div>
              <div>Green Points</div>
            </div>
            {board.map((u) => (
              <div
                key={u.rank}
                className="grid grid-cols-[50px_1fr_auto] items-center gap-4 border-b border-border/60 px-5 py-3.5 last:border-b-0 hover:bg-secondary/30"
              >
                <div className={`text-sm font-black ${u.rank <= 3 ? "text-primary" : "text-muted-foreground"}`}>
                  #{u.rank}
                </div>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white uppercase">
                    {u.displayName.slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{u.displayName}</div>
                    <div className="text-[10px] text-muted-foreground capitalize">{u.role}</div>
                  </div>
                </div>
                <div className="text-sm font-black text-emerald-500 tabular-nums">
                  <AnimatedCounter value={u.points} suffix=" pts" />
                </div>
              </div>
            ))}
          </GlassCard>
        </div>
      )}
    </SectionPage>
  );
}
