import { motion } from "framer-motion";
import { MapPin, Navigation, Car, User } from "lucide-react";
import { useEffect, useState } from "react";

type Props = {
  progress?: number;
  from?: string;
  to?: string;
  showTraffic?: boolean;
  className?: string;
};

export function LiveMap({ progress = 0.35, from = "Pickup", to = "Destination", showTraffic = true, className }: Props) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 3000);
    return () => clearInterval(t);
  }, []);

  const carX = 40 + (460 - 40) * progress;
  const carY = 260 - Math.sin(progress * Math.PI) * 170 - progress * 20;

  return (
    <div className={`relative overflow-hidden rounded-3xl border border-border/60 shadow-elegant ${className ?? ""}`}
      style={{ background: "radial-gradient(circle at 30% 20%, #dcfce7, transparent 60%), radial-gradient(circle at 80% 80%, #bbf7d0, transparent 60%), linear-gradient(180deg,#f0fdf4,#ecfdf5)" }}>
      <svg viewBox="0 0 500 320" className="h-full w-full">
        <defs>
          <linearGradient id="routeGrad" x1="0" x2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#a7f3d0" strokeWidth="0.5" opacity="0.4" />
          </pattern>
        </defs>
        <rect width="500" height="320" fill="url(#grid)" />

        <g stroke="#ffffff" strokeWidth="14" strokeLinecap="round" opacity="0.9">
          <line x1="0" y1="120" x2="500" y2="120" />
          <line x1="0" y1="220" x2="500" y2="220" />
          <line x1="140" y1="0" x2="140" y2="320" />
          <line x1="340" y1="0" x2="340" y2="320" />
        </g>

        {showTraffic && (
          <g strokeLinecap="round" strokeWidth="4" opacity="0.85">
            <line x1="0" y1="120" x2="500" y2="120" stroke="#fbbf24" />
            <line x1="140" y1="0" x2="140" y2="120" stroke="#ef4444" />
            <line x1="340" y1="120" x2="340" y2="320" stroke="#22c55e" />
          </g>
        )}

        <motion.path
          d="M 40 260 C 120 220, 160 300, 240 240 S 380 140, 460 90"
          fill="none" stroke="url(#routeGrad)" strokeWidth="6" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
          transition={{ duration: 1.6, ease: "easeInOut" }}
        />

        <g transform="translate(40 260)">
          <motion.circle r="18" fill="#10b981" opacity="0.25"
            animate={{ scale: [1, 1.8, 1] }} transition={{ duration: 2, repeat: Infinity }} />
          <circle r="8" fill="#10b981" stroke="white" strokeWidth="3" />
        </g>

        <g transform="translate(460 90)">
          <motion.circle r="18" fill="#0ea5e9" opacity="0.25"
            animate={{ scale: [1, 1.8, 1] }} transition={{ duration: 2, repeat: Infinity, delay: 0.6 }} />
          <circle r="8" fill="#0ea5e9" stroke="white" strokeWidth="3" />
        </g>

        <motion.g transform="translate(70 250)"
          animate={{ y: [0, -3, 0] }} transition={{ duration: 2.2, repeat: Infinity }}>
          <circle r="12" fill="white" stroke="#0f172a" strokeWidth="2" />
          <foreignObject x="-7" y="-7" width="14" height="14">
            <div className="grid h-[14px] w-[14px] place-items-center">
              <User className="h-3 w-3 text-slate-700" />
            </div>
          </foreignObject>
        </motion.g>

        <motion.g animate={{ x: carX, y: carY }}
          transition={{ type: "spring", stiffness: 40, damping: 15 }}>
          <circle r="20" fill="#10b981" opacity="0.2" />
          <circle r="14" fill="white" stroke="#10b981" strokeWidth="3" />
          <foreignObject x="-9" y="-9" width="18" height="18">
            <div className="grid h-[18px] w-[18px] place-items-center">
              <Car className="h-3.5 w-3.5 text-primary" />
            </div>
          </foreignObject>
        </motion.g>
      </svg>

      <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-2">
        <div className="flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium shadow-elegant backdrop-blur">
          <MapPin className="h-3.5 w-3.5 text-emerald-600" /> {from}
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium shadow-elegant backdrop-blur">
          <Navigation className="h-3.5 w-3.5 text-sky-600" /> {to}
        </div>
      </div>

      {showTraffic && (
        <div className="pointer-events-none absolute right-4 top-4 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest shadow-elegant backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span className="h-2 w-2 rounded-full bg-red-500" />
          Traffic
        </div>
      )}
    </div>
  );
}
