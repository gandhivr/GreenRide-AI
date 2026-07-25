import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import {
  Users,
  Car,
  ShieldCheck,
  TrendingUp,
  MapPin,
  Clock,
  Leaf,
  Download,
  Filter,
} from "lucide-react";
import { AdminStatTile } from "@/components/admin/AdminStatTile";
import {
  PremiumAreaChart,
  PremiumBarChart,
  PremiumLineChart,
} from "@/components/premium/PremiumCharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Range = "7d" | "30d" | "90d" | "1y";

const RIDE_TREND_30 = Array.from({ length: 30 }, (_, i) => ({
  d: `${i + 1}`,
  rides: 800 + Math.round(Math.sin(i / 2) * 200 + i * 12),
  shared: 500 + Math.round(Math.cos(i / 3) * 140 + i * 8),
}));
const RIDE_TREND_7 = RIDE_TREND_30.slice(-7);
const RIDE_TREND_90 = Array.from({ length: 90 }, (_, i) => ({
  d: `${i + 1}`,
  rides: 700 + Math.round(Math.sin(i / 4) * 260 + i * 6),
  shared: 400 + Math.round(Math.cos(i / 5) * 180 + i * 4),
}));
const RIDE_TREND_1Y = Array.from({ length: 52 }, (_, i) => ({
  d: `W${i + 1}`,
  rides: 4200 + Math.round(Math.sin(i / 4) * 1200 + i * 60),
  shared: 2600 + Math.round(Math.cos(i / 5) * 900 + i * 40),
}));

const PEAK = [
  { h: "6a", rides: 42 },
  { h: "7a", rides: 118 },
  { h: "8a", rides: 240 },
  { h: "9a", rides: 312 },
  { h: "10a", rides: 168 },
  { h: "12p", rides: 220 },
  { h: "3p", rides: 190 },
  { h: "5p", rides: 380 },
  { h: "6p", rides: 420 },
  { h: "8p", rides: 210 },
  { h: "10p", rides: 80 },
];
const ROUTES = [
  { name: "North Gate → Main Block", rides: 382, share: 24 },
  { name: "Hostel A → Library", rides: 294, share: 18 },
  { name: "Metro → East Gate", rides: 241, share: 15 },
  { name: "Sports Complex → Mess", rides: 188, share: 12 },
  { name: "PG Zone → Lecture Halls", rides: 142, share: 9 },
];
const GROWTH = Array.from({ length: 12 }, (_, i) => ({
  m: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i],
  users: 200 + i * 90 + Math.round(Math.sin(i) * 40),
}));
const CARBON = Array.from({ length: 12 }, (_, i) => ({
  m: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i],
  co2: 4 + i + Math.round(Math.sin(i) * 1.2),
  trees: 180 + i * 42,
}));

function rangeData(r: Range) {
  return r === "7d"
    ? RIDE_TREND_7
    : r === "30d"
    ? RIDE_TREND_30
    : r === "90d"
    ? RIDE_TREND_90
    : RIDE_TREND_1Y;
}

export const Route = createFileRoute("/admin/_app/analytics")({
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const [range, setRange] = useState<Range>("30d");
  const data = rangeData(range);

  return (
    <SectionPage
      title="Platform analytics"
      subtitle="Campus-wide KPIs, ride trends and growth funnels."
      action={
        <Button size="sm" variant="outline" className="rounded-full">
          <Download className="mr-1.5 h-3.5 w-3.5" /> Export report
        </Button>
      }
    >
      {/* KPI tiles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatTile
          label="Rides / day"
          value={1284}
          delta="+142 vs yday"
          icon={<Car className="h-4 w-4" />}
          tone="brand"
        />
        <AdminStatTile
          label="Sign-ups (30d)"
          value={1842}
          delta="+18% MoM"
          icon={<Users className="h-4 w-4" />}
          tone="info"
          delay={0.05}
        />
        <AdminStatTile
          label="Approved drivers"
          value={612}
          delta="+42 this month"
          icon={<ShieldCheck className="h-4 w-4" />}
          delay={0.1}
        />
        <AdminStatTile
          label="Retention (D30)"
          value={72}
          suffix="%"
          delta="+6pt WoW"
          icon={<TrendingUp className="h-4 w-4" />}
          delay={0.15}
        />
      </div>

      {/* Ride trends with range filter */}
      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Ride trends</div>
            <div className="text-xs text-muted-foreground">
              Completed rides · rides vs shared rides
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" /> Range
            </div>
            <div className="inline-flex rounded-full border border-border/60 bg-secondary/40 p-0.5">
              {(["7d", "30d", "90d", "1y"] as const).map((r) => (
                <motion.button
                  key={r}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setRange(r)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    range === r
                      ? "bg-brand-gradient text-brand-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {r.toUpperCase()}
                </motion.button>
              ))}
            </div>
            <Badge
              variant="outline"
              className="border-primary/30 bg-emerald-soft text-primary"
            >
              +22% MoM
            </Badge>
          </div>
        </div>
        <div className="mt-4">
          <PremiumAreaChart
            data={data}
            dataKeys={[
              { key: "rides", name: "Rides", color: "oklch(0.6 0.17 158)" },
              { key: "shared", name: "Shared", color: "oklch(0.68 0.16 200)" },
            ]}
            height={260}
          />
        </div>
      </div>

      {/* Peak hours + Monthly growth */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Peak hours</div>
              <div className="text-xs text-muted-foreground">Rides by hour of day</div>
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" /> Today
            </div>
          </div>
          <div className="mt-4">
            <PremiumBarChart data={PEAK} dataKey="rides" height={240} />
          </div>
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Monthly growth</div>
              <div className="text-xs text-muted-foreground">
                Active users · past year
              </div>
            </div>
            <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">
              +412% YoY
            </Badge>
          </div>
          <div className="mt-4">
            <PremiumLineChart data={GROWTH} dataKey="users" height={240} />
          </div>
        </div>
      </div>

      {/* Carbon reduction + Popular routes */}
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">
                Sustainability
              </div>
              <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
                <Leaf className="h-4 w-4 text-primary" /> Carbon reduction · past year
              </div>
              <div className="text-xs text-muted-foreground">
                Tonnes of CO₂ avoided by shared rides
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Total saved
              </div>
              <div className="text-2xl font-black text-gradient">108 t</div>
            </div>
          </div>
          <div className="mt-4">
            <PremiumAreaChart
              data={CARBON}
              dataKeys={[
                { key: "co2", name: "CO₂ (t)", color: "oklch(0.6 0.17 158)" },
                { key: "trees", name: "Trees equivalent", color: "oklch(0.68 0.16 200)" },
              ]}
              height={240}
            />
          </div>
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Popular routes</div>
              <div className="text-xs text-muted-foreground">
                Top 5 by volume · this week
              </div>
            </div>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 divide-y divide-border">
            {ROUTES.map((r, i) => (
              <motion.div
                key={r.name}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * i }}
                className="flex items-center gap-3 py-3"
              >
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-soft text-xs font-bold text-primary">
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{r.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.rides} rides · {r.share}% share
                  </div>
                </div>
                <div className="h-2 w-24 shrink-0 rounded-full bg-secondary">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${r.share * 4}%` }}
                    transition={{ duration: 0.9, delay: 0.15 + i * 0.05 }}
                    className="h-full rounded-full bg-brand-gradient"
                  />
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </SectionPage>
  );
}
