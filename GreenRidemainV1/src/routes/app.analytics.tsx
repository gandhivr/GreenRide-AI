import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard, Bars, Sparkline } from "@/components/app/parts";
import { BarChart3, Users, Route as RouteIcon, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/app/analytics")({
  component: Analytics,
});

const routes = [
  { name: "North Gate → Block A", trips: 421, share: 92 },
  { name: "East Res → Engineering", trips: 342, share: 78 },
  { name: "Library → Innovation Hub", trips: 289, share: 66 },
  { name: "South Gate → Sports Complex", trips: 214, share: 48 },
  { name: "West Hostel → Auditorium", trips: 178, share: 40 },
];

function Analytics() {
  return (
    <div className="space-y-8">
      <PageHeader title="Analytics" subtitle="Campus ride trends, hotspots and growth." />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Daily active users" value="12,482" delta="+8.4% WoW" icon={<Users className="h-4 w-4" />} />
        <StatCard label="Rides completed" value="3.4M" delta="+142K this month" icon={<RouteIcon className="h-4 w-4" />} />
        <StatCard label="Monthly growth" value="+22%" delta="Above target" icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Peak hour" value="08:15" delta="Mon–Fri" icon={<BarChart3 className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Ride trends</div>
              <div className="text-xs text-muted-foreground">Rides / day · last 30 days</div>
            </div>
          </div>
          <div className="mt-6">
            <Bars data={[42, 58, 72, 61, 88, 94, 76, 82, 96, 110, 128, 142]} labels={["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8", "W9", "W10", "W11", "W12"]} />
          </div>
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Carbon reduction</div>
          <div className="mt-3 text-3xl font-black text-primary">1.24M kg</div>
          <div className="text-xs text-muted-foreground">CO₂ avoided across campuses</div>
          <Sparkline className="mt-4 h-20" data={[3, 5, 4, 8, 7, 12, 15, 18, 22, 28, 34, 42]} />
        </div>
      </div>

      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="mb-4 flex items-center justify-between">
          <div className="text-sm font-semibold">Popular campus routes</div>
          <div className="text-xs text-muted-foreground">Past 7 days</div>
        </div>
        <div className="space-y-3">
          {routes.map((r) => (
            <div key={r.name} className="flex items-center gap-4">
              <div className="w-64 shrink-0 text-sm font-medium">{r.name}</div>
              <div className="relative flex-1 overflow-hidden rounded-full bg-secondary/60">
                <div className="h-3 rounded-full bg-brand-gradient" style={{ width: `${r.share}%` }} />
              </div>
              <div className="w-16 text-right text-sm font-bold">{r.trips}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
