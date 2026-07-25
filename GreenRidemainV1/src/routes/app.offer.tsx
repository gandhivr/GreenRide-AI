import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Car, MapPin, Navigation, Clock, Users, Music, Luggage, Repeat, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/app/offer")({
  component: OfferRide,
});

const vehicles = [
  { name: "Tesla Model 3", meta: "EV · 4 seats · KA 05 GR 4421", tag: "Green" },
  { name: "Ather 450X", meta: "Electric scooter · 1 seat", tag: "EV" },
  { name: "Hyundai i20", meta: "Petrol · 4 seats", tag: "Standard" },
];

function OfferRide() {
  return (
    <div className="space-y-8">
      <PageHeader title="Offer a ride" subtitle="Publish an eco-ride and earn Green Points for every seat filled." action={<Button className="bg-brand-gradient text-brand-foreground shadow-glow">Publish ride</Button>} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Section title="Vehicle">
            <div className="grid gap-3 md:grid-cols-3">
              {vehicles.map((v, i) => (
                <label key={v.name} className={`cursor-pointer rounded-2xl border p-4 transition-all ${i === 0 ? "border-primary bg-emerald-soft shadow-glow" : "border-border/60 bg-card hover:border-primary/30"}`}>
                  <div className="flex items-center justify-between">
                    <Car className={`h-5 w-5 ${i === 0 ? "text-primary" : "text-muted-foreground"}`} />
                    <Badge className={i === 0 ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}>{v.tag}</Badge>
                  </div>
                  <div className="mt-3 text-sm font-semibold">{v.name}</div>
                  <div className="text-xs text-muted-foreground">{v.meta}</div>
                </label>
              ))}
            </div>
          </Section>

          <Section title="Route">
            <div className="grid gap-3 md:grid-cols-2">
              <Field icon={<MapPin className="h-4 w-4 text-primary" />} label="Pickup" placeholder="North Gate Hostel" />
              <Field icon={<Navigation className="h-4 w-4 text-info" />} label="Destination" placeholder="Main Campus — Block A" />
              <Field icon={<MapPin className="h-4 w-4 text-primary" />} label="Stopover (optional)" placeholder="Library Lane" />
              <Field icon={<Navigation className="h-4 w-4 text-primary" />} label="Additional drop" placeholder="Innovation Hub" />
            </div>
          </Section>

          <Section title="Schedule">
            <div className="grid gap-3 md:grid-cols-3">
              <Field icon={<Clock className="h-4 w-4 text-primary" />} label="Departure" placeholder="08:15 AM" />
              <Field icon={<Users className="h-4 w-4 text-primary" />} label="Seats" placeholder="3 seats" />
              <Field label="Fare / seat" placeholder="₹22" />
            </div>
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-4">
              <div className="flex items-center gap-3">
                <Repeat className="h-4 w-4 text-primary" />
                <div>
                  <div className="text-sm font-semibold">Repeat weekly</div>
                  <div className="text-xs text-muted-foreground">Mon–Fri, 08:15 AM. Auto-publish 24h prior.</div>
                </div>
              </div>
              <Switch defaultChecked />
            </div>
          </Section>

          <Section title="Preferences">
            <div className="grid gap-3 md:grid-cols-2">
              {[
                { icon: ShieldCheck, label: "Helmet provided", desc: "Second helmet on board" },
                { icon: Music, label: "Music", desc: "Passengers can queue songs" },
                { icon: Users, label: "Women only", desc: "Only verified female riders" },
                { icon: Luggage, label: "Luggage allowed", desc: "Backpacks + small bags" },
              ].map((p) => (
                <div key={p.label} className="flex items-center justify-between rounded-2xl border border-border/60 bg-card p-4">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-soft text-primary">
                      <p.icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">{p.label}</div>
                      <div className="text-xs text-muted-foreground">{p.desc}</div>
                    </div>
                  </div>
                  <Switch defaultChecked={p.label !== "Women only"} />
                </div>
              ))}
            </div>
          </Section>
        </div>

        <aside className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
            <div className="text-xs uppercase tracking-widest text-white/80">Estimated earnings</div>
            <div className="mt-2 text-4xl font-black">₹66</div>
            <div className="mt-1 text-sm text-white/85">3 seats · +36 Green Points</div>
            <div className="mt-5 rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs text-white/70">CO₂ potential</div>
              <div className="text-lg font-bold">–4.8 kg per trip</div>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Publish preview</div>
            <div className="mt-3 rounded-2xl border border-border/60 bg-secondary/40 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <MapPin className="h-3.5 w-3.5 text-primary" /> North Gate → Block A
              </div>
              <div className="mt-1 text-xs text-muted-foreground">08:15 AM · 3 seats · Tesla Model 3</div>
              <div className="mt-3 flex flex-wrap gap-1">
                {["Helmet", "Music", "Luggage", "EV"].map((t) => (
                  <span key={t} className="rounded-full bg-emerald-soft px-2 py-0.5 text-[10px] font-medium text-primary">{t}</span>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
      <div className="mb-4 text-sm font-semibold">{title}</div>
      {children}
    </div>
  );
}

function Field({ icon, label, placeholder }: { icon?: React.ReactNode; label: string; placeholder: string }) {
  return (
    <div>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      <div className="relative mt-1.5">
        {icon && <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">{icon}</div>}
        <Input className={`h-11 rounded-2xl ${icon ? "pl-9" : ""}`} placeholder={placeholder} />
      </div>
    </div>
  );
}
