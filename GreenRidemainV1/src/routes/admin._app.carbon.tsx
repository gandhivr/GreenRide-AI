import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Download, Fuel, Info, Leaf, TreePine, Users, Wind } from "lucide-react";
import { SectionPage } from "@/components/role/SectionPage";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import type { ReactNode } from "react";
import { PremiumAreaChart } from "@/components/premium/PremiumCharts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can } from "@/lib/admin-permissions";
import { apiRequest } from "@/lib/ride-api";
import { downloadCsv, toCsv } from "@/lib/csv";

type CarbonRow = {
  month: string;
  co2Kg: number;
  fuelL: number;
  treeYears: number;
  rides: number;
  passengerTrips: number;
  uniqueRiders: number;
};
type CarbonReport = {
  months: CarbonRow[];
  totals: Omit<CarbonRow, "month">;
  factors: { co2PerPassengerKm: number; fuelPerKm: number; kgPerTreeYear: number };
  disclaimer: string;
};

export const Route = createFileRoute("/admin/_app/carbon")({
  component: AdminCarbonPage,
});

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
function monthLabel(m: string): string {
  const [y, mm] = m.split("-");
  return `${MONTH_NAMES[Number(mm) - 1] ?? mm} ${y.slice(2)}`;
}
/**
 * Static summary tile. The shared AdminStatTile animates 0 -> value (AnimatedCounter) and only starts
 * once scrolled into view, so a screenshot/snapshot mid-animation showed partial numbers that disagreed
 * with the table. Figures here must match the table exactly, so they are rendered directly.
 */
function CarbonTile({
  label,
  value,
  icon,
  brand,
  note,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  brand?: boolean;
  note?: string;
}) {
  return (
    <div
      className={`rounded-3xl border border-border/60 p-5 shadow-elegant ${brand ? "bg-brand-gradient text-brand-foreground" : "bg-card-gradient"}`}
    >
      <div className="flex items-center justify-between">
        <div
          className={`text-[10px] font-semibold uppercase tracking-widest ${brand ? "text-white/80" : "text-muted-foreground"}`}
        >
          {label}
        </div>
        <div
          className={`grid h-9 w-9 place-items-center rounded-xl ${brand ? "bg-white/15 text-white" : "bg-emerald-soft text-primary"}`}
        >
          {icon}
        </div>
      </div>
      <div className="mt-3 text-3xl font-black tracking-tight">{value}</div>
      {note && (
        <div className={`mt-1 text-xs font-medium ${brand ? "text-white/85" : "text-primary"}`}>
          {note}
        </div>
      )}
    </div>
  );
}

const num = (n: number, d = 1) => n.toLocaleString("en-IN", { maximumFractionDigits: d });

function methodologyNote(r: CarbonReport): string {
  return `${r.disclaimer} Assumes ${r.factors.co2PerPassengerKm} kg CO2e and ${r.factors.fuelPerKm} L fuel avoided per passenger-km; 1 tree-year = ${r.factors.kgPerTreeYear} kg CO2. Months are Asia/Kolkata calendar months.`;
}

