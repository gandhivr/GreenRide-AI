import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Leaf, Wind, Fuel, Trees, Sparkles, Coins } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import { GreenCertificate } from "@/components/premium/GreenCertificate";
import { apiRequest } from "@/lib/ride-api";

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
        {delta}
      </div>
    </GlassCard>
  );
}

export function GreenPage() {
  const [userName, setUserName] = useState("LJ Student");
  const [greenPoints, setGreenPoints] = useState({ currentBalance: 0, totalEarned: 0, history: [] as any[] });
  const [carbonSavings, setCarbonSavings] = useState({ totalCarbonSavedKg: 0, totalFuelSavedLiters: 0, totalTreesEquivalent: 0, recordsCount: 0, history: [] as any[] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadData() {
      const token = localStorage.getItem("accessToken");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const [meRes, gpRes, csRes] = await Promise.allSettled([
          apiRequest<{ user: any }>("/auth/me"),
          apiRequest<any>("/green-points/my"),
          apiRequest<any>("/carbon-savings/my"),
        ]);
        setError([meRes,gpRes,csRes].some(r=>r.status==='rejected') ? "Some rewards data is unavailable. Refresh to retry." : "");

        if (meRes.status === "fulfilled" && meRes.value?.user?.fullName) {
          setUserName(meRes.value.user.fullName);
        }
        if (gpRes.status === "fulfilled" && gpRes.value) {
          setGreenPoints(gpRes.value);
        }
        if (csRes.status === "fulfilled" && csRes.value) {
          setCarbonSavings(csRes.value);
        }
      } catch (err) {
        setError("Unable to load rewards. Refresh to retry.");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  return (
    <SectionPage
      title="Green Dashboard"
      subtitle="Your authentic environmental impact & rewards balance."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Sparkles className="h-3 w-3" /> GreenPoints Rewards</Badge>}
    >
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Green Points Balance" value={loading ? 0 : greenPoints.currentBalance} delta="Spendable Rewards" icon={<Coins className="h-4 w-4" />} gradient="from-emerald-500 to-teal-500" />
        <StatTile label="Total Points Earned" value={loading ? 0 : greenPoints.totalEarned} delta="Lifetime Earnings" icon={<Leaf className="h-4 w-4" />} gradient="from-lime-500 to-emerald-500" />
        <StatTile label="Carbon Saved" value={loading ? 0 : carbonSavings.totalCarbonSavedKg} decimals={1} suffix=" kg" delta="Real Ledger Total" icon={<Wind className="h-4 w-4" />} gradient="from-sky-500 to-cyan-500" />
        <StatTile label="Fuel Offset" value={loading ? 0 : carbonSavings.totalFuelSavedLiters} decimals={1} suffix=" L" delta="Calculated Savings" icon={<Fuel className="h-4 w-4" />} gradient="from-amber-500 to-orange-500" />
      </div>

      {!loading && !error && carbonSavings.recordsCount > 0 && <GreenCertificate name={userName} co2={carbonSavings.totalCarbonSavedKg} trees={carbonSavings.totalTreesEquivalent} />}

      {/* Transaction & Savings History Log */}
      <GlassCard>
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-sm font-semibold">Green Points Transaction History</div>
            <div className="text-xs text-muted-foreground">Authentic backend ledger records from completed rides</div>
          </div>
          <Badge variant="outline">{greenPoints.history.length} Record(s)</Badge>
        </div>

        {greenPoints.history.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No Green Points transactions recorded yet. Complete a booked ride to earn points!
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border/60">
            {greenPoints.history.map((h: any, i: number) => (
              <div key={h._id || i} className="flex items-center justify-between p-3 text-xs bg-card hover:bg-secondary/30">
                <div>
                  <div className="font-semibold text-foreground">{h.reason?.replace(/_/g, " ") || "RIDE REWARD"}</div>
                  <div className="text-[10px] text-muted-foreground">{new Date(h.createdAt).toLocaleString()}</div>
                </div>
                <div className="font-bold text-emerald-500">+{h.earnedPoints} pts</div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </SectionPage>
  );
}

export const Route = createFileRoute("/student/_app/green")({
  component: GreenPage,
});
