import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, MapPin, Navigation, Clock, Route as RouteIcon, Gauge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

type Props = {
  from: string;
  to: string;
  distanceKm?: number;
  durationMin?: number;
  avgSpeedKmh?: number;
};

const PATH = "M 40 260 C 120 220, 160 300, 240 240 S 380 140, 460 90";

export function RideReplay({
  from, to, distanceKm = 6.4, durationMin = 18, avgSpeedKmh = 22,
}: Props) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const raf = useRef<number | null>(null);
  const last = useRef<number>(0);

  useEffect(() => {
    if (!playing) return;
    const step = (ts: number) => {
      if (!last.current) last.current = ts;
      const dt = (ts - last.current) / 1000;
      last.current = ts;
      setT((prev) => {
        const next = prev + dt / 8; // 8s full replay
        if (next >= 1) return 1;
        return next;
      });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      last.current = 0;
    };
  }, [playing]);

  useEffect(() => { if (t >= 1) setPlaying(false); }, [t]);

  const carX = 40 + (460 - 40) * t;
  const carY = 260 - Math.sin(t * Math.PI) * 170 - t * 20;
  const elapsed = Math.round(durationMin * t);

  return (
    <div className="grid gap-5 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant lg:grid-cols-[1.5fr_1fr]">
      <div className="relative overflow-hidden rounded-2xl"
        style={{
          background:
            "radial-gradient(circle at 30% 20%, #dcfce7, transparent 60%), linear-gradient(180deg,#f0fdf4,#ecfdf5)",
        }}
      >
        <svg viewBox="0 0 500 320" className="h-64 w-full md:h-80">
          <defs>
            <linearGradient id="replayGrad" x1="0" x2="1">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <path d={PATH} fill="none" stroke="#94a3b8" strokeDasharray="4 6" strokeWidth="2" />
          <motion.path
            d={PATH}
            fill="none"
            stroke="url(#replayGrad)"
            strokeWidth="6"
            strokeLinecap="round"
            animate={{ pathLength: t }}
            transition={{ duration: 0, ease: "linear" }}
          />
          <g transform="translate(40 260)">
            <circle r="10" fill="#10b981" stroke="white" strokeWidth="3" />
          </g>
          <g transform="translate(460 90)">
            <circle r="10" fill="#0ea5e9" stroke="white" strokeWidth="3" />
          </g>
          <motion.g animate={{ x: carX, y: carY }} transition={{ duration: 0 }}>
            <circle r="14" fill="white" stroke="#10b981" strokeWidth="3" />
            <circle r="4" fill="#10b981" />
          </motion.g>
        </svg>

        <AnimatePresence>
          {t >= 1 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 grid place-items-center bg-black/20"
            >
              <div className="rounded-full bg-white/95 px-4 py-1.5 text-xs font-semibold shadow-elegant">
                Replay complete
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Info icon={RouteIcon} label="Distance" value={`${distanceKm} km`} />
          <Info icon={Clock} label="Travel time" value={`${durationMin} min`} />
          <Info icon={Gauge} label="Avg speed" value={`${avgSpeedKmh} km/h`} />
          <Info icon={Clock} label="Elapsed" value={`${elapsed} min`} tone="brand" />
        </div>

        <div className="rounded-2xl bg-secondary/40 p-4 text-sm">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <MapPin className="h-3 w-3 text-emerald-600" /> Pickup
          </div>
          <div className="mt-0.5 font-semibold">{from}</div>
          <div className="mt-3 flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground">
            <Navigation className="h-3 w-3 text-sky-600" /> Drop
          </div>
          <div className="mt-0.5 font-semibold">{to}</div>
        </div>

        <div className="mt-auto space-y-2">
          <Slider value={[t * 100]} onValueChange={(v) => { setT(v[0] / 100); setPlaying(false); }} />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => { if (t >= 1) setT(0); setPlaying((p) => !p); }}
              className="bg-brand-gradient text-brand-foreground"
            >
              {playing ? <><Pause className="mr-1 h-3 w-3" /> Pause</> : <><Play className="mr-1 h-3 w-3" /> Play</>}
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setT(0); setPlaying(true); }}>
              <RotateCcw className="mr-1 h-3 w-3" /> Restart
            </Button>
            <div className="ml-auto text-xs text-muted-foreground">{Math.round(t * 100)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Info({
  icon: Icon, label, value, tone,
}: { icon: typeof MapPin; label: string; value: string; tone?: "brand" }) {
  return (
    <div className={`rounded-2xl p-3 ${tone === "brand" ? "bg-emerald-soft" : "bg-secondary/40"}`}>
      <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground">
        <Icon className="h-3 w-3" /> {label}
      </div>
      <div className={`mt-1 text-lg font-black ${tone === "brand" ? "text-primary" : ""}`}>{value}</div>
    </div>
  );
}
