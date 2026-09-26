import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Wind, TreePine, Fuel, Sparkles, CheckCircle } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import { apiRequest } from "@/lib/ride-api";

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

function CarbonPage() {
  const [carbonSavings, setCarbonSavings] = useState({
    totalCarbonSavedKg: 0,
    totalFuelSavedLiters: 0,
    totalTreesEquivalent: 0,
    recordsCount: 0,
    history: [] as any[],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadCarbonData() {
      const token = localStorage.getItem("accessToken");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const csRes = await apiRequest<any>("/carbon-savings/my");
        if (csRes) {
          setCarbonSavings(csRes);
        }
      } catch (err) {
        setError("Unable to load carbon data. Refresh to retry.");
      } finally {
        setLoading(false);
      }
    }

    loadCarbonData();
  }, []);

  return (
    <SectionPage
      title="Carbon Footprint Accounting"
      subtitle="Auditable CO₂ offset metrics derived from real completed campus rides."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Sparkles className="h-3 w-3" /> Verified Footprint</Badge>}
    >
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Tile label="Lifetime CO₂ Saved" value={loading ? 0 : carbonSavings.totalCarbonSavedKg} decimals={1} suffix=" kg" delta="Real Ledger Total" icon={<Wind className="h-4 w-4" />} gradient="from-emerald-500 to-teal-500" />
        <Tile label="Fuel Saved" value={loading ? 0 : carbonSavings.totalFuelSavedLiters} decimals={1} suffix=" L" delta="Liters Gasoline" icon={<Fuel className="h-4 w-4" />} gradient="from-amber-500 to-orange-500" />
        <Tile label="Trees Equivalent" value={loading ? 0 : carbonSavings.totalTreesEquivalent} decimals={1} delta="Offset Benchmark" icon={<TreePine className="h-4 w-4" />} gradient="from-lime-500 to-emerald-500" />
        <Tile label="Rides Contributed" value={loading ? 0 : carbonSavings.recordsCount} delta="Shared Commutes" icon={<CheckCircle className="h-4 w-4" />} gradient="from-sky-500 to-cyan-500" />
      </div>

      <GlassCard>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-sm font-semibold">Ride-by-Ride Carbon Offset Ledger</div>
            <div className="text-xs text-muted-foreground">Every shared ride calculates distance & fuel displacement</div>
          </div>
          <Badge variant="outline">{carbonSavings.history.length} Record(s)</Badge>
        </div>

        {carbonSavings.history.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No carbon savings records found. Complete a shared campus ride to start tracking your CO₂ offset!
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border/60">
            {carbonSavings.history.map((r: any, i: number) => (
              <div key={r._id || i} className="flex items-center justify-between p-3 text-xs bg-card hover:bg-secondary/30">
                <div>
                  <div className="font-semibold text-foreground">Shared Ride #{r.rideId ? String(r.rideId).slice(-6) : i + 1}</div>
                  <div className="text-[10px] text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-emerald-500">+{r.carbonSaved} kg CO₂</div>
                  <div className="text-[10px] text-muted-foreground">{r.fuelSaved}L fuel</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </SectionPage>
  );
}

export const Route = createFileRoute("/student/_app/carbon")({
  component: CarbonPage,
});
