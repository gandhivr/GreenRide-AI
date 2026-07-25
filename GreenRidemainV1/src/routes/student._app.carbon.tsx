import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Wind, TreePine, Fuel, Leaf, Download, Sparkles } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import { PremiumAreaChart, PremiumBarChart, PremiumRadial } from "@/components/premium/PremiumCharts";

const MONTHLY = [
  { m: "Jan", saved: 12, driven: 4 },
  { m: "Feb", saved: 16, driven: 5 },
  { m: "Mar", saved: 22, driven: 6 },
  { m: "Apr", saved: 28, driven: 7 },
  { m: "May", saved: 34, driven: 8 },
  { m: "Jun", saved: 42, driven: 9 },
];

const WEEKLY = [
  { d: "M", kg: 1.2 },
  { d: "T", kg: 1.8 },
  { d: "W", kg: 2.4 },
  { d: "T", kg: 1.6 },
  { d: "F", kg: 2.9 },
  { d: "S", kg: 1.0 },
  { d: "S", kg: 0.6 },
];

function Tile({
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
      <div className="mt-1 text-xs font-medium text-primary">{delta}</div>
    </GlassCard>
  );
}

export const Route = createFileRoute("/student/_app/carbon")({
  component: () => (
    <SectionPage
      title="Carbon dashboard"
      subtitle="Detailed footprint accounting — powered by GreenRide AI."
      action={
        <div className="flex items-center gap-2">
          <Badge className="bg-brand-gradient text-white gap-1"><Sparkles className="h-3 w-3" /> Verified</Badge>
          <button className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/70 px-3 py-1.5 text-xs font-semibold backdrop-blur">
            <Download className="h-3 w-3" /> Report
          </button>
        </div>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Tile label="Lifetime CO₂ saved" value={284} suffix=" kg" delta="≈ 12 trees planted" icon={<TreePine className="h-4 w-4" />} gradient="from-emerald-500 to-teal-500" />
        <Tile label="This month" value={18.4} decimals={1} suffix=" kg" delta="+22% MoM" icon={<Wind className="h-4 w-4" />} gradient="from-sky-500 to-cyan-500" />
        <Tile label="Fuel saved" value={118} suffix=" L" delta="≈ ₹13,800" icon={<Fuel className="h-4 w-4" />} gradient="from-amber-500 to-orange-500" />
        <Tile label="Green ride share" value={94} suffix="%" delta="EV & shared" icon={<Leaf className="h-4 w-4" />} gradient="from-lime-500 to-emerald-500" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Monthly report</div>
              <div className="text-xs text-muted-foreground">Cumulative kg CO₂ · 6 months</div>
            </div>
          </div>
          <div className="mt-4">
            <PremiumAreaChart
              data={MONTHLY}
              dataKeys={[
                { key: "saved", name: "Saved", color: "oklch(0.6 0.17 158)" },
                { key: "driven", name: "Emitted", color: "oklch(0.72 0.14 30)" },
              ]}
              height={260}
            />
          </div>
        </GlassCard>

        <GlassCard className="flex flex-col items-center justify-center">
          <div className="text-sm font-semibold">Trees equivalent</div>
          <div className="mt-4"><PremiumRadial value={78} label="Yearly goal" size={200} /></div>
          <div className="mt-2 text-center text-xs text-muted-foreground">14 of 18 trees toward 2026 goal</div>
        </GlassCard>
      </div>

      <GlassCard>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">Weekly report</div>
            <div className="text-xs text-muted-foreground">Kg of CO₂ saved per day this week</div>
          </div>
          <Badge variant="outline"><AnimatedCounter value={11.5} decimals={1} suffix=" kg" /></Badge>
        </div>
        <div className="mt-4">
          <PremiumBarChart data={WEEKLY} dataKey="kg" color="oklch(0.65 0.18 158)" height={220} />
        </div>
      </GlassCard>
    </SectionPage>
  ),
});
