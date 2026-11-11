import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { RIDES } from "@/lib/greenride-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  MapPin,
  Navigation,
  Clock,
  Users,
  Filter,
  Star,
  Leaf,
  Sparkles,
  ShieldCheck,
  Search,
  SlidersHorizontal,
} from "lucide-react";

export const Route = createFileRoute("/app/find")({
  component: FindRide,
});

function FindRide() {
  return (
    <div className="space-y-8">
      <PageHeader title="Find a ride" subtitle="AI-matched rides on your route, ranked by compatibility." />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
            <div className="grid gap-3 md:grid-cols-2">
              <Field icon={<MapPin className="h-4 w-4 text-primary" />} label="Pickup" placeholder="North Gate Hostel" />
              <Field icon={<Navigation className="h-4 w-4 text-info" />} label="Destination" placeholder="Main Campus — Block A" />
              <Field icon={<Clock className="h-4 w-4 text-primary" />} label="Time" placeholder="08:15 AM" />
              <Field icon={<Users className="h-4 w-4 text-primary" />} label="Seats" placeholder="1 seat" />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {["Women only", "AC", "Helmet", "EV only", "Music"].map((c) => (
                  <Badge key={c} variant="outline" className="cursor-pointer rounded-full border-border/70 bg-secondary/60 hover:bg-emerald-soft hover:text-primary">
                    {c}
                  </Badge>
                ))}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm"><SlidersHorizontal className="mr-1 h-4 w-4" /> Filters</Button>
                <Button className="bg-brand-gradient text-brand-foreground shadow-glow"><Search className="mr-1 h-4 w-4" /> Search</Button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {RIDES.map((r) => (
              <div key={r.id} className="group flex flex-wrap items-center gap-5 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant transition-all hover:-translate-y-0.5 hover:border-primary/30">
                <div className="relative">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient text-lg font-bold text-white">{r.avatar}</div>
                  <div className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-card bg-emerald-soft text-primary">
                    <ShieldCheck className="h-3 w-3" />
                  </div>
                </div>
                <div className="min-w-[180px] flex-1">
                  <div className="flex items-center gap-2">
                    <div className="font-semibold">{r.driver}</div>
                    {r.green && <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><Leaf className="mr-1 h-3 w-3" /> Green</Badge>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-primary text-primary" /> {r.rating}</span>
                    <span>Trust {r.trust}</span>
                    <span>{r.vehicle}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {r.tags.map((t) => <span key={t} className="rounded-full bg-secondary/70 px-2 py-0.5 text-[10px] text-muted-foreground">{t}</span>)}
                  </div>
                </div>
                <div className="hidden text-sm md:block">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3 w-3 text-primary" /> {r.from}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Navigation className="h-3 w-3 text-info" /> {r.to}</div>
                </div>
                <div className="text-center">
                  <div className="rounded-2xl bg-emerald-soft px-3 py-2">
                    <div className="text-[10px] uppercase tracking-widest text-primary">Route Match</div>
                    <div className="text-lg font-black text-primary">{r.aiMatch}%</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">{r.eta} · {r.distance}</div>
                  <div className="text-lg font-black">₹{r.price}</div>
                  <Button size="sm" className="mt-1 bg-brand-gradient text-brand-foreground">Book ride</Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sticky top-24 h-fit space-y-5">
          <MapPreview />
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-primary" /> AI recommendations
            </div>
            <ul className="mt-4 space-y-3 text-sm">
              {[
                "Match with Priya Nair — same lab schedule this week.",
                "Cheaper carpool at 08:30 AM via East Residency (–₹6).",
                "Battery hostel demand surging — offer a return ride at 6 PM.",
              ].map((s) => (
                <li key={s} className="flex items-start gap-3 rounded-2xl border border-border/60 bg-secondary/40 p-3">
                  <div className="mt-0.5 h-2 w-2 rounded-full bg-primary" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ icon, label, placeholder }: { icon: React.ReactNode; label: string; placeholder: string }) {
  return (
    <div>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      <div className="relative mt-1.5">
        <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">{icon}</div>
        <Input className="h-11 rounded-2xl pl-9" placeholder={placeholder} />
      </div>
    </div>
  );
}

export function MapPreview() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-border/60 shadow-elegant">
      <svg viewBox="0 0 400 260" className="h-64 w-full">
        <defs>
          <linearGradient id="mapbg" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--emerald-soft)" />
            <stop offset="100%" stopColor="var(--secondary)" />
          </linearGradient>
        </defs>
        <rect width="400" height="260" fill="url(#mapbg)" />
        {[...Array(8)].map((_, i) => (
          <line key={`h${i}`} x1="0" x2="400" y1={i * 32} y2={i * 32} stroke="var(--border)" strokeWidth="0.5" />
        ))}
        {[...Array(12)].map((_, i) => (
          <line key={`v${i}`} y1="0" y2="260" x1={i * 34} x2={i * 34} stroke="var(--border)" strokeWidth="0.5" />
        ))}
        <path d="M40,220 C120,180 160,140 220,110 S320,60 370,40" stroke="var(--primary)" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="0" />
        <circle cx="40" cy="220" r="7" fill="var(--primary)" />
        <circle cx="40" cy="220" r="16" fill="var(--primary)" opacity="0.25" className="animate-pulse-ring" />
        <circle cx="370" cy="40" r="7" fill="var(--info)" />
      </svg>
      <div className="absolute left-4 top-4 rounded-xl glass px-3 py-2 text-xs font-semibold shadow-elegant">
        <span className="text-primary">●</span> Live campus map
      </div>
      <div className="absolute bottom-4 right-4 rounded-xl glass px-3 py-2 text-xs shadow-elegant">
        ETA <span className="font-bold">12 min</span> · 3.4 km
      </div>
    </div>
  );
}
