import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { fadeUp, stagger } from "@/components/student/motion";
import {
  Car,
  Bike,
  MapPin,
  Navigation,
  Plus,
  X,
  Clock,
  Users,
  Wallet,
  Music,
  Luggage,
  ShieldCheck,
  Repeat,
  Leaf,
  Sparkles,
} from "lucide-react";

export const Route = createFileRoute("/driver/_app/offer")({
  component: OfferRide,
});

const VEHICLES = [
  { id: "v1", name: "Tesla Model 3", meta: "EV · 4 seats · KA 05 GR 4421", icon: Car, tag: "Primary" },
  { id: "v2", name: "Ather 450X", meta: "Electric scooter · 1 pillion", icon: Bike, tag: "EV" },
  { id: "v3", name: "Bajaj Chetak", meta: "E-scooter · under review", icon: Bike, tag: "Pending" },
];

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

function OfferRide() {
  const [vehicle, setVehicle] = useState("v1");
  const [seats, setSeats] = useState([3]);
  const [stops, setStops] = useState<string[]>(["Library Lane"]);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [recurring, setRecurring] = useState(true);
  const [prefs, setPrefs] = useState({ helmet: true, women: false, music: true, luggage: true });

  return (
    <SectionPage
      title="Offer a ride"
      subtitle="Publish an eco-ride and earn Green Points for every seat filled."
      action={<Button className="bg-brand-gradient text-brand-foreground shadow-glow"><Sparkles className="mr-1 h-4 w-4" /> Publish ride</Button>}
    >
      <motion.div variants={stagger()} initial="hidden" animate="show" className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Section title="Vehicle" subtitle="Choose the vehicle you're driving today">
            <div className="grid gap-3 md:grid-cols-3">
              {VEHICLES.map((v) => {
                const active = vehicle === v.id;
                const Icon = v.icon;
                return (
                  <button
                    type="button"
                    key={v.id}
                    onClick={() => setVehicle(v.id)}
                    className={`text-left rounded-2xl border p-4 transition-all ${
                      active ? "border-primary bg-emerald-soft shadow-glow" : "border-border/60 bg-card hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`h-5 w-5 ${active ? "text-primary" : "text-muted-foreground"}`} />
                      <Badge className={active ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}>{v.tag}</Badge>
                    </div>
                    <div className="mt-3 text-sm font-semibold">{v.name}</div>
                    <div className="text-xs text-muted-foreground">{v.meta}</div>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section title="Route" subtitle="Pickup, drop, and any intermediate stops">
            <div className="grid gap-3 md:grid-cols-2">
              <Field icon={<MapPin className="h-4 w-4 text-primary" />} label="Pickup point" placeholder="North Gate Hostel" />
              <Field icon={<Navigation className="h-4 w-4 text-info" />} label="Destination" placeholder="Main Campus — Block A" />
            </div>
            <div className="mt-4">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Intermediate stops</Label>
              <div className="mt-2 space-y-2">
                {stops.map((s, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        className="h-11 rounded-2xl pl-9"
                        placeholder={`Stop ${i + 1}`}
                        value={s}
                        onChange={(e) => setStops(stops.map((v, idx) => (idx === i ? e.target.value : v)))}
                      />
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => setStops(stops.filter((_, idx) => idx !== i))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => setStops([...stops, ""])} className="w-full border-dashed">
                  <Plus className="mr-1 h-3 w-3" /> Add stop
                </Button>
              </div>
            </div>
          </Section>

          <Section title="Schedule" subtitle="When are you driving?">
            <div className="grid gap-3 md:grid-cols-3">
              <Field icon={<Clock className="h-4 w-4 text-primary" />} label="Departure time" placeholder="08:15 AM" />
              <Field icon={<Wallet className="h-4 w-4 text-primary" />} label="Fare / seat" placeholder="₹22" />
              <div>
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">Available seats · {seats[0]}</Label>
                <div className="mt-3"><Slider value={seats} onValueChange={setSeats} min={1} max={6} step={1} /></div>
                <div className="mt-2 flex justify-between text-[10px] text-muted-foreground"><span>1</span><span>6</span></div>
              </div>
            </div>
            <div className="mt-5 rounded-2xl border border-border/60 bg-secondary/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Repeat className="h-4 w-4 text-primary" />
                  <div>
                    <div className="text-sm font-semibold">Recurring schedule</div>
                    <div className="text-xs text-muted-foreground">Auto-publish this ride on selected days</div>
                  </div>
                </div>
                <Switch checked={recurring} onCheckedChange={setRecurring} />
              </div>
              {recurring && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {DAYS.map((d, i) => {
                    const on = days.includes(i);
                    return (
                      <button
                        type="button"
                        key={i}
                        onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}
                        className={`h-9 w-9 rounded-full text-xs font-bold transition-all ${
                          on ? "bg-brand-gradient text-white shadow-glow" : "bg-card border border-border text-muted-foreground hover:border-primary/40"
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Section>

          <Section title="Preferences" subtitle="Ride amenities and rules">
            <div className="grid gap-3 md:grid-cols-2">
              <Toggle icon={ShieldCheck} label="Helmet provided" desc="Second helmet on board" checked={prefs.helmet} onChange={(v) => setPrefs({ ...prefs, helmet: v })} />
              <Toggle icon={Users} label="Women only" desc="Only verified female riders" checked={prefs.women} onChange={(v) => setPrefs({ ...prefs, women: v })} />
              <Toggle icon={Music} label="Music" desc="Passengers can queue songs" checked={prefs.music} onChange={(v) => setPrefs({ ...prefs, music: v })} />
              <Toggle icon={Luggage} label="Luggage allowed" desc="Backpacks + small bags" checked={prefs.luggage} onChange={(v) => setPrefs({ ...prefs, luggage: v })} />
            </div>
          </Section>
        </div>

        <motion.aside variants={fadeUp} className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
            <div className="text-xs uppercase tracking-widest text-white/80">Estimated earnings</div>
            <div className="mt-2 text-4xl font-black">₹{22 * seats[0]}</div>
            <div className="mt-1 text-sm text-white/85">{seats[0]} seats · +{seats[0] * 12} Green Points</div>
            <div className="mt-5 rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="flex items-center gap-2 text-xs text-white/70"><Leaf className="h-3 w-3" /> CO₂ potential</div>
              <div className="text-lg font-bold">–{(seats[0] * 1.6).toFixed(1)} kg per trip</div>
            </div>
          </div>

          <div className="rounded-3xl border border-primary/20 bg-emerald-soft p-6">
            <div className="text-sm font-semibold text-primary flex items-center gap-2"><Sparkles className="h-4 w-4" /> AI insights</div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Insight icon={<Clock className="h-4 w-4 text-primary" />} value="08:15 AM" label="Peak demand" />
              <Insight icon={<Users className="h-4 w-4 text-primary" />} value="12 matches" label="Nearby students" />
              <Insight icon={<Wallet className="h-4 w-4 text-primary" />} value={`₹${22 * seats[0]}`} label="Expected fare" />
              <Insight icon={<Leaf className="h-4 w-4 text-primary" />} value="Green +" label="Eco bonus 20%" />
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Publish preview</div>
            <div className="mt-3 rounded-2xl border border-border/60 bg-secondary/40 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-3.5 w-3.5 text-primary" /> North Gate → Block A</div>
              <div className="mt-1 text-xs text-muted-foreground">08:15 AM · {seats[0]} seats · Tesla Model 3</div>
              <div className="mt-3 flex flex-wrap gap-1">
                {[prefs.helmet && "Helmet", prefs.music && "Music", prefs.luggage && "Luggage", prefs.women && "Women only", "EV"].filter(Boolean).map((t) => (
                  <span key={t as string} className="rounded-full bg-emerald-soft px-2 py-0.5 text-[10px] font-medium text-primary">{t as string}</span>
                ))}
              </div>
            </div>
          </div>
        </motion.aside>
      </motion.div>
    </SectionPage>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
      <div className="mb-4">
        <div className="text-sm font-semibold">{title}</div>
        {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      {children}
    </motion.div>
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

function Toggle({ icon: Icon, label, desc, checked, onChange }: { icon: React.ComponentType<{ className?: string }>; label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-card p-4">
      <div className="flex items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-soft text-primary"><Icon className="h-4 w-4" /></div>
        <div>
          <div className="text-sm font-semibold">{label}</div>
          <div className="text-xs text-muted-foreground">{desc}</div>
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function Insight({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 dark:bg-slate-900">
      {icon}
      <div className="mt-1 font-bold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}