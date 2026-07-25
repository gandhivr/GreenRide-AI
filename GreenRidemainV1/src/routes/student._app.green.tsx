import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Leaf, Wind, Fuel, Trees, Sparkles, Coins, TrendingUp } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import { PremiumAreaChart, PremiumBarChart, PremiumDonut, PremiumLineChart } from "@/components/premium/PremiumCharts";
import { GreenCertificate } from "@/components/premium/GreenCertificate";
import { useState } from "react";
import { AchievementGrid, AchievementUnlockModal, ACHIEVEMENTS, type Achievement } from "@/components/premium/AchievementUnlock";

const WEEKLY = [
  { d: "Mon", rides: 6, co2: 1.2 },
  { d: "Tue", rides: 9, co2: 1.8 },
  { d: "Wed", rides: 12, co2: 2.4 },
  { d: "Thu", rides: 8, co2: 1.6 },
  { d: "Fri", rides: 14, co2: 2.9 },
  { d: "Sat", rides: 5, co2: 1.0 },
  { d: "Sun", rides: 3, co2: 0.6 },
];

const MONTHLY = [
  { m: "Jan", saved: 3.2, driven: 1.4 },
  { m: "Feb", saved: 5.1, driven: 1.7 },
  { m: "Mar", saved: 4.8, driven: 1.6 },
  { m: "Apr", saved: 6.9, driven: 2.1 },
  { m: "May", saved: 8.4, driven: 2.5 },
  { m: "Jun", saved: 12.4, driven: 3.1 },
];

const GROWTH = [
  { m: "Jan", pct: 8 },
  { m: "Feb", pct: 14 },
  { m: "Mar", pct: 12 },
  { m: "Apr", pct: 19 },
  { m: "May", pct: 26 },
  { m: "Jun", pct: 34 },
];

const SPLIT = [
  { name: "EV rides", value: 58 },
  { name: "Shared", value: 34 },
  { name: "Standard", value: 8 },
];

function StatTile({
  label, value, decimals, suffix, delta, icon, gradient,
}: {
  label: string; value: number; decimals?: number; suffix?: string; delta: string;
  icon: React.ReactNode; gradient: string;
}) {
  return (
    <GlassCard className="relative">
      <div className={`absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br ${gradient} opacity-30 blur-2xl`} />
      <div className="relative flex items-start justify-between">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</div>
        <div className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${gradient} text-white shadow-glow`}>{icon}</div>
      </div>
      <div className="mt-3 text-4xl font-black tracking-tight">
        <AnimatedCounter value={value} decimals={decimals} suffix={suffix} />
      </div>
      <div className="mt-1 flex items-center gap-1 text-xs font-medium text-primary">
        <TrendingUp className="h-3 w-3" /> {delta}
      </div>
    </GlassCard>
  );
}

function GreenPage() {
  const [unlock, setUnlock] = useState<Achievement | null>(null);

  return (
    <SectionPage
      title="Green dashboard"
      subtitle="Your personal contribution to a cleaner, quieter campus."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Sparkles className="h-3 w-3" /> Eco Streak · 5</Badge>}
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <StatTile label="Fuel saved" value={18.4} decimals={1} suffix=" L" delta="≈ ₹2,150 saved" icon={<Fuel className="h-4 w-4" />} gradient="from-amber-500 to-orange-500" />
        <StatTile label="Carbon saved" value={42.8} decimals={1} suffix=" kg" delta="+1.2 kg this week" icon={<Wind className="h-4 w-4" />} gradient="from-sky-500 to-cyan-500" />
        <StatTile label="Trees equivalent" value={14} delta="Since Jan 2026" icon={<Trees className="h-4 w-4" />} gradient="from-lime-500 to-emerald-500" />
        <StatTile label="Green coins" value={1284} delta="+24 today" icon={<Coins className="h-4 w-4" />} gradient="from-emerald-500 to-teal-500" />
        <StatTile label="Monthly growth" value={34} suffix="%" delta="vs. last month" icon={<TrendingUp className="h-4 w-4" />} gradient="from-fuchsia-500 to-purple-500" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Environmental contribution</div>
              <div className="text-xs text-muted-foreground">CO₂ saved vs would-emit · last 6 months</div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><TrendingUp className="mr-1 h-3 w-3" /> +34% YoY</Badge>
          </div>
          <div className="mt-4">
            <PremiumAreaChart
              data={MONTHLY}
              dataKeys={[
                { key: "saved", name: "Saved (kg)", color: "oklch(0.6 0.17 158)" },
                { key: "driven", name: "Emitted (kg)", color: "oklch(0.7 0.14 30)" },
              ]}
              height={240}
            />
          </div>
        </GlassCard>

        <GlassCard>
          <div className="text-sm font-semibold">Weekly goal</div>
          <div className="mt-4 flex items-end justify-between">
            <div className="text-5xl font-black text-primary"><AnimatedCounter value={14} /></div>
            <div className="text-xs text-muted-foreground">/ 20 green rides</div>
          </div>
          <Progress value={70} className="mt-3 h-2" />
          <div className="mt-4 rounded-2xl border border-primary/20 bg-emerald-soft p-4 text-sm text-primary">
            <div className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4" /> Streak bonus incoming</div>
            <p className="mt-1 text-xs text-primary/80">6 more rides this week to unlock +50 Green Coins.</p>
          </div>
          <div className="mt-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ride mix</div>
            <PremiumDonut data={SPLIT} colors={["oklch(0.6 0.17 158)", "oklch(0.72 0.14 220)", "oklch(0.85 0.02 250)"]} height={180} />
          </div>
        </GlassCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Weekly rides</div>
              <div className="text-xs text-muted-foreground">Trips completed this week</div>
            </div>
            <Badge variant="outline"><AnimatedCounter value={57} /> total</Badge>
          </div>
          <div className="mt-4">
            <PremiumBarChart data={WEEKLY} dataKey="rides" height={220} />
          </div>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Monthly growth</div>
              <div className="text-xs text-muted-foreground">% improvement · rolling</div>
            </div>
            <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><AnimatedCounter value={34} suffix="%" /></Badge>
          </div>
          <div className="mt-4">
            <PremiumLineChart data={GROWTH} dataKey="pct" height={220} />
          </div>
        </GlassCard>
      </div>

      <GreenCertificate name="Ananya Iyer" co2={150} trees={7} />

      <GlassCard>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-primary" /> Achievements</div>
            <div className="text-xs text-muted-foreground">Tap unlocked badges for the reveal animation</div>
          </div>
          <Badge variant="outline">{ACHIEVEMENTS.filter((a) => a.earned).length} / {ACHIEVEMENTS.length} unlocked</Badge>
        </div>
        <div className="mt-5">
          <AchievementGrid onUnlock={setUnlock} />
        </div>
      </GlassCard>

      <AchievementUnlockModal achievement={unlock} onClose={() => setUnlock(null)} />
    </SectionPage>
  );
}

export const Route = createFileRoute("/student/_app/green")({
  component: GreenPage,
});
