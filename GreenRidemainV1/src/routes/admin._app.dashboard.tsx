import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Car,
  CheckCircle2,
  Fuel,
  ShieldCheck,
  Ticket,
  UserPlus,
  Wind,
} from "lucide-react";
import { SectionPage } from "@/components/role/SectionPage";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { AdminStatTile } from "@/components/admin/AdminStatTile";
import {
  PremiumAreaChart,
  PremiumBarChart,
  PremiumDonut,
} from "@/components/premium/PremiumCharts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { can } from "@/lib/admin-permissions";
import { apiRequest } from "@/lib/ride-api";
import { SOS_ENABLED } from "@/lib/features";

type RangeValue = "7d" | "30d" | "90d";
type Summary = {
  range: { from: string; to: string; tz: string };
  kpis: {
    rides: number;
    completed: number;
    bookings: number;
    newUsers: number;
    activeSOS: number;
    pendingVerifications: number;
    co2Kg: number;
    fuelL: number;
  };
  ridesPerDay: { date: string; rides: number; completed: number }[];
  ridesByWeekday: { d: string; rides: number }[];
  rideMix: { name: string; value: number }[];
  leaders: { rank: number; displayName: string; points: number; role: string }[];
};

export const Route = createFileRoute("/admin/_app/dashboard")({
  component: AdminDashboardPage,
});

const RANGES: { value: RangeValue; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];
const MIX_COLORS = [
  "oklch(0.6 0.17 158)",
  "oklch(0.68 0.16 200)",
  "oklch(0.7 0.16 80)",
  "oklch(0.62 0.2 300)",
  "oklch(0.7 0.02 250)",
];
const MIX_LABELS: Record<string, string> = {
  two_wheeler: "Two-wheeler",
  four_wheeler: "Four-wheeler",
  ev_scooter: "EV scooter",
  ev_car: "EV car",
  unknown: "Unknown",
};

function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}`;
}

function AdminDashboardPage() {
  const member = useMember();
  const allowed = can(member?.effectiveAdminRole, "dashboard.read");
  const [range, setRange] = useState<RangeValue>("7d");
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    setError("");
    setForbidden(false);
    try {
      const res = await apiRequest<Summary>(`/admin/dashboard/summary?range=${range}`);
      if (my !== seq.current) return;
      setData(res);
    } catch (e) {
      if (my !== seq.current) return;
      setData(null);
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Could not load the dashboard.");
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  if (!allowed || forbidden) return <ForbiddenState role={member?.effectiveAdminRole} />;

  const empty =
    !!data && data.kpis.rides === 0 && data.kpis.bookings === 0 && data.leaders.length === 0;

  return (
    <SectionPage
      title="Dashboard"
      subtitle="Live campus operations at a glance."
      action={
        <Tabs value={range} onValueChange={(v) => setRange(v as RangeValue)}>
          <TabsList>
            {RANGES.map((r) => (
              <TabsTrigger key={r.value} value={r.value}>
                {r.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    >
      {loading && !data && (
        <div className="space-y-6" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-32 rounded-3xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm"
        >
          <p className="font-semibold text-destructive">{error}</p>
          <Button className="mt-3" size="sm" variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      {data && (
        <div className={loading ? "space-y-8 opacity-60 transition-opacity" : "space-y-8"}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AdminStatTile
              label="Rides"
              value={data.kpis.rides}
              icon={<Car className="h-4 w-4" />}
              tone="brand"
            />
            <AdminStatTile
              label="Completed"
              value={data.kpis.completed}
              icon={<CheckCircle2 className="h-4 w-4" />}
              delay={0.03}
            />
            <AdminStatTile
              label="Bookings"
              value={data.kpis.bookings}
              icon={<Ticket className="h-4 w-4" />}
              delay={0.06}
            />
            <AdminStatTile
              label="New users"
              value={data.kpis.newUsers}
              icon={<UserPlus className="h-4 w-4" />}
              tone="info"
              delay={0.09}
            />
            {/* SOS is switched off by college decision (9 Dec 2026, lib/features.ts). */}
            {SOS_ENABLED && (
              <AdminStatTile
                label="Active SOS (now)"
                value={data.kpis.activeSOS}
                icon={<AlertTriangle className="h-4 w-4" />}
                tone={data.kpis.activeSOS > 0 ? "danger" : "default"}
                delay={0.12}
              />
            )}
            <AdminStatTile
              label="Pending verifications (now)"
              value={data.kpis.pendingVerifications}
              icon={<ShieldCheck className="h-4 w-4" />}
              tone={data.kpis.pendingVerifications > 0 ? "warning" : "default"}
              delay={0.15}
            />
            <AdminStatTile
              label="CO2 saved"
              value={data.kpis.co2Kg}
              decimals={1}
              suffix=" kg"
              icon={<Wind className="h-4 w-4" />}
              delay={0.18}
            />
            <AdminStatTile
              label="Fuel avoided"
              value={data.kpis.fuelL}
              decimals={1}
              suffix=" L"
              icon={<Fuel className="h-4 w-4" />}
              delay={0.21}
            />
          </div>

          {empty && (
            <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No rides, bookings or points in this period yet. Try a longer range.
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant lg:col-span-2">
              <div className="text-lg font-bold">Rides per day</div>
              <div className="text-xs text-muted-foreground">By departure date (IST)</div>
              <div className="mt-4">
                <PremiumAreaChart
                  data={data.ridesPerDay.map((r) => ({
                    d: shortDate(r.date),
                    rides: r.rides,
                    completed: r.completed,
                  }))}
                  dataKeys={[
                    { key: "rides", name: "Rides", color: "oklch(0.6 0.17 158)" },
                    { key: "completed", name: "Completed", color: "oklch(0.68 0.16 200)" },
                  ]}
                  height={260}
                />
              </div>
            </div>
            <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
              <div className="text-lg font-bold">Vehicle mix</div>
              {data.rideMix.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">No rides in this period.</p>
              ) : (
                <>
                  <PremiumDonut
                    data={data.rideMix.map((m) => ({
                      name: MIX_LABELS[m.name] ?? m.name,
                      value: m.value,
                    }))}
                    colors={MIX_COLORS}
                  />
                  <ul className="mt-2 space-y-1 text-xs">
                    {data.rideMix.map((m, i) => (
                      <li key={m.name} className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ background: MIX_COLORS[i % MIX_COLORS.length] }}
                        />
                        <span className="text-muted-foreground">
                          {MIX_LABELS[m.name] ?? m.name}
                        </span>
                        <span className="ml-auto font-semibold">{m.value}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant lg:col-span-2">
              <div className="text-lg font-bold">Rides by weekday</div>
              <div className="mt-4">
                <PremiumBarChart data={data.ridesByWeekday} dataKey="rides" height={220} />
              </div>
            </div>
            <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
              <div className="flex items-center justify-between">
                <div className="text-lg font-bold">Green leaders</div>
                <Link to="/admin/users">
                  <Button variant="ghost" size="sm">
                    Users <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                </Link>
              </div>
              {data.leaders.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">
                  No points earned in this period.
                </p>
              ) : (
                <ol className="mt-4 space-y-3">
                  {data.leaders.map((l) => (
                    <li key={l.rank} className="flex items-center gap-3">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
                        {l.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{l.displayName}</div>
                        <div className="text-xs capitalize text-muted-foreground">{l.role}</div>
                      </div>
                      <div className="text-sm font-bold text-primary">
                        {l.points.toLocaleString("en-IN")} pts
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}
    </SectionPage>
  );
}
