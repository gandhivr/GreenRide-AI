import {AnalyticsPage} from './admin._app.analytics';
import { createFileRoute, Link } from "@tanstack/react-router";
import { Users, Car, ShieldCheck, AlertTriangle, ArrowRight, Sparkles, Wind, Leaf, TrendingUp, Bell, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LEADERS } from "@/lib/greenride-data";
import { QuickActions } from "@/components/role/QuickActions";
import { AdminStatTile } from "@/components/admin/AdminStatTile";
import { PremiumAreaChart, PremiumBarChart, PremiumDonut } from "@/components/premium/PremiumCharts";
import { AnimatedCounter } from "@/components/premium/AnimatedCounter";
import { motion } from "framer-motion";

export const Route = createFileRoute("/admin/_app/dashboard")({
  component: AnalyticsPage,
});

const RIDE_TREND = Array.from({ length: 14 }, (_, i) => ({
  d: `D${i + 1}`,
  rides: 820 + Math.round(Math.sin(i / 2) * 180 + i * 42),
  signups: 60 + Math.round(Math.cos(i / 3) * 20 + i * 4),
}));
const WEEKDAY = [
  { d: "Mon", rides: 840 },
  { d: "Tue", rides: 920 },
  { d: "Wed", rides: 1080 },
  { d: "Thu", rides: 940 },
  { d: "Fri", rides: 1240 },
  { d: "Sat", rides: 620 },
  { d: "Sun", rides: 480 },
];
const MIX = [
  { name: "EV pool", value: 62 },
  { name: "Shared", value: 24 },
  { name: "Solo", value: 14 },
];

function AdminDashboard() {
  return (
    <div className="space-y-8 overflow-x-clip relative">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-fuchsia-600 via-purple-600 to-indigo-600 p-8 text-white shadow-glow md:p-10"
      >
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-10 h-48 w-48 rounded-full bg-fuchsia-400/30 blur-3xl pointer-events-none" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <Badge className="bg-white/15 text-white hover:bg-white/15"><Sparkles className="mr-1 h-3 w-3" /> Campus operator</Badge>
            <h1 className="mt-3 text-3xl font-black leading-tight md:text-4xl">Everything under control</h1>
            <p className="mt-2 max-w-md text-white/85">25 verifications pending · 3 SOS reports · 1,284 rides today.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/admin/students"><Button className="bg-white text-primary hover:bg-white/90">Review pending <ArrowRight className="ml-1 h-4 w-4" /></Button></Link>
              <Link to="/admin/sos"><Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/15">SOS reports</Button></Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs uppercase tracking-widest text-white/70">Active users</div>
              <div className="mt-1 text-lg font-bold"><AnimatedCounter value={12482} /></div>
              <div className="text-xs text-white/80">+8.4% WoW</div>
            </div>
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs uppercase tracking-widest text-white/70">CO₂ saved today</div>
              <div className="mt-1 text-lg font-bold"><AnimatedCounter value={842} suffix=" kg" /></div>
              <div className="text-xs text-white/80">≈ 36 trees</div>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <AdminStatTile label="Students" value={9862} delta="+124 this week" icon={<Users className="h-4 w-4" />} tone="info" delay={0} />
        <AdminStatTile label="Drivers" value={612} delta="+42 this month" icon={<Car className="h-4 w-4" />} tone="default" delay={0.05} />
        <AdminStatTile label="Bookings today" value={1284} delta="+142 vs yday" icon={<TrendingUp className="h-4 w-4" />} tone="brand" delay={0.1} />
        <AdminStatTile label="Carbon saved" value={842} suffix=" kg" delta="≈ 36 trees today" icon={<Leaf className="h-4 w-4" />} tone="default" delay={0.15} />
        <AdminStatTile label="SOS reports" value={3} delta="1 active now" icon={<AlertTriangle className="h-4 w-4" />} tone="danger" delay={0.2} />
        <AdminStatTile label="Ride reports" value={18} delta="4 open cases" icon={<FileText className="h-4 w-4" />} tone="warning" delay={0.25} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <div><div className="text-sm font-semibold">Platform activity · 14 days</div><div className="text-xs text-muted-foreground">Rides, sign-ups, verifications</div></div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">Healthy</Badge>
          </div>
          <div className="mt-4">
            <PremiumAreaChart
              data={RIDE_TREND}
              dataKeys={[
                { key: "rides", name: "Rides", color: "oklch(0.6 0.17 158)" },
                { key: "signups", name: "Sign-ups", color: "oklch(0.55 0.19 265)" },
              ]}
              height={220}
            />
          </div>
          <div className="mt-4">
            <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Rides by weekday</div>
            <PremiumBarChart data={WEEKDAY} dataKey="rides" height={180} />
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
        >
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Impact today</div>
            <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">Live</Badge>
          </div>
          <div className="mt-4 grid gap-3">
            <div className="rounded-2xl bg-emerald-soft p-4">
              <Leaf className="h-5 w-5 text-primary" />
              <div className="mt-2 text-2xl font-black"><AnimatedCounter value={842} suffix=" kg" /></div>
              <div className="text-xs text-muted-foreground">CO₂ saved</div>
            </div>
            <div className="rounded-2xl bg-info/10 p-4">
              <Wind className="h-5 w-5 text-info" />
              <div className="mt-2 text-2xl font-black"><AnimatedCounter value={318} suffix=" L" /></div>
              <div className="text-xs text-muted-foreground">Fuel avoided</div>
            </div>
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Ride mix</div>
              <PremiumDonut data={MIX} colors={["oklch(0.6 0.17 158)", "oklch(0.55 0.19 265)", "oklch(0.75 0.14 85)"]} height={160} />
            </div>
          </div>
        </motion.div>
      </div>

      <QuickActions role="admin" columns={3} />

      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">Top active students</div>
            <div className="text-xs text-muted-foreground">Highest-earning riders this month</div>
          </div>
          <Link to="/admin/users"><Button variant="ghost" size="sm">View all <ArrowRight className="ml-1 h-3 w-3" /></Button></Link>
        </div>
        <div className="mt-4 divide-y divide-border">
          {LEADERS.slice(0, 5).map((u, i) => (
            <motion.div
              key={u.rank}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 * i }}
              className="flex items-center gap-3 py-3"
            >
              <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{u.avatar}</div>
              <div className="flex-1"><div className="text-sm font-semibold">{u.name}</div><div className="text-xs text-muted-foreground">{u.college} · {u.rides} rides</div></div>
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">{u.points.toLocaleString()}</Badge>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