function AdminCarbonPage() {
  const member = useMember();
  const [report, setReport] = useState<CarbonReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setForbidden(false);
    try {
      setReport(await apiRequest<CarbonReport>("/admin/carbon/monthly"));
    } catch (e) {
      setReport(null);
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Could not load carbon report.");
    } finally {
      setLoading(false);
    }
  }, []);

  const allowed = can(member?.effectiveAdminRole, "carbon.read");
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  if (!allowed || forbidden) return <ForbiddenState role={member?.effectiveAdminRole} />;

  const hasData = !!report && report.totals.passengerTrips > 0;

  const exportCsv = () => {
    if (!report) return;
    const csv = toCsv(
      [
        "Month",
        "CO2 saved (kg)",
        "Fuel saved (L)",
        "Tree-years equivalent",
        "Rides",
        "Passenger trips",
        "Unique riders",
      ],
      [
        ...report.months.map((m) => [
          m.month,
          m.co2Kg,
          m.fuelL,
          m.treeYears,
          m.rides,
          m.passengerTrips,
          m.uniqueRiders,
        ]),
        [
          "TOTAL",
          report.totals.co2Kg,
          report.totals.fuelL,
          report.totals.treeYears,
          report.totals.rides,
          report.totals.passengerTrips,
          report.totals.uniqueRiders,
        ],
      ],
      ["GreenRide carbon report - modeled estimates", methodologyNote(report)],
    );
    const first = report.months[0]?.month ?? "start";
    const last = report.months[report.months.length - 1]?.month ?? "end";
    downloadCsv(`greenride-carbon-${first}_to_${last}.csv`, csv);
  };

  return (
    <SectionPage
      title="Carbon analytics"
      subtitle="Modeled climate impact of avoided solo commutes, by month."
      action={
        <Button onClick={exportCsv} disabled={!report || loading} variant="outline">
          <Download className="mr-2 h-4 w-4" /> Download CSV
        </Button>
      }
    >
      {loading && (
        <div className="space-y-4" aria-busy="true">
          <div className="grid gap-4 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-3xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-3xl" />
        </div>
      )}

      {!loading && error && (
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

      {!loading && report && (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <CarbonTile
              brand
              label="CO2 saved (12 mo)"
              value={`${num(report.totals.co2Kg, 2)} kg`}
              icon={<Wind className="h-4 w-4" />}
            />
            <CarbonTile
              label="Fuel avoided"
              value={`${num(report.totals.fuelL, 2)} L`}
              icon={<Fuel className="h-4 w-4" />}
            />
            <CarbonTile
              label="Tree-years equivalent"
              value={num(report.totals.treeYears, 2)}
              icon={<TreePine className="h-4 w-4" />}
            />
            <CarbonTile
              label="Unique riders"
              value={num(report.totals.uniqueRiders, 0)}
              icon={<Users className="h-4 w-4" />}
              note={`${num(report.totals.passengerTrips, 0)} passenger trips · ${num(report.totals.rides, 0)} rides`}
            />
          </div>

          {!hasData ? (
            <div className="grid place-items-center gap-2 rounded-3xl border border-dashed border-border bg-card p-12 text-center">
              <Leaf className="h-8 w-8 text-muted-foreground" />
              <p className="font-semibold">No carbon savings recorded in this period yet</p>
              <p className="text-sm text-muted-foreground">
                Savings are recorded when passengers complete shared rides.
              </p>
            </div>
          ) : (
            <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">
                Campus impact
              </div>
              <div className="mt-1 text-lg font-bold">Monthly CO2 saved (kg)</div>
              <div className="mt-4">
                <PremiumAreaChart
                  data={report.months.map((m) => ({ d: monthLabel(m.month), co2: m.co2Kg }))}
                  dataKeys={[{ key: "co2", name: "CO2 saved (kg)", color: "oklch(0.6 0.17 158)" }]}
                  height={280}
                />
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-3xl border border-border/60 bg-card shadow-elegant">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">CO2 (kg)</TableHead>
                  <TableHead className="text-right">Fuel (L)</TableHead>
                  <TableHead className="text-right">Tree-years</TableHead>
                  <TableHead className="text-right">Rides</TableHead>
                  <TableHead className="text-right">Passenger trips</TableHead>
                  <TableHead className="text-right">Unique riders</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.months.map((m) => (
                  <TableRow key={m.month}>
                    <TableCell className="font-medium">{monthLabel(m.month)}</TableCell>
                    <TableCell className="text-right">{num(m.co2Kg, 2)}</TableCell>
                    <TableCell className="text-right">{num(m.fuelL, 2)}</TableCell>
                    <TableCell className="text-right">{num(m.treeYears, 2)}</TableCell>
                    <TableCell className="text-right">{num(m.rides, 0)}</TableCell>
                    <TableCell className="text-right">{num(m.passengerTrips, 0)}</TableCell>
                    <TableCell className="text-right">{num(m.uniqueRiders, 0)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="font-bold">
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right">{num(report.totals.co2Kg, 2)}</TableCell>
                  <TableCell className="text-right">{num(report.totals.fuelL, 2)}</TableCell>
                  <TableCell className="text-right">{num(report.totals.treeYears, 2)}</TableCell>
                  <TableCell className="text-right">{num(report.totals.rides, 0)}</TableCell>
                  <TableCell className="text-right">
                    {num(report.totals.passengerTrips, 0)}
                  </TableCell>
                  <TableCell className="text-right">{num(report.totals.uniqueRiders, 0)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div className="flex gap-3 rounded-2xl border border-border/60 bg-muted/40 p-4 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{methodologyNote(report)}</p>
          </div>
        </>
      )}
    </SectionPage>
  );
}
