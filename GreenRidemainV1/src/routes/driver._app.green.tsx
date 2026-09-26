import {GreenPage} from './student._app.green';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { StatCard } from "@/components/app/parts";
import { PremiumAreaChart } from "@/components/premium/PremiumCharts";
import { Leaf, Wind, Fuel, TreePine, TrendingUp } from "lucide-react";

const CO2_DATA = [1, 1.5, 2, 1.8, 2.2, 2.5, 3, 2.8, 3.4, 3.2, 3.8, 4.2, 4.0, 4.6, 5.0, 4.8, 5.4, 5.8, 6.2, 6.6].map((v, i) => ({
  d: `D${i + 1}`,
  co2: v,
  trees: +(v / 21).toFixed(2),
}));

const total = CO2_DATA.reduce((a, b) => a + b.co2, 0).toFixed(1);
const avg = (Number(total) / CO2_DATA.length).toFixed(2);
const peak = Math.max(...CO2_DATA.map((d) => d.co2)).toFixed(1);

export const Route = createFileRoute("/driver/_app/green")({
  component: () => true ? <GreenPage/> : (
    <SectionPage title="Green dashboard" subtitle="Your climate impact from every ride you drive.">
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="CO₂ saved (lifetime)" value="612 kg" delta="=26 trees" icon={<TreePine className="h-4 w-4" />} tone="brand" />
        <StatCard label="Fuel avoided" value="248 L" delta="≈ ₹28,700" icon={<Fuel className="h-4 w-4" />} />
        <StatCard label="Green rides" value="97%" delta="EV & shared" icon={<Leaf className="h-4 w-4" />} />
        <StatCard label="This month" value="34.2 kg" delta="+18% MoM" icon={<Wind className="h-4 w-4" />} />
      </div>
      <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Carbon impact</div>
            <div className="mt-1 text-lg font-bold">CO₂ saved · last 20 days</div>
            <div className="mt-1 flex items-center gap-2 text-xs text-primary">
              <TrendingUp className="h-3.5 w-3.5" />
              <span className="font-semibold">Trending up</span>
              <span className="text-muted-foreground">vs previous period</span>
            </div>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Total</div>
              <div className="text-xl font-black text-gradient">{total} kg</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Daily avg</div>
              <div className="text-xl font-black">{avg}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Peak</div>
              <div className="text-xl font-black">{peak}</div>
            </div>
          </div>
        </div>
        <div className="mt-4">
          <PremiumAreaChart
            data={CO2_DATA}
            dataKeys={[
              { key: "co2", name: "CO₂ saved (kg)", color: "oklch(0.6 0.17 158)" },
              { key: "trees", name: "Trees equivalent", color: "oklch(0.68 0.16 200)" },
            ]}
            height={280}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: "oklch(0.6 0.17 158)" }} />CO₂ saved (kg)</span>
          <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: "oklch(0.68 0.16 200)" }} />Trees equivalent</span>
        </div>
      </div>
    </SectionPage>
  ),
});
