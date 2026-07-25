import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard, Bars } from "@/components/app/parts";
import { Leaf, Wind, Fuel, Trees, Award, TrendingUp, Sparkles } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/app/green")({
  component: GreenDashboard,
});

const badges = [
  { name: "Eco Streak", desc: "5 green rides in a row", earned: true },
  { name: "Carbon Crusher", desc: "50 kg CO₂ saved", earned: true },
  { name: "Fuel Saver", desc: "100 L saved", earned: false },
  { name: "Tree Planter", desc: "Equivalent 10 trees", earned: true },
  { name: "Century Rider", desc: "100 shared rides", earned: false },
  { name: "Campus Champion", desc: "Top 10 leaderboard", earned: false },
];

function GreenDashboard() {
  return (
    <div className="space-y-8">
      <PageHeader title="Green Dashboard" subtitle="Your climate impact, quantified in kilos, litres, and trees." />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Green points" value="1,284" delta="Rank #12 on campus" icon={<Leaf className="h-4 w-4" />} tone="brand" />
        <StatCard label="Carbon saved" value="42.8 kg" delta="+1.2 kg this week" icon={<Wind className="h-4 w-4" />} />
        <StatCard label="Fuel saved" value="18.3 L" delta="≈ ₹1,860 saved" icon={<Fuel className="h-4 w-4" />} />
        <StatCard label="Trees equivalent" value="14" delta="Since Jan 2026" icon={<Trees className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Monthly progress</div>
              <div className="text-xs text-muted-foreground">Kilograms of CO₂ saved · last 6 months</div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><TrendingUp className="mr-1 h-3 w-3" /> +34% YoY</Badge>
          </div>
          <div className="mt-6">
            <Bars data={[3.2, 5.1, 4.8, 6.9, 8.4, 12.4]} labels={["Jan", "Feb", "Mar", "Apr", "May", "Jun"]} />
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Weekly goal</div>
          <div className="mt-4">
            <div className="flex items-end justify-between">
              <div className="text-4xl font-black text-primary">14</div>
              <div className="text-xs text-muted-foreground">/ 20 green rides</div>
            </div>
            <Progress value={70} className="mt-3 h-2" />
          </div>
          <div className="mt-5 rounded-2xl bg-emerald-soft p-4 text-sm text-primary">
            <div className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4" /> Streak bonus incoming</div>
            <p className="mt-1 text-xs text-primary/80">Complete 6 more rides this week to earn +50 Green Points.</p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">Achievements & badges</div>
          <Badge variant="outline">4 / 6 unlocked</Badge>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {badges.map((b) => (
            <div key={b.name} className={`rounded-3xl border p-5 transition-all ${b.earned ? "border-primary/30 bg-emerald-soft shadow-glow" : "border-border/60 bg-secondary/30 opacity-70"}`}>
              <div className={`grid h-12 w-12 place-items-center rounded-2xl ${b.earned ? "bg-brand-gradient text-white" : "bg-secondary text-muted-foreground"}`}>
                <Award className="h-5 w-5" />
              </div>
              <div className="mt-4 text-sm font-bold">{b.name}</div>
              <div className="text-xs text-muted-foreground">{b.desc}</div>
              <div className={`mt-3 text-xs font-semibold ${b.earned ? "text-primary" : "text-muted-foreground"}`}>
                {b.earned ? "Unlocked" : "Locked"}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
