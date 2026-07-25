import { motion } from "framer-motion";
import { MapPin, Navigation, Car } from "lucide-react";

export function LiveMap({ pickup, drop, progress = 0.42 }: { pickup: string; drop: string; progress?: number }) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-sky-50 via-emerald-50 to-white shadow-elegant dark:from-slate-900 dark:via-slate-900 dark:to-slate-950">
      <svg viewBox="0 0 400 220" className="h-64 w-full">
        <defs>
          <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="oklch(0.85 0.02 220 / 0.35)" strokeWidth="0.5" />
          </pattern>
          <linearGradient id="road" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="oklch(0.62 0.17 220)" />
            <stop offset="100%" stopColor="oklch(0.62 0.17 158)" />
          </linearGradient>
        </defs>
        <rect width="400" height="220" fill="url(#grid)" />
        <path d="M20,180 C110,170 130,60 200,80 C270,100 310,40 380,50" stroke="oklch(0.85 0.02 220 / 0.4)" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d="M20,180 C110,170 130,60 200,80 C270,100 310,40 380,50" stroke="url(#road)" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray="6 6">
          <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="1.2s" repeatCount="indefinite" />
        </path>
        <circle cx="20" cy="180" r="7" fill="oklch(0.62 0.17 158)" />
        <circle cx="380" cy="50" r="7" fill="oklch(0.55 0.17 220)" />
      </svg>
      <motion.div
        className="absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-primary shadow-glow ring-2 ring-primary"
        style={{ left: `${20 + progress * 320}px`, top: `${180 - progress * 130}px` }}
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ duration: 1.4, repeat: Infinity }}
      >
        <Car className="h-4 w-4" />
      </motion.div>
      <div className="absolute left-4 top-4 rounded-xl bg-white/95 px-3 py-2 text-xs shadow-sm dark:bg-slate-900/90">
        <div className="flex items-center gap-1.5 font-semibold"><MapPin className="h-3 w-3 text-primary" /> {pickup}</div>
      </div>
      <div className="absolute right-4 bottom-4 rounded-xl bg-white/95 px-3 py-2 text-xs shadow-sm dark:bg-slate-900/90">
        <div className="flex items-center gap-1.5 font-semibold"><Navigation className="h-3 w-3 text-info" /> {drop}</div>
      </div>
    </div>
  );
}