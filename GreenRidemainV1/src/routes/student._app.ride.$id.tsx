import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Star, ShieldCheck, MapPin, Navigation, Clock, Users, Leaf, Sparkles, Phone, Share2,
  ArrowRight, CheckCircle2, Car, MessageSquare, Zap, Coins,
} from "lucide-react";
import { RIDES } from "@/lib/greenride-data";
import { BookingStatusTimeline, type BookingStatus } from "@/components/student/BookingStatusTimeline";
import { RideJourneyTimeline, type JourneyStage } from "@/components/ride/RideJourneyTimeline";
import { BookingQueue } from "@/components/ride/BookingQueue";

export const Route = createFileRoute("/student/_app/ride/$id")({
  component: RideDetails,
});

const STATUS_TO_STAGE: Partial<Record<BookingStatus, JourneyStage>> = {
  requested: "book",
  waiting: "waiting",
  accepted: "accepted",
  confirmed: "coming",
};

function RideDetails() {
  const { id } = useParams({ from: "/student/_app/ride/$id" });
  const ride = RIDES.find((r) => r.id === id) ?? RIDES[0];
  const [status, setStatus] = useState<BookingStatus | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);

  function book() {
    setStatus("requested");
    setTimeout(() => setStatus("waiting"), 800);
    setTimeout(() => setStatus("accepted"), 2200);
    setTimeout(() => setStatus("confirmed"), 3600);
    setTimeout(() => setCompleted(true), 6000);
  }

  return (
    <SectionPage
      title="Ride details"
      subtitle={`Ride ${ride.id.toUpperCase()} · matched by GreenRide AI`}
      action={
        <div className="flex gap-2">
          <Link to="/student/find"><Button variant="outline" size="sm">Back to results</Button></Link>
        </div>
      }
    >
      {/* Complete ride journey */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="mb-6 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">Ride journey</div>
            <div className="text-xs text-muted-foreground">Every step from search to green coins.</div>
          </div>
          <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">
            <Sparkles className="mr-1 h-3 w-3" /> Live
          </Badge>
        </div>
        <RideJourneyTimeline
          current={status ? (STATUS_TO_STAGE[status] ?? "book") : "details"}
        />
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* Map + route */}
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
            <MapMock from={ride.from} to={ride.to} />
            <div className="absolute left-4 top-4 flex items-center gap-2">
              <Badge className="bg-brand-gradient text-white shadow-glow"><Sparkles className="mr-1 h-3 w-3" /> {ride.aiMatch}% AI match</Badge>
              {ride.green && (
                <Badge variant="outline" className="border-primary/30 bg-white/80 text-primary backdrop-blur">
                  <Leaf className="mr-1 h-3 w-3" /> Green ride
                </Badge>
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Route</div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-secondary/40 p-4">
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground"><MapPin className="h-3 w-3 text-primary" /> Pickup</div>
                <div className="mt-1 font-semibold">{ride.from}</div>
                <div className="text-xs text-muted-foreground">Arrives at {ride.time}</div>
              </div>
              <div className="rounded-2xl bg-secondary/40 p-4">
                <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground"><Navigation className="h-3 w-3 text-info" /> Destination</div>
                <div className="mt-1 font-semibold">{ride.to}</div>
                <div className="text-xs text-muted-foreground">Drop ~ 08:27 AM</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
              <Metric icon={<Clock className="h-4 w-4 text-primary" />} value={ride.eta} label="ETA" />
              <Metric icon={<Navigation className="h-4 w-4 text-primary" />} value={ride.distance} label="Distance" />
              <Metric icon={<Users className="h-4 w-4 text-primary" />} value={`${ride.seats}`} label="Seats" />
              <Metric icon={<Zap className="h-4 w-4 text-primary" />} value={`${ride.aiMatch}%`} label="Match" tone="brand" />
            </div>
          </div>

          {/* Why matched */}
          <div className="rounded-3xl border border-primary/20 bg-emerald-soft p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary">
              <Sparkles className="h-4 w-4" /> Why GreenRide AI matched this ride
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                "Same pickup and drop window as your usual 8:15 AM route",
                "Driver's trust score (96) is above your safety threshold",
                `${ride.vehicle} is an EV — saves 1.2 kg CO₂ per shared trip`,
                "Verified women-friendly ride matches your preference",
              ].map((r) => (
                <li key={r} className="flex items-start gap-2 text-xs text-foreground">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> {r}
                </li>
              ))}
            </ul>
          </div>

          {/* Booking status */}
          <AnimatePresence>
            {status && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
              >
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">Booking status</div>
                  <Badge className={status === "confirmed" ? "bg-emerald-soft text-primary hover:bg-emerald-soft" : "bg-warning/15 text-warning hover:bg-warning/15"}>
                    {status[0].toUpperCase() + status.slice(1)}
                  </Badge>
                </div>
                <div className="mt-4"><BookingStatusTimeline status={status} /></div>
                {status === "confirmed" && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button className="bg-brand-gradient text-brand-foreground shadow-glow">Track live</Button>
                    <Button variant="outline"><MessageSquare className="mr-1 h-4 w-4" /> Message driver</Button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Booking queue — driver A rejects → B accepts */}
          <AnimatePresence>
            {status === "waiting" && (
              <motion.div key="queue" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <BookingQueue />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Ride completed → rating → green coins */}
          <AnimatePresence>
            {completed && (
              <motion.div
                key="complete"
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                className="space-y-4 rounded-3xl border border-primary/20 bg-emerald-soft/60 p-6 shadow-elegant"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-primary">Ride completed 🎉</div>
                    <div className="text-xs text-muted-foreground">Rate {ride.driver} to award green coins.</div>
                  </div>
                  <Badge className="bg-primary text-primary-foreground">Completed</Badge>
                </div>

                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setRating(n)}>
                      <Star className={`h-8 w-8 transition-colors ${rating && n <= rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/40 hover:text-yellow-400"}`} />
                    </button>
                  ))}
                </div>

                <AnimatePresence>
                  {rating && (
                    <motion.div
                      key="coins"
                      initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                      className="flex items-center gap-3 rounded-2xl bg-white/70 p-4"
                    >
                      <motion.div
                        animate={{ rotate: [0, -8, 8, 0] }}
                        transition={{ duration: 0.8 }}
                        className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow"
                      >
                        <Coins className="h-6 w-6" />
                      </motion.div>
                      <div className="flex-1">
                        <div className="text-sm font-semibold">+24 Green Coins</div>
                        <div className="text-xs text-muted-foreground">Saved 1.2 kg CO₂ · added to your history.</div>
                      </div>
                      <Link to="/student/history">
                        <Button size="sm" variant="outline" className="rounded-2xl">View history</Button>
                      </Link>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Driver card */}
        <div className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center gap-3">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-gradient text-lg font-bold text-white shadow-glow">{ride.avatar}</div>
              <div>
                <div className="text-lg font-bold">{ride.driver}</div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" /> {ride.rating}
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Trust {ride.trust}
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-secondary/40 p-2"><div className="font-bold">128</div><div className="text-muted-foreground">Rides</div></div>
              <div className="rounded-xl bg-secondary/40 p-2"><div className="font-bold">4.9</div><div className="text-muted-foreground">Rating</div></div>
              <div className="rounded-xl bg-emerald-soft p-2"><div className="font-bold text-primary">On-time</div><div className="text-muted-foreground">98%</div></div>
            </div>
            <div className="mt-4 rounded-2xl border border-border/60 bg-secondary/40 p-3">
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground"><Car className="h-3 w-3" /> Vehicle</div>
              <div className="mt-1 text-sm font-semibold">{ride.vehicle}</div>
              <div className="text-xs text-muted-foreground">{ride.plate}</div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {ride.tags.map((t) => <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>)}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="outline" className="flex-1"><Phone className="mr-1 h-4 w-4" /> Call</Button>
              <Button variant="outline" className="flex-1"><Share2 className="mr-1 h-4 w-4" /> Share</Button>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Fare</div>
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">Split fare</Badge>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <Row label="Base fare" value={`₹${ride.price - 4}`} />
              <Row label="Platform fee" value="₹4" />
              <Row label="Green rebate" value="− ₹2" tone="primary" />
              <div className="mt-2 flex items-baseline justify-between border-t border-border pt-3">
                <span className="text-sm">Your share</span>
                <span className="text-2xl font-black">₹{ride.price - 2}</span>
              </div>
            </div>
            <Button
              onClick={book}
              disabled={!!status}
              className="mt-5 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
            >
              {status ? "Booking in progress…" : <>Book this ride <ArrowRight className="ml-1 h-4 w-4" /></>}
            </Button>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">Free cancellation up to 5 min before pickup.</p>
          </div>
        </div>
      </div>
    </SectionPage>
  );
}

