import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, MapPin, Phone, CheckCircle2, User, Car, Clock, Shield } from "lucide-react";
import { motion } from "framer-motion";

const SOS = [
  { user: "Isha Rao", college: "BITS · IT '27", driver: "Kabir Menon", ride: "RIDE-8492", location: "Sector 4 · Near Library", coords: "12.9721° N, 77.5933° E", time: "23m ago", status: "active", severity: "high" },
  { user: "Rohan Verma", college: "IIT · ME '26", driver: "Priya Nair", ride: "RIDE-8221", location: "South Gate", coords: "12.9698° N, 77.5900° E", time: "1h ago", status: "resolved", severity: "medium" },
  { user: "Priya Nair", college: "MIT · EE '25", driver: "Dev Malhotra", ride: "RIDE-8109", location: "East Residency", coords: "12.9760° N, 77.5981° E", time: "yesterday", status: "resolved", severity: "low" },
];

export const Route = createFileRoute("/admin/_app/sos")({
  component: () => (
    <SectionPage title="SOS reports" subtitle="Emergency alerts triggered by students in real time." action={<Badge className="bg-destructive/10 text-destructive hover:bg-destructive/10 gap-1"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive/70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" /></span> 1 active</Badge>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-destructive/30 bg-destructive/5 p-5"><div className="text-xs font-semibold uppercase tracking-widest text-destructive">Active</div><div className="mt-1 text-3xl font-black text-destructive">1</div><div className="text-xs text-muted-foreground">Requires action</div></div>
        <div className="rounded-3xl border border-border/60 bg-card p-5"><div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Resolved · 7d</div><div className="mt-1 text-3xl font-black">12</div><div className="text-xs text-primary">Avg response 3.2 min</div></div>
        <div className="rounded-3xl border border-border/60 bg-card p-5"><div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Safety score</div><div className="mt-1 text-3xl font-black text-primary">A+</div><div className="text-xs text-muted-foreground">Above campus avg</div></div>
      </div>
      <div className="space-y-3">
        {SOS.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
            className={`rounded-3xl border p-5 shadow-elegant transition-shadow hover:shadow-glow ${s.status === "active" ? "border-destructive/40 bg-destructive/5" : "border-border/60 bg-card"}`}
          >
            <div className="flex flex-wrap items-start gap-4">
              <div className={`grid h-11 w-11 place-items-center rounded-2xl ${s.status === "active" ? "bg-destructive text-white animate-pulse" : "bg-secondary text-muted-foreground"}`}>
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{s.user} triggered SOS</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {s.location}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {s.time}</span>
                </div>
                <div className="mt-3 grid gap-2 rounded-2xl bg-background/60 p-3 text-xs sm:grid-cols-3">
                  <div className="flex items-center gap-2"><User className="h-3.5 w-3.5 text-muted-foreground" /><div><div className="font-semibold">{s.user}</div><div className="text-muted-foreground">{s.college}</div></div></div>
                  <div className="flex items-center gap-2"><Shield className="h-3.5 w-3.5 text-muted-foreground" /><div><div className="font-semibold">{s.driver}</div><div className="text-muted-foreground">Driver</div></div></div>
                  <div className="flex items-center gap-2"><Car className="h-3.5 w-3.5 text-muted-foreground" /><div><div className="font-semibold">{s.ride}</div><div className="text-muted-foreground truncate">{s.coords}</div></div></div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  <Badge className={s.status === "active" ? "bg-destructive text-white hover:bg-destructive" : "bg-emerald-soft text-primary hover:bg-emerald-soft"}>{s.status.toUpperCase()}</Badge>
                  <Badge variant="outline">{s.severity}</Badge>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline"><Phone className="mr-1 h-3 w-3" /> Call</Button>
                  <Button size="sm" className="bg-brand-gradient text-brand-foreground"><CheckCircle2 className="mr-1 h-3 w-3" /> Resolve</Button>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </SectionPage>
  ),
});
