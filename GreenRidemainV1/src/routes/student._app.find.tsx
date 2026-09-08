import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  Search, Leaf, Sparkles, Users, Clock, Navigation, Star, ShieldCheck, MapPin, ArrowRight, Zap, Car,
} from "lucide-react";
import { RIDES } from "@/lib/greenride-data";
import { fadeUp, stagger } from "@/components/student/motion";
import { AISearchOverlay } from "@/components/ride/AISearchOverlay";
import { SkeletonRideCards } from "@/components/realtime/Skeletons";

export const Route = createFileRoute("/student/_app/find")({
  component: FindRide,
});

function FindRide() {
  const [gender, setGender] = useState("any");
  const [rideType, setRideType] = useState("any");
  const [seats, setSeats] = useState([1]);
  const [greenOnly, setGreenOnly] = useState(false);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(true);

  const runSearch = () => {
    setSearching(true);
    setShowResults(false);
    setTimeout(() => { setSearching(false); setShowResults(true); }, 2200);
  };

  const results = useMemo(() => RIDES.filter((r) => r.seats >= seats[0] && (!greenOnly || r.green)), [seats, greenOnly]);

  return (
    <SectionPage
      title="Find a ride"
      subtitle="AI-matched, verified, campus-only rides — updated in real time."
      action={<Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary gap-1"><Sparkles className="h-3 w-3" /> {results.length} live matches</Badge>}
    >
      {/* Search + filters */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto_auto]">
          <div className="relative">
            <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
            <Input placeholder="Pickup (e.g. North Gate)" className="h-12 rounded-2xl pl-9" defaultValue="North Gate Hostel" />
          </div>
          <div className="relative">
            <Navigation className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-info" />
            <Input placeholder="Destination (e.g. Block A)" className="h-12 rounded-2xl pl-9" defaultValue="Main Campus — Block A" />
          </div>
          <Input type="date" className="h-12 rounded-2xl md:w-40" />
          <Input type="time" className="h-12 rounded-2xl md:w-32" defaultValue="08:15" />
          <Button onClick={runSearch} className="h-12 rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"><Search className="mr-1 h-4 w-4" /> Search</Button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-4">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Gender preference</Label>
            <Select value={gender} onValueChange={setGender}>
              <SelectTrigger className="mt-1.5 h-11 rounded-2xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">No preference</SelectItem>
                <SelectItem value="women">Women only</SelectItem>
                <SelectItem value="men">Men only</SelectItem>
                <SelectItem value="mixed">Mixed group</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Ride type</Label>
            <Select value={rideType} onValueChange={setRideType}>
              <SelectTrigger className="mt-1.5 h-11 rounded-2xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any vehicle</SelectItem>
                <SelectItem value="ev">Electric (EV)</SelectItem>
                <SelectItem value="bike">Bike / Scooter</SelectItem>
                <SelectItem value="car">Car</SelectItem>
                <SelectItem value="shuttle">Campus shuttle</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Seats required</Label>
            <div className="mt-3 flex items-center gap-3">
              <Slider value={seats} onValueChange={setSeats} min={1} max={4} step={1} className="flex-1" />
              <div className="w-10 rounded-xl bg-secondary px-2 py-1 text-center text-sm font-semibold">{seats[0]}</div>
            </div>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Quick filters</Label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { l: "Green only", key: "green", active: greenOnly, toggle: () => setGreenOnly((v) => !v) },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={f.toggle}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${f.active ? "border-primary/40 bg-brand-gradient text-white" : "border-border/60 bg-secondary/40 hover:border-primary/40 hover:bg-emerald-soft"}`}
                >
                  <Leaf className="mr-1 inline h-3 w-3" /> {f.l}
                </button>
              ))}
              {["Women only", "Helmet", "AC", "Under ₹25"].map((t) => (
                <button key={t} className="rounded-full border border-border/60 bg-secondary/40 px-3 py-1 text-xs hover:border-primary/40 hover:bg-emerald-soft">{t}</button>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      <AISearchOverlay open={searching} />

      {/* Results */}
      {!showResults ? (
        <SkeletonRideCards count={4} />
      ) : (
      <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="grid gap-4 lg:grid-cols-2">
        {results.map((r) => (
          <motion.div
            variants={fadeUp}
            key={r.id}
            className="group relative overflow-hidden rounded-3xl border border-border/60 bg-card p-6 shadow-elegant transition-all hover:-translate-y-0.5 hover:border-primary/40"
          >
            <div className="absolute right-6 top-6 flex items-center gap-2">
              {r.green && (
                <Badge variant="outline" className="gap-1 border-primary/30 bg-emerald-soft text-primary">
                  <Leaf className="h-3 w-3" /> Green
                </Badge>
              )}
              <Badge className="bg-brand-gradient text-white hover:bg-brand-gradient">
                <Sparkles className="mr-1 h-3 w-3" /> {r.aiMatch}% match
              </Badge>
            </div>
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">{r.avatar}</div>
              <div>
                <div className="font-semibold">{r.driver}</div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {r.rating}
                  <ShieldCheck className="h-3 w-3 text-primary" /> Trust {r.trust}
                  <Car className="h-3 w-3" /> {r.vehicle}
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-secondary/40 p-3">
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground"><MapPin className="h-3 w-3 text-primary" /> Pickup</div>
                <div className="mt-0.5 font-medium">{r.from}</div>
              </div>
              <div className="rounded-2xl bg-secondary/40 p-3">
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground"><Navigation className="h-3 w-3 text-info" /> Drop</div>
                <div className="mt-0.5 font-medium">{r.to}</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-xl bg-secondary/50 p-2"><Clock className="mx-auto h-3.5 w-3.5 text-primary" /><div className="mt-1 font-bold">{r.eta}</div><div className="text-muted-foreground">ETA</div></div>
              <div className="rounded-xl bg-secondary/50 p-2"><Navigation className="mx-auto h-3.5 w-3.5 text-primary" /><div className="mt-1 font-bold">{r.distance}</div><div className="text-muted-foreground">Distance</div></div>
              <div className="rounded-xl bg-secondary/50 p-2"><Users className="mx-auto h-3.5 w-3.5 text-primary" /><div className="mt-1 font-bold">{r.seats}</div><div className="text-muted-foreground">Seats</div></div>
              <div className="rounded-xl bg-emerald-soft p-2"><Zap className="mx-auto h-3.5 w-3.5 text-primary" /><div className="mt-1 font-bold text-primary">{r.aiMatch}%</div><div className="text-muted-foreground">Match</div></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {r.tags.map((t) => <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>)}
            </div>
            <div className="mt-5 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">Ride price</div>
                <div className="text-xl font-black">₹{r.price}</div>
              </div>
              <div className="flex gap-2">
                <Link to="/student/ride/$id" params={{ id: r.id }}>
                  <Button variant="outline" className="rounded-2xl">View details</Button>
                </Link>
                <Link to="/student/ride/$id" params={{ id: r.id }}>
                  <Button className="rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow">Book ride <ArrowRight className="ml-1 h-4 w-4" /></Button>
                </Link>
              </div>
            </div>
          </motion.div>
        ))}
      </motion.div>
      )}
    </SectionPage>
  );
}