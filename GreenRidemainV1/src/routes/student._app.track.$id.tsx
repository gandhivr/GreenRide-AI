import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SmartRouteMap } from "@/components/ride/SmartRouteMap";
import { SkeletonMap } from "@/components/realtime/Skeletons";
import {
  Phone, Share2, ShieldAlert, Clock, Gauge, Route as RouteIcon,
  MessageSquare, Star, Car, CheckCircle2, Copy,
} from "lucide-react";
import { RIDES } from "@/lib/greenride-data";
import { toast } from "sonner";

export const Route = createFileRoute("/student/_app/track/$id")({
  component: TrackPage,
});

function TrackPage() {
  const { id } = useParams({ from: "/student/_app/track/$id" });
  const ride = RIDES.find((r) => r.id === id) ?? RIDES[0];

  const [loaded, setLoaded] = useState(false);
  const [progress, setProgress] = useState(0.08);
  const [speed, setSpeed] = useState(28);

  useEffect(() => {
    const t = setTimeout(() => setLoaded(true), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      setProgress((p) => (p >= 0.98 ? 0.98 : +(p + 0.008).toFixed(3)));
      setSpeed(() => 20 + Math.round(Math.random() * 25));
    }, 1200);
    return () => clearInterval(t);
  }, []);

  const distanceTotalKm = 6.4;
  const distanceRemaining = +(distanceTotalKm * (1 - progress)).toFixed(1);
  const etaMin = Math.max(1, Math.round(distanceRemaining / Math.max(speed, 5) * 60));

  const share = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator?.clipboard) navigator.clipboard.writeText(url);
    toast.success("Ride link copied", { description: "Share it with someone you trust." });
  };

  const call = () => toast("Calling driver…", { description: `${ride.driver} · secure line` });
  const sos = () => toast.error("SOS triggered", { description: "Campus security & emergency contacts notified." });

  return (
    <SectionPage
      title="Live tracking"
      subtitle={`Ride ${ride.id.toUpperCase()} · en route to ${ride.to}`}
      action={
        <div className="flex gap-2">
          <Link to="/student/ride/$id" params={{ id: ride.id }}>
            <Button variant="outline" size="sm">Ride details</Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <div className="relative">
            {!loaded ? (
              <div className="h-[420px]"><SkeletonMap /></div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="h-[420px]"
              >
                <SmartRouteMap progress={progress} from={ride.from} to={ride.to} driverName={ride.driver} className="h-full" />
              </motion.div>
            )}

            {/* Floating live badge */}
            <div className="pointer-events-none absolute right-4 bottom-4 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold shadow-elegant backdrop-blur">
              <motion.span
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 1.4, repeat: Infinity }}
                className="h-2 w-2 rounded-full bg-red-500"
              /> LIVE
            </div>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Metric icon={Clock} label="ETA" value={`${etaMin} min`} tone="brand" />
            <Metric icon={RouteIcon} label="Distance left" value={`${distanceRemaining} km`} />
            <Metric icon={Gauge} label="Speed" value={`${speed} km/h`} />
            <Metric icon={CheckCircle2} label="Progress" value={`${Math.round(progress * 100)}%`} />
          </div>

          {/* Progress bar */}
          <div className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{ride.from}</span>
              <span>{ride.to}</span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-secondary">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-brand-gradient"
                animate={{ width: `${progress * 100}%` }}
                transition={{ ease: "easeOut", duration: 0.8 }}
              />
              <motion.div
                animate={{ left: `calc(${progress * 100}% - 8px)` }}
                transition={{ ease: "easeOut", duration: 0.8 }}
                className="absolute top-1/2 grid h-4 w-4 -translate-y-1/2 place-items-center rounded-full bg-white shadow-glow"
              >
                <Car className="h-2.5 w-2.5 text-primary" />
              </motion.div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] uppercase tracking-widest text-muted-foreground">
              <span>Picked up</span>
              <span>En route</span>
              <span>Arriving</span>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
          >
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white shadow-glow">
                {ride.avatar ?? "AS"}
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold">{ride.driver}</div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> 4.9
                  <span>·</span> Tesla Model 3 · WH · KA-01-EV-2043
                </div>
              </div>
              <Badge className="bg-emerald-soft text-primary">On the way</Badge>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <Button onClick={call} variant="outline" className="rounded-2xl">
                <Phone className="mr-2 h-4 w-4" /> Call
              </Button>
              <Link to="/student/messages" className="col-span-1">
                <Button variant="outline" className="w-full rounded-2xl">
                  <MessageSquare className="mr-2 h-4 w-4" /> Chat
                </Button>
              </Link>
              <Button onClick={share} className="rounded-2xl bg-brand-gradient text-brand-foreground">
                <Share2 className="mr-2 h-4 w-4" /> Share
              </Button>
            </div>
          </motion.div>

          {/* Share ride card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
          >
            <div className="text-sm font-semibold">Share your ride</div>
            <div className="mt-1 text-xs text-muted-foreground">Trusted contacts get a live link & auto SOS if you go off-route.</div>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-secondary/60 p-2">
              <div className="flex-1 truncate px-2 text-xs text-muted-foreground">greenride.ai/t/{ride.id}</div>
              <Button size="sm" variant="ghost" onClick={share}><Copy className="h-4 w-4" /></Button>
            </div>
          </motion.div>

          {/* SOS */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={sos}
            className="group relative w-full overflow-hidden rounded-3xl border border-destructive/40 bg-gradient-to-br from-red-500 to-rose-600 p-5 text-left text-white shadow-[0_20px_60px_-20px_rgba(239,68,68,0.6)]"
          >
            <motion.span
              animate={{ opacity: [0.25, 0.6, 0.25] }}
              transition={{ duration: 1.6, repeat: Infinity }}
              className="pointer-events-none absolute inset-0 bg-white/10"
            />
            <div className="relative flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-white/20">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold">Emergency SOS</div>
                <div className="text-xs text-white/80">Hold to notify security, police & contacts.</div>
              </div>
            </div>
          </motion.button>

          {/* Timeline mini */}
          <AnimatePresence>
            <motion.div
              key="timeline"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
            >
              <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Ride progress</div>
              <ol className="mt-3 space-y-3 text-sm">
                {[
                  { label: "Ride accepted", done: true },
                  { label: "Driver arriving", done: progress > 0.05 },
                  { label: "On the way", done: progress > 0.2 },
                  { label: "Arriving soon", done: progress > 0.8 },
                  { label: "Completed", done: progress >= 0.98 },
                ].map((s, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <motion.span
                      animate={{ scale: s.done ? [1, 1.2, 1] : 1 }}
                      transition={{ duration: 0.5 }}
                      className={`grid h-6 w-6 place-items-center rounded-full ${s.done ? "bg-brand-gradient text-white" : "bg-secondary text-muted-foreground"}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </motion.span>
                    <span className={s.done ? "font-medium" : "text-muted-foreground"}>{s.label}</span>
                  </li>
                ))}
              </ol>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </SectionPage>
  );
}

function Metric({ icon: Icon, label, value, tone }: { icon: any; label: string; value: string; tone?: "brand" }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`rounded-3xl border border-border/60 p-4 shadow-elegant ${tone === "brand" ? "bg-brand-gradient text-brand-foreground" : "bg-card"}`}
    >
      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest opacity-80">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <motion.div
        key={value}
        initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
        className="mt-1 text-2xl font-bold"
      >
        {value}
      </motion.div>
    </motion.div>
  );
}
