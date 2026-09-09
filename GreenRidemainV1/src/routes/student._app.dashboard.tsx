import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Leaf, Trophy, ShieldCheck, Car, Clock, Navigation, ArrowRight, Sparkles, MapPin, Wind, Star, Users, Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/app/parts";
import { QuickActions } from "@/components/role/QuickActions";
import { ACTIVITY, RIDES } from "@/lib/greenride-data";
import { CarbonAreaChart, WeeklyRidesChart, RideSplitDonut } from "@/components/student/DashboardCharts";
import { fadeUp, stagger } from "@/components/student/motion";
import { SmartRecommendation } from "@/components/ai/SmartRecommendation";
import { TrustScoreCard } from "@/components/ai/TrustScoreCard";
import { WeatherCard } from "@/components/ai/WeatherCard";
import { AIMatchScore } from "@/components/ai/AIMatchScore";

export const Route = createFileRoute("/student/_app/dashboard")({
  component: StudentDashboard,
});

function StudentDashboard() {
  const [userName, setUserName] = useState("Student");

  useEffect(() => {
    try {
      const userStr = localStorage.getItem("user");
      if (userStr) {
        const u = JSON.parse(userStr);
        if (u.fullName) setUserName(u.fullName.split(" ")[0]);
      }
    } catch (_e) {}
  }, []);

  return (
    <motion.div variants={stagger(0.08)} initial="hidden" animate="show" className="space-y-8">
      {/* Smart AI recommendation greeting */}
      <motion.div variants={fadeUp}>
        <SmartRecommendation name={userName} usualTime="8:20 AM" matches={3} bestMatch={98} />
      </motion.div>

      {/* Become a Driver Upgrade Banner for Active Passengers */}
      <motion.div
        variants={fadeUp}
        className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-r from-emerald-500/10 via-primary/5 to-info/10 p-6 shadow-elegant"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-emerald-soft px-3 py-0.5 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" /> Campus Driver Program
            </div>
            <h3 className="text-xl font-bold tracking-tight text-foreground">
              Drive on Campus & Earn Green Points
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed py-0.5 block">
              Have a 2-wheeler or car? Upgrade your passenger account to offer rides, earn rewards, and reduce campus traffic.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link to="/driver/student-id">
              <Button className="rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow">
                <Car className="mr-2 h-4 w-4" /> Become a Driver <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </motion.div>

      {/* Trust Score expandable */}
      <motion.div variants={fadeUp}>
        <TrustScoreCard score={96} />
      </motion.div>

      {/* AI Match + Weather */}
      <motion.div variants={fadeUp} className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><AIMatchScore score={98} /></div>
        <WeatherCard />
      </motion.div>

      {/* Stats */}
      <motion.div variants={fadeUp} className="grid gap-4 md:grid-cols-4">
        <StatCard label="Green points" value="1,284" delta="+24 today" icon={<Leaf className="h-4 w-4" />} />
        <StatCard label="Carbon saved" value="42.8 kg" delta="+1.2 kg this week" icon={<Wind className="h-4 w-4" />} />
        <StatCard label="Trust score" value="96" delta="Top 4% on campus" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatCard label="Rides matched" value="128" delta="+12 this month" icon={<Car className="h-4 w-4" />} />
      </motion.div>


      {/* Charts row */}
      <motion.div variants={fadeUp} className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Carbon saved this week</div>
              <div className="text-xs text-muted-foreground">Compared with driving solo</div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">+18% vs. last week</Badge>
          </div>
          <div className="mt-4"><CarbonAreaChart /></div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Ride mix</div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">78% green</Badge>
          </div>
          <RideSplitDonut />
          <div className="mt-2 grid grid-cols-2 gap-2 text-center text-xs">
            <div className="rounded-xl bg-emerald-soft p-2"><div className="font-bold text-primary">78%</div><div className="text-muted-foreground">Green rides</div></div>
            <div className="rounded-xl bg-secondary/60 p-2"><div className="font-bold">22%</div><div className="text-muted-foreground">Standard</div></div>
          </div>
        </div>
      </motion.div>

      {/* Upcoming ride + weekly bars */}
      <motion.div variants={fadeUp} className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Weekly rides</div>
            <Badge variant="outline" className="text-xs">Last 7 days</Badge>
          </div>
          <WeeklyRidesChart />
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Upcoming ride</div>
            <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">In 42 min</Badge>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">AS</div>
            <div>
              <div className="font-semibold">Aditi Sharma</div>
              <div className="text-xs text-muted-foreground">Tesla Model 3 · KA 05 GR 4421</div>
            </div>
          </div>
          <div className="mt-5 space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-secondary"><MapPin className="h-3.5 w-3.5 text-primary" /></div>
              <div><div className="text-sm font-medium">North Gate Hostel</div><div className="text-xs text-muted-foreground">Pickup · 08:15 AM</div></div>
            </div>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-secondary"><Navigation className="h-3.5 w-3.5 text-info" /></div>
              <div><div className="text-sm font-medium">Main Campus — Block A</div><div className="text-xs text-muted-foreground">Drop · 08:27 AM</div></div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-secondary/60 p-3 text-center text-xs">
            <div><Clock className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">12 min</div><div className="text-muted-foreground">ETA</div></div>
            <div><Navigation className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">3.4 km</div><div className="text-muted-foreground">Distance</div></div>
            <div><Leaf className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">1.2 kg</div><div className="text-muted-foreground">CO₂ saved</div></div>
          </div>
          <Link to="/student/ride/$id" params={{ id: RIDES[0].id }}>
            <Button className="mt-5 w-full bg-brand-gradient text-brand-foreground">Track live</Button>
          </Link>
        </div>
      </motion.div>

      {/* AI Ride Suggestions */}
      <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-primary" /> AI ride suggestions
            </div>
            <div className="text-xs text-muted-foreground">Matched to your schedule, safety preferences, and route history</div>
          </div>
          <Link to="/student/find"><Button variant="ghost" size="sm" className="text-xs">See all <ArrowRight className="ml-1 h-3 w-3" /></Button></Link>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {RIDES.slice(0, 3).map((r) => (
            <Link key={r.id} to="/student/ride/$id" params={{ id: r.id }} className="group relative overflow-hidden rounded-2xl border border-border/60 bg-secondary/30 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-emerald-soft/40">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{r.avatar}</div>
                  <div>
                    <div className="text-sm font-semibold">{r.driver}</div>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {r.rating} · Trust {r.trust}
                    </div>
                  </div>
                </div>
                <Badge className="bg-brand-gradient text-white hover:bg-brand-gradient">
                  <Zap className="mr-1 h-3 w-3" /> {r.aiMatch}%
                </Badge>
              </div>
              <div className="mt-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{r.from}</span> → <span className="font-medium text-foreground">{r.to}</span>
              </div>
              <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {r.time}</span>
                <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {r.seats} seats</span>
                <span className="flex items-center gap-1 text-primary"><Leaf className="h-3 w-3" /> Green</span>
              </div>
            </Link>
          ))}
        </div>
      </motion.div>

      {/* Quick actions */}
      <motion.div variants={fadeUp}><QuickActions role="student" columns={4} /></motion.div>

      {/* Recent activity */}
      <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">Recent activity</div>
          <Button variant="ghost" size="sm" className="text-xs text-muted-foreground">View all</Button>
        </div>
        <div className="mt-4 divide-y divide-border">
          {ACTIVITY.map((a, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-start gap-4 py-4"
            >
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-soft text-primary">
                {a.type === "green" && <Leaf className="h-4 w-4" />}
                {a.type === "confirm" && <ShieldCheck className="h-4 w-4" />}
                {a.type === "badge" && <Trophy className="h-4 w-4" />}
                {a.type === "trip" && <Car className="h-4 w-4" />}
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold">{a.title}</div>
                <div className="text-xs text-muted-foreground">{a.desc}</div>
              </div>
              <div className="text-xs text-muted-foreground">{a.t}</div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}