import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { Badge } from "@/components/ui/badge";
import { Bell, CheckCircle2, XCircle, AlertTriangle, Car, Trophy, Megaphone } from "lucide-react";

export const Route = createFileRoute("/app/notifications")({
  component: Notifications,
});

const groups = [
  {
    label: "Today",
    items: [
      { icon: CheckCircle2, tone: "success", title: "Ride accepted", desc: "Aditi accepted your ride for 08:15 AM.", t: "12m ago" },
      { icon: Car, tone: "info", title: "Driver arriving", desc: "Your driver is 2 min away from North Gate.", t: "38m ago" },
      { icon: Trophy, tone: "brand", title: "You unlocked Eco Streak", desc: "5 green rides in a row · +50 GP", t: "2h ago" },
    ],
  },
  {
    label: "Earlier",
    items: [
      { icon: XCircle, tone: "danger", title: "Ride cancelled", desc: "Rohan cancelled the 09:00 AM shared ride.", t: "yesterday" },
      { icon: AlertTriangle, tone: "warning", title: "Emergency alert nearby", desc: "An SOS near you was resolved by GreenRide safety staff", t: "yesterday" },
      { icon: Megaphone, tone: "info", title: "Announcement", desc: "Semester break — reduced ride frequency next week.", t: "2d ago" },
    ],
  },
];

const toneMap: Record<string, string> = {
  success: "bg-emerald-soft text-primary",
  info: "bg-info/10 text-info",
  danger: "bg-destructive/10 text-destructive",
  warning: "bg-warning/15 text-warning",
  brand: "bg-brand-gradient text-white",
};

function Notifications() {
  return (
    <div className="space-y-8">
      <PageHeader title="Notifications" subtitle="Rides, alerts, and campus announcements." action={<Badge variant="outline">3 unread</Badge>} />

      <div className="space-y-8">
        {groups.map((g) => (
          <div key={g.label}>
            <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{g.label}</div>
            <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
              {g.items.map((n, i) => (
                <div key={i} className={`flex items-start gap-4 p-5 ${i < g.items.length - 1 ? "border-b border-border/60" : ""}`}>
                  <div className={`grid h-10 w-10 place-items-center rounded-2xl ${toneMap[n.tone]}`}>
                    <n.icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold">{n.title}</div>
                    <div className="text-xs text-muted-foreground">{n.desc}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{n.t}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
