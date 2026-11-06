import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Bell, CheckCircle2, XCircle, Wallet, Users } from "lucide-react";

const items = [
  { icon: CheckCircle2, tone: "success", title: "Ride completed", desc: "North Gate → Block A · Shared commute completed", t: "10m ago" },
  { icon: Users, tone: "info", title: "New booking request", desc: "Rohan Verma requested seat for 09:00 AM", t: "22m ago" },
  { icon: Users, tone: "brand", title: "Green Commute Milestone", desc: "50+ shared rides completed on campus", t: "1d ago" },
  { icon: XCircle, tone: "danger", title: "Ride cancelled by passenger", desc: "Aarav cancelled the 08:00 AM ride", t: "2d ago" },
];

const toneMap: Record<string, string> = {
  success: "bg-emerald-soft text-primary",
  info: "bg-info/10 text-info",
  danger: "bg-destructive/10 text-destructive",
  brand: "bg-brand-gradient text-white",
};

export const Route = createFileRoute("/driver/_app/notifications")({
  component: () => (
    <SectionPage title="Notifications" subtitle="Requests, payouts, and alerts." action={<Badge variant="outline"><Bell className="mr-1 h-3 w-3" /> 2 unread</Badge>}>
      <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
        {items.map((n, i) => (
          <div key={i} className={`flex items-start gap-4 p-5 ${i < items.length - 1 ? "border-b border-border/60" : ""}`}>
            <div className={`grid h-10 w-10 place-items-center rounded-2xl ${toneMap[n.tone]}`}><n.icon className="h-4 w-4" /></div>
            <div className="flex-1"><div className="text-sm font-semibold">{n.title}</div><div className="text-xs text-muted-foreground">{n.desc}</div></div>
            <div className="text-xs text-muted-foreground">{n.t}</div>
          </div>
        ))}
      </div>
    </SectionPage>
  ),
});