function Metric({ icon, value, label, tone }: { icon: React.ReactNode; value: string; label: string; tone?: "brand" }) {
  return (
    <div className={`rounded-xl p-2 ${tone === "brand" ? "bg-emerald-soft" : "bg-secondary/50"}`}>
      <div className="mx-auto flex justify-center">{icon}</div>
      <div className={`mt-1 font-bold ${tone === "brand" ? "text-primary" : ""}`}>{value}</div>
      <div className="text-muted-foreground">{label}</div>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "primary" }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={tone === "primary" ? "font-semibold text-primary" : "font-semibold"}>{value}</span>
    </div>
  );
}

function MapMock({ from, to }: { from: string; to: string }) {
  return (
    <div className="relative h-72 w-full overflow-hidden bg-[oklch(0.96_0.02_170)]">
      {/* Streets grid */}
      <svg viewBox="0 0 800 320" className="absolute inset-0 h-full w-full">
        <defs>
          <pattern id="streets" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke="oklch(0.88 0.02 170)" strokeWidth="1" />
          </pattern>
          <linearGradient id="mapfade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.98 0.02 170)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="oklch(0.9 0.05 155)" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <rect width="800" height="320" fill="url(#mapfade)" />
        <rect width="800" height="320" fill="url(#streets)" />
        {/* River / greenway */}
        <path d="M 0 220 C 200 180, 400 260, 800 200" stroke="oklch(0.72 0.12 200)" strokeWidth="14" fill="none" opacity="0.55" strokeLinecap="round" />
        <path d="M 0 80 C 150 130, 500 40, 800 90" stroke="oklch(0.7 0.15 158)" strokeWidth="6" fill="none" opacity="0.3" strokeDasharray="6 8" />
        {/* Route line */}
        <motion.path
          d="M 90 240 C 220 210, 320 160, 430 170 S 620 130, 720 80"
          stroke="oklch(0.55 0.17 158)"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.3, ease: "easeOut" }}
        />
        {/* Pickup marker */}
        <g transform="translate(80, 230)">
          <circle r="14" fill="oklch(0.55 0.17 158)" opacity="0.25" />
          <circle r="7" fill="oklch(0.55 0.17 158)" />
          <circle r="3" fill="#fff" />
        </g>
        {/* Drop marker */}
        <g transform="translate(720, 70)">
          <circle r="14" fill="oklch(0.6 0.15 245)" opacity="0.25" />
          <circle r="7" fill="oklch(0.6 0.15 245)" />
          <circle r="3" fill="#fff" />
        </g>
        {/* Vehicle marker */}
        <motion.g
          initial={{ offsetDistance: "0%" }}
          animate={{ offsetDistance: "60%" }}
          transition={{ duration: 4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
          style={{ offsetPath: "path('M 90 240 C 220 210, 320 160, 430 170 S 620 130, 720 80')" } as React.CSSProperties}
        >
          <circle r="10" fill="#fff" stroke="oklch(0.55 0.17 158)" strokeWidth="3" />
          <circle r="4" fill="oklch(0.55 0.17 158)" />
        </motion.g>
      </svg>
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-xs">
        <div className="rounded-full bg-white/90 px-3 py-1 font-semibold shadow-elegant backdrop-blur">
          <MapPin className="mr-1 inline h-3 w-3 text-primary" /> {from}
        </div>
        <div className="rounded-full bg-white/90 px-3 py-1 font-semibold shadow-elegant backdrop-blur">
          <Navigation className="mr-1 inline h-3 w-3 text-info" /> {to}
        </div>
      </div>
    </div>
  );
}