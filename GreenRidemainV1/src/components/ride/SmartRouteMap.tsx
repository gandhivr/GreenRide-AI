import { motion } from "framer-motion";
import { MapPin, Navigation, Car, User } from "lucide-react";
import { useEffect, useState } from "react";

type Props = {
  progress?: number;
  from?: string;
  to?: string;
  driverName?: string;
  className?: string;
  showRadius?: boolean;
  showCorridor?: boolean;
};

/**
 * Uber-quality route visualization.
 * - Driver route + animated corridor
 * - Passenger join point
 * - Pickup / drop pulse radii
 * - Animated driver + passenger markers
 */
export function SmartRouteMap({
  progress = 0.35,
  from = "Pickup",
  to = "Destination",
  driverName = "Driver",
  className,
  showRadius = true,
  showCorridor = true,
}: Props) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 3000);
    return () => clearInterval(t);
  }, []);

  // Cubic curve waypoints
  const path = "M 40 260 C 120 220, 160 300, 240 240 S 380 140, 460 90";
  // approximate car position along the path
  const t = Math.min(Math.max(progress, 0), 1);
  const carX = 40 + (460 - 40) * t;
  const carY = 260 - Math.sin(t * Math.PI) * 170 - t * 20;

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-border/60 shadow-elegant ${className ?? ""}`}
      style={{
        background:
          "radial-gradient(circle at 30% 20%, #dcfce7, transparent 60%), radial-gradient(circle at 80% 80%, #bbf7d0, transparent 60%), linear-gradient(180deg,#f0fdf4,#ecfdf5)",
      }}
    >
      <svg viewBox="0 0 500 320" className="h-full w-full">
        <defs>
          <linearGradient id="routeGradSmart" x1="0" x2="1">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <linearGradient id="corridorGrad" x1="0" x2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.15" />
          </linearGradient>
          <pattern id="gridSmart" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#a7f3d0" strokeWidth="0.5" opacity="0.4" />
          </pattern>
        </defs>

        <rect width="500" height="320" fill="url(#gridSmart)" />

        {/* Streets */}
        <g stroke="#ffffff" strokeWidth="14" strokeLinecap="round" opacity="0.9">
          <line x1="0" y1="120" x2="500" y2="120" />
          <line x1="0" y1="220" x2="500" y2="220" />
          <line x1="140" y1="0" x2="140" y2="320" />
          <line x1="340" y1="0" x2="340" y2="320" />
        </g>

        {/* Route corridor (fat translucent line under the main route) */}
        {showCorridor && (
          <motion.path
            d={path}
            fill="none"
            stroke="url(#corridorGrad)"
            strokeWidth="26"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.4, ease: "easeInOut" }}
          />
        )}

        {/* Full driver route */}
        <motion.path
          d={path}
          fill="none"
          stroke="#94a3b8"
          strokeDasharray="4 6"
          strokeWidth="2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.6, ease: "easeInOut" }}
        />

        {/* Traveled portion */}
        <motion.path
          d={path}
          fill="none"
          stroke="url(#routeGradSmart)"
          strokeWidth="6"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: t }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />

        {/* Pickup radius */}
        {showRadius && (
          <g transform="translate(40 260)">
            <motion.circle
              r="46"
              fill="#10b981"
              opacity="0.08"
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ duration: 3, repeat: Infinity }}
            />
            <circle r="46" fill="none" stroke="#10b981" strokeDasharray="3 4" strokeWidth="1" opacity="0.5" />
          </g>
        )}

        {/* Drop radius */}
        {showRadius && (
          <g transform="translate(460 90)">
            <motion.circle
              r="46"
              fill="#0ea5e9"
              opacity="0.08"
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ duration: 3, repeat: Infinity, delay: 0.8 }}
            />
            <circle r="46" fill="none" stroke="#0ea5e9" strokeDasharray="3 4" strokeWidth="1" opacity="0.5" />
          </g>
        )}

        {/* Pickup marker */}
        <g transform="translate(40 260)">
          <motion.circle
            r="18"
            fill="#10b981"
            opacity="0.25"
            animate={{ scale: [1, 1.8, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
          />
          <circle r="8" fill="#10b981" stroke="white" strokeWidth="3" />
        </g>

        {/* Drop marker */}
        <g transform="translate(460 90)">
          <motion.circle
            r="18"
            fill="#0ea5e9"
            opacity="0.25"
            animate={{ scale: [1, 1.8, 1] }}
            transition={{ duration: 2, repeat: Infinity, delay: 0.6 }}
          />
          <circle r="8" fill="#0ea5e9" stroke="white" strokeWidth="3" />
        </g>

        {/* Passenger join point (small user waiting near pickup) */}
        <motion.g
          transform="translate(72 250)"
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 2.2, repeat: Infinity }}
        >
          <circle r="13" fill="white" stroke="#0f172a" strokeWidth="2" />
          <foreignObject x="-8" y="-8" width="16" height="16">
            <div className="grid h-4 w-4 place-items-center">
              <User className="h-3 w-3 text-foreground" />
            </div>
          </foreignObject>
        </motion.g>

        {/* Animated driver marker */}
        <motion.g
          animate={{ x: carX, y: carY }}
          transition={{ type: "spring", stiffness: 40, damping: 15 }}
        >
          <motion.circle
            r="22"
            fill="#10b981"
            opacity="0.18"
            animate={{ scale: [1, 1.35, 1] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          />
          <circle r="14" fill="white" stroke="#10b981" strokeWidth="3" />
          <foreignObject x="-9" y="-9" width="18" height="18">
            <div className="grid h-[18px] w-[18px] place-items-center">
              <Car className="h-3.5 w-3.5 text-primary" />
            </div>
          </foreignObject>
        </motion.g>
      </svg>

      {/* Floating labels */}
      <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-2">
        <div className="flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium shadow-elegant backdrop-blur">
          <MapPin className="h-3.5 w-3.5 text-emerald-600" /> {from}
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium shadow-elegant backdrop-blur">
          <Navigation className="h-3.5 w-3.5 text-sky-600" /> {to}
        </div>
      </div>

      <div className="pointer-events-none absolute right-4 top-4 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold shadow-elegant backdrop-blur">
        <Car className="h-3.5 w-3.5 text-primary" />
        {driverName} · {Math.round(t * 100)}%
      </div>
    </div>
  );
}
