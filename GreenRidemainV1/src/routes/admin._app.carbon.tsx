import {AnalyticsPage} from './admin._app.analytics';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { StatCard } from "@/components/app/parts";
import { PremiumAreaChart } from "@/components/premium/PremiumCharts";
import { Leaf, Wind, TreePine, Fuel, TrendingUp } from "lucide-react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CO2 = [4, 5, 6, 5, 7, 8, 9, 10, 11, 12, 12, 14];
const DATA = CO2.map((v, i) => ({
  d: MONTHS[i],
  co2: v,
  trees: Math.round(v * 42),
}));

const total = CO2.reduce((a, b) => a + b, 0).toFixed(1);
const avg = (Number(total) / CO2.length).toFixed(1);
const peak = Math.max(...CO2).toFixed(1);

export const Route = createFileRoute("/admin/_app/carbon")({
  component: () => true ? <AnalyticsPage/> : (
    <SectionPage title="Carbon analytics" subtitle="Aggregate climate impact across the entire campus.">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="CO₂ saved (all time)" value="184.6 t" delta="=7,800 trees" icon={<TreePine className="h-4 w-4" />} tone="brand" />
        <StatCard label="This month" value="12.4 t" delta="+22% MoM" icon={<Wind className="h-4 w-4" />} />
        <StatCard label="Fuel avoided" value="42,180 L" delta="≈ ₹48 L saved" icon={<Fuel className="h-4 w-4" />} />
        <StatCard label="Green rides" value="94.2%" delta="Shared + EV" icon={<Leaf className="h-4 w-4" />} />
      </div>
      <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Campus impact</div>
            <div className="mt-1 text-lg font-bold">Monthly CO₂ savings · this year</div>
            <div className="mt-1 flex items-center gap-2 text-xs text-primary">
              <TrendingUp className="h-3.5 w-3.5" />
              <span className="font-semibold">+22% MoM</span>
              <span className="text-muted-foreground">vs previous period</span>
            </div>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Total</div>
              <div className="text-xl font-black text-gradient">{total} t</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Monthly avg</div>
              <div className="text-xl font-black">{avg} t</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Peak</div>
              <div className="text-xl font-black">{peak} t</div>
            </div>
          </div>
        </div>
        <div className="mt-4">
          <PremiumAreaChart
            data={DATA}
            dataKeys={[
              { key: "co2", name: "CO₂ (tonnes)", color: "oklch(0.6 0.17 158)" },
              { key: "trees", name: "Trees equivalent", color: "oklch(0.68 0.16 200)" },
            ]}
            height={280}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: "oklch(0.6 0.17 158)" }} />CO₂ (tonnes)</span>
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: "oklch(0.68 0.16 200)" }} />Trees equivalent</span>
        </div>
      </div>
    </SectionPage>
  ),
});
