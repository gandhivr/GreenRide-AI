import { motion } from "framer-motion";
import { CloudRain, TrafficCone, Clock, Wind, Droplets } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { Badge } from "@/components/ui/badge";

export function WeatherCard() {
  return <GlassCard><h3 className="font-semibold">Weather and traffic</h3><p className="mt-2 text-sm text-muted-foreground">Coming soon. Live weather and traffic data are not connected.</p></GlassCard>;
}

function LegacyWeatherCard() {
  return (
    <GlassCard className="relative">
      <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-sky-400/25 blur-3xl" />
      <div className="relative flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Weather & Traffic AI</div>
          <h3 className="mt-1 text-xl font-black">Ride conditions</h3>
        </div>
        <Badge className="gap-1 bg-sky-500/15 text-sky-700 hover:bg-sky-500/15 dark:text-sky-300">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse" /> Live
        </Badge>
      </div>

      <div className="relative mt-5 rounded-2xl border border-sky-500/20 bg-gradient-to-br from-sky-500/10 to-transparent p-4">
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 2.4, repeat: Infinity }}
            className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-500/20 text-sky-600"
          >
            <CloudRain className="h-6 w-6" />
          </motion.div>
          <div className="flex-1">
            <div className="text-sm font-bold">Rain alert · 4:30 PM</div>
            <div className="text-xs text-muted-foreground">Light showers expected on your evening return</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-black">27°</div>
            <div className="text-[10px] text-muted-foreground">Feels 29°</div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 rounded-lg bg-white/50 px-2 py-1.5 backdrop-blur-sm dark:bg-white/[0.04]">
            <Droplets className="h-3 w-3 text-sky-600" /> 82% humidity
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-white/50 px-2 py-1.5 backdrop-blur-sm dark:bg-white/[0.04]">
            <Wind className="h-3 w-3 text-sky-600" /> 14 km/h SW
          </div>
        </div>
      </div>

      <div className="relative mt-3 rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 to-transparent p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-500/20 text-amber-600">
            <TrafficCone className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="text-sm font-bold">Heavy traffic · Ring Road</div>
            <div className="text-xs text-muted-foreground">Congestion +12 min around 8:35 AM</div>
          </div>
        </div>
      </div>

      <div className="relative mt-3 flex items-center gap-3 rounded-2xl border border-primary/25 bg-emerald-soft/60 p-4">
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/20 text-primary">
          <Clock className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-widest text-primary">AI suggests</div>
          <div className="text-sm font-bold">Leave by 8:12 AM</div>
          <div className="text-xs text-muted-foreground">Avoids rain and beats the ring-road jam</div>
        </div>
      </div>
    </GlassCard>
  );
}
