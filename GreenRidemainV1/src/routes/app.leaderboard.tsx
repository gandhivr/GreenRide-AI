import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { LEADERS } from "@/lib/greenride-data";
import { Trophy, TrendingUp, Crown, Medal, Leaf } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/app/leaderboard")({
  component: Leaderboard,
});

function Leaderboard() {
  const [first, second, third] = LEADERS;
  return (
    <div className="space-y-8">
      <PageHeader title="Leaderboard" subtitle="The greenest, most trusted riders across your campus." />

      <div className="grid gap-4 md:grid-cols-3">
        <PodiumCard {...second} tone="silver" icon={<Medal className="h-5 w-5" />} />
        <PodiumCard {...first} tone="gold" icon={<Crown className="h-5 w-5" />} first />
        <PodiumCard {...third} tone="bronze" icon={<Medal className="h-5 w-5" />} />
      </div>

      <div className="rounded-3xl border border-border/60 bg-card shadow-elegant">
        <div className="flex items-center justify-between border-b border-border/60 p-5">
          <div>
            <div className="text-sm font-semibold">Top eco heroes</div>
            <div className="text-xs text-muted-foreground">Updated hourly · this week</div>
          </div>
          <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><Trophy className="mr-1 h-3 w-3" /> Season 6</Badge>
        </div>
        <div className="divide-y divide-border">
          {LEADERS.map((u) => (
            <div key={u.rank} className="grid grid-cols-[40px_1fr_auto_auto_auto] items-center gap-4 px-5 py-4">
              <div className="text-lg font-black text-muted-foreground">#{u.rank}</div>
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{u.avatar}</div>
                <div>
                  <div className="text-sm font-semibold">{u.name}</div>
                  <div className="text-xs text-muted-foreground">{u.college}</div>
                </div>
              </div>
              <div className="hidden text-right md:block">
                <div className="text-xs text-muted-foreground">Rides</div>
                <div className="text-sm font-bold">{u.rides}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Green pts</div>
                <div className="flex items-center gap-1 text-sm font-bold text-primary"><Leaf className="h-3 w-3" /> {u.points.toLocaleString()}</div>
              </div>
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><TrendingUp className="mr-1 h-3 w-3" /> {u.trend}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PodiumCard({ rank, name, college, points, avatar, first, icon, tone }: any) {
  const toneCls = tone === "gold" ? "bg-brand-gradient text-brand-foreground shadow-glow" : "bg-card border border-border/60 shadow-elegant";
  return (
    <div className={`rounded-3xl p-6 ${toneCls} ${first ? "md:-translate-y-4" : ""}`}>
      <div className="flex items-center justify-between">
        <div className={`grid h-9 w-9 place-items-center rounded-xl ${tone === "gold" ? "bg-white/15 text-white" : "bg-emerald-soft text-primary"}`}>{icon}</div>
        <div className={`text-xs font-semibold uppercase tracking-widest ${tone === "gold" ? "text-white/80" : "text-muted-foreground"}`}>Rank {rank}</div>
      </div>
      <div className="mt-6 flex items-center gap-3">
        <div className={`grid h-12 w-12 place-items-center rounded-full text-sm font-bold ${tone === "gold" ? "bg-white/15 text-white" : "bg-brand-gradient text-white"}`}>{avatar}</div>
        <div>
          <div className={`font-bold ${tone === "gold" ? "text-white" : ""}`}>{name}</div>
          <div className={`text-xs ${tone === "gold" ? "text-white/80" : "text-muted-foreground"}`}>{college}</div>
        </div>
      </div>
      <div className={`mt-5 text-3xl font-black ${tone === "gold" ? "text-white" : "text-primary"}`}>{points.toLocaleString()} <span className="text-sm font-medium opacity-70">pts</span></div>
    </div>
  );
}
