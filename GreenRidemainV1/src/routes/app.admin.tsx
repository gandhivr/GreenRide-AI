import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard } from "@/components/app/parts";
import { LEADERS } from "@/lib/greenride-data";
import { Users, ShieldCheck, AlertTriangle, Car, CheckCircle2, XCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/app/admin")({
  component: Admin,
});

const pending = [
  { name: "Kabir Menon", college: "IIT Delhi · ME '25", type: "Vehicle", id: "KA 02 EC 9911" },
  { name: "Isha Rao", college: "BITS · IT '27", type: "Student ID", id: "BITS-IT-27-118" },
  { name: "Dev Malhotra", college: "MIT · CS '25", type: "Driver", id: "DL-2024-88712" },
  { name: "Mira Kapoor", college: "NIT · AR '26", type: "Vehicle", id: "TN 09 CB 4412" },
];

function Admin() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Admin panel"
        subtitle="Approve students, drivers, vehicles and review SOS reports."
        action={
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="w-64 rounded-full pl-9" placeholder="Search users…" />
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Active users" value="12,482" delta="+8.4% WoW" icon={<Users className="h-4 w-4" />} />
        <StatCard label="Pending verifications" value="42" delta="Review queue" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatCard label="SOS reports" value="3" delta="This week" icon={<AlertTriangle className="h-4 w-4" />} />
        <StatCard label="Rides today" value="1,284" delta="+142 vs. yday" icon={<Car className="h-4 w-4" />} />
      </div>

      <div className="rounded-3xl border border-border/60 bg-card shadow-elegant">
        <div className="flex items-center justify-between border-b border-border/60 p-5">
          <div>
            <div className="text-sm font-semibold">Pending verifications</div>
            <div className="text-xs text-muted-foreground">Approve students, drivers and vehicle papers</div>
          </div>
          <Button variant="outline" size="sm">View all</Button>
        </div>
        <div className="divide-y divide-border">
          {pending.map((p) => (
            <div key={p.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 p-5">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
                  {p.name.split(" ").map((n) => n[0]).join("")}
                </div>
                <div>
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{p.college} · {p.id}</div>
                </div>
              </div>
              <Badge variant="outline">{p.type}</Badge>
              <Button size="sm" variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10">
                <XCircle className="mr-1 h-4 w-4" /> Reject
              </Button>
              <Button size="sm" className="bg-brand-gradient text-brand-foreground">
                <CheckCircle2 className="mr-1 h-4 w-4" /> Approve
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Top active students</div>
          <div className="mt-4 divide-y divide-border">
            {LEADERS.slice(0, 5).map((u) => (
              <div key={u.rank} className="flex items-center gap-3 py-3">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{u.avatar}</div>
                <div className="flex-1">
                  <div className="text-sm font-semibold">{u.name}</div>
                  <div className="text-xs text-muted-foreground">{u.college} · {u.rides} rides</div>
                </div>
                <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">{u.points.toLocaleString()}</Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Campus heatmap</div>
          <div className="mt-3 grid grid-cols-8 gap-1">
            {Array.from({ length: 64 }).map((_, i) => {
              const intensity = Math.random();
              return (
                <div
                  key={i}
                  className="aspect-square rounded-md"
                  style={{ backgroundColor: `oklch(${0.95 - intensity * 0.35} ${0.05 + intensity * 0.15} 155)` }}
                />
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>Low demand</span>
            <span>High demand</span>
          </div>
        </div>
      </div>
    </div>
  );
}
