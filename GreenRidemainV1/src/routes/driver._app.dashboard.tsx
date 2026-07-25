import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/app/parts";
import { QuickActions } from "@/components/role/QuickActions";
import { EarningsAreaChart, TripsBarChart, RideMixDonut } from "@/components/driver/DriverCharts";
import { RouteTimeline, SeatOccupancy } from "@/components/driver/RouteTimeline";
import { ACTIVITY } from "@/lib/greenride-data";
import { fadeUp, stagger } from "@/components/student/motion";
import {
  Car,
  Wallet,
  Users,
  Leaf,
  ArrowRight,
  Sparkles,
  Clock,
  Inbox,
  TrendingUp,
  PlayCircle,
  CalendarClock,
  Star,
  MapPin,
  Navigation,
  Activity,
} from "lucide-react";

export const Route = createFileRoute("/driver/_app/dashboard")({
  component: DriverDashboard,
});

function DriverDashboard() {
  return (
    <motion.div variants={stagger()} initial="hidden" animate="show" className="space-y-8">
      <motion.div variants={fadeUp} className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-sky-500 via-primary to-emerald-500 p-8 text-white shadow-glow md:p-10">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-emerald-300/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <Badge className="bg-white/15 text-white hover:bg-white/15"><Sparkles className="mr-1 h-3 w-3" /> Ready to drive</Badge>
            <h1 className="mt-3 text-3xl font-black leading-tight md:text-4xl">Good morning, Aditi</h1>
            <p className="mt-2 max-w-md text-white/85">₹2,340 earned today · 4 rides completed · 4 requests waiting.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/driver/offer"><Button className="bg-white text-primary hover:bg-white/90">Offer a ride <ArrowRight className="ml-1 h-4 w-4" /></Button></Link>
              <Link to="/driver/requests"><Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/15">View requests</Button></Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md"><div className="text-xs uppercase tracking-widest text-white/70">Trust score</div><div className="mt-1 text-2xl font-black">99 · Elite</div><div className="text-xs text-white/80">Top 2% campus drivers</div></div>
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md"><div className="text-xs uppercase tracking-widest text-white/70">Vehicle</div><div className="mt-1 text-lg font-bold">Tesla Model 3</div><div className="text-xs text-white/80">KA 05 GR 4421 · EV</div></div>
          </div>
        </div>
      </motion.div>

      <motion.div variants={stagger(0.05)} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <motion.div variants={fadeUp}><StatCard label="Today's earnings" value="₹2,340" delta="+18% vs. yday" icon={<Wallet className="h-4 w-4" />} tone="brand" /></motion.div>
        <motion.div variants={fadeUp}><StatCard label="Today's trips" value="4 / 7" delta="3 upcoming" icon={<Car className="h-4 w-4" />} /></motion.div>
        <motion.div variants={fadeUp}><StatCard label="Seats filled" value="82%" delta="11 of 13 seats" icon={<Users className="h-4 w-4" />} /></motion.div>
        <motion.div variants={fadeUp}><StatCard label="Green points" value="612" delta="+42 today" icon={<Leaf className="h-4 w-4" />} /></motion.div>
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-3">
        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Today's ride · in progress</div>
              <div className="mt-1 text-lg font-bold">North Gate → Block A</div>
            </div>
            <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><Activity className="mr-1 h-3 w-3" /> Boarding</Badge>
          </div>
          <div className="mt-5 grid gap-6 md:grid-cols-[1fr_auto]">
            <RouteTimeline
              stops={[
                { label: "North Gate Hostel", sub: "Pickup · Ananya, Rohan", time: "08:15", pax: 2, kind: "pickup", status: "done" },
                { label: "Library Lane", sub: "Stop · Priya", time: "08:20", pax: 1, kind: "stop", status: "current" },
                { label: "Main Campus — Block A", sub: "Final drop", time: "08:27", kind: "drop", status: "pending" },
              ]}
            />
            <div className="flex flex-col justify-between gap-3">
              <div className="rounded-2xl bg-secondary/40 p-4">
                <div className="text-xs text-muted-foreground">Seat occupancy</div>
                <div className="mt-2"><SeatOccupancy total={4} filled={3} /></div>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-secondary/40 p-3 text-center text-xs">
                <div><Clock className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">12 min</div><div className="text-muted-foreground">ETA</div></div>
                <div><MapPin className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">3.4 km</div><div className="text-muted-foreground">Route</div></div>
                <div><Wallet className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">₹66</div><div className="text-muted-foreground">Earn</div></div>
              </div>
              <Link to="/driver/today"><Button className="w-full bg-brand-gradient text-brand-foreground shadow-glow"><PlayCircle className="mr-1 h-4 w-4" /> Continue ride</Button></Link>
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="space-y-4">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Upcoming ride</div>
              <Badge variant="outline"><CalendarClock className="mr-1 h-3 w-3" /> 10:30 AM</Badge>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-primary" /> Library Lane</div>
              <div className="flex items-center gap-2"><Navigation className="h-3.5 w-3.5 text-info" /> Innovation Hub</div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>2 passengers</span><span>4.8 km · ₹44</span>
            </div>
            <Link to="/driver/today"><Button variant="outline" className="mt-4 w-full">View schedule</Button></Link>
          </div>
          <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
            <div className="flex items-center justify-between text-xs text-white/80"><span className="uppercase tracking-widest">Booking requests</span><Inbox className="h-4 w-4" /></div>
            <div className="mt-2 text-4xl font-black">4</div>
            <div className="text-sm text-white/85">Waiting for your response</div>
            <Link to="/driver/requests"><Button className="mt-4 w-full bg-white text-primary hover:bg-white/90">Review now <ArrowRight className="ml-1 h-4 w-4" /></Button></Link>
          </div>
        </motion.div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Ride analytics · this week</div>
              <div className="text-xs text-muted-foreground">Earnings and trips per day</div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><TrendingUp className="mr-1 h-3 w-3" /> +22% MoM</Badge>
          </div>
          <div className="mt-4"><EarningsAreaChart /></div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3">
              <div className="text-xs font-semibold">Trips</div>
              <TripsBarChart />
            </div>
            <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3">
              <div className="text-xs font-semibold">Shared vs solo</div>
              <RideMixDonut />
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Recent activity</div>
            <Star className="h-4 w-4 text-yellow-500" />
          </div>
          <div className="mt-4 space-y-3">
            {ACTIVITY.map((a) => (
              <div key={a.title} className="flex gap-3 rounded-2xl border border-border/60 bg-secondary/30 p-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-soft text-primary">
                  {a.type === "green" ? <Leaf className="h-4 w-4" /> : a.type === "badge" ? <Sparkles className="h-4 w-4" /> : <Car className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{a.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{a.desc}</div>
                  <div className="mt-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">{a.t}</div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      <motion.div variants={fadeUp}><QuickActions role="driver" columns={5} /></motion.div>
    </motion.div>
  );
}