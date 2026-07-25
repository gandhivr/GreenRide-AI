import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Sparkles, Clock, ArrowRight, Sun, MapPin, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function greeting(): { hi: string; icon: React.ReactNode } {
  const h = new Date().getHours();
  if (h < 12) return { hi: "Good morning", icon: <Sun className="h-4 w-4" /> };
  if (h < 17) return { hi: "Good afternoon", icon: <Sun className="h-4 w-4" /> };
  return { hi: "Good evening", icon: <Sparkles className="h-4 w-4" /> };
}

export function SmartRecommendation({
  name = "Ananya",
  usualTime = "8:20 AM",
  matches = 3,
  bestMatch = 98,
}: {
  name?: string;
  usualTime?: string;
  matches?: number;
  bestMatch?: number;
}) {
  const g = greeting();
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-4xl border border-white/40 bg-brand-gradient p-8 text-brand-foreground shadow-glow md:p-10 dark:border-white/10"
    >
      <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/15 blur-3xl animate-float" />
      <div className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-white/10 blur-3xl" />

      <div className="relative flex flex-wrap items-start justify-between gap-8">
        <div className="max-w-xl">
          <Badge className="bg-white/15 text-white hover:bg-white/15 backdrop-blur">
            {g.icon} <span className="ml-1">{g.hi}, {name} 👋</span>
          </Badge>
          <h1 className="mt-3 text-3xl font-black leading-tight md:text-[2.6rem]">
            You usually leave at{" "}
            <span className="underline decoration-white/40 underline-offset-[6px]">{usualTime}</span>.
          </h1>
          <p className="mt-2 text-white/85">
            {matches} matching rides are available right now on your route.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/25 bg-white/12 p-3 pr-5 backdrop-blur-md">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/20 text-white">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest text-white/75">Best Match</div>
                <div className="text-2xl font-black leading-none">{bestMatch}%</div>
              </div>
            </div>
            <Link to="/student/find">
              <Button className="h-12 gap-2 rounded-2xl bg-white px-6 text-primary hover:bg-white/90 shadow-glow">
                Book now <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-1 min-w-[220px]">
          <div className="rounded-2xl border border-white/20 bg-white/12 p-4 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-white/70">
              <Clock className="h-3 w-3" /> Departure window
            </div>
            <div className="mt-1 text-lg font-bold">8:15 – 8:35 AM</div>
            <div className="text-xs text-white/80">Based on your last 14 trips</div>
          </div>
          <div className="rounded-2xl border border-white/20 bg-white/12 p-4 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-white/70">
              <MapPin className="h-3 w-3" /> Usual route
            </div>
            <div className="mt-1 text-lg font-bold">North Gate → Block A</div>
            <div className="text-xs text-white/80">3.4 km · 12 min avg</div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
