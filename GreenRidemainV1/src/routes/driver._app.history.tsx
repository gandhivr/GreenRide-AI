import {LiveDriverHistory} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StatCard } from "@/components/app/parts";
import { TripsBarChart, EarningsAreaChart } from "@/components/driver/DriverCharts";
import { RIDES } from "@/lib/greenride-data";
import { fadeUp, stagger } from "@/components/student/motion";
import { Wallet, Car, XCircle, Clock, Star, MapPin, Navigation, TrendingUp, Users } from "lucide-react";

type Ride = (typeof RIDES)[number] & { status: "completed" | "cancelled" | "upcoming"; earned?: number };

function build(): Ride[] {
  const base = RIDES.concat(RIDES).map((r, i) => ({
    ...r,
    status: (i % 5 === 0 ? "cancelled" : i % 4 === 1 ? "upcoming" : "completed") as Ride["status"],
    earned: r.price * r.seats,
  }));
  return base;
}
const ALL = build();
const completed = ALL.filter((r) => r.status === "completed");
const cancelled = ALL.filter((r) => r.status === "cancelled");
const upcoming = ALL.filter((r) => r.status === "upcoming");

export const Route = createFileRoute("/driver/_app/history")({
  component: LiveDriverHistory,
});

function History() {
  return (
    <SectionPage title="Ride history" subtitle="Every trip you've driven and your campus mobility impact.">
      <motion.div variants={stagger()} initial="hidden" animate="show" className="space-y-6">
        <motion.div variants={fadeUp} className="grid gap-4 md:grid-cols-4">
          <StatCard label="Completed" value={String(completed.length)} delta="+18 this month" icon={<Car className="h-4 w-4" />} />
          <StatCard label="Cancelled" value={String(cancelled.length)} delta="Under 3% rate" icon={<XCircle className="h-4 w-4" />} />
          <StatCard label="Upcoming" value={String(upcoming.length)} delta="Scheduled" icon={<Clock className="h-4 w-4" />} />
          <StatCard label="Students Carpooled" value={String(completed.reduce((a, r) => a + (r.seats ?? 1), 0))} delta="+22% MoM" icon={<Users className="h-4 w-4" />} tone="brand" />
        </motion.div>

        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Ride analytics</div>
              <div className="text-xs text-muted-foreground">Students carpooled and trips per day</div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><TrendingUp className="mr-1 h-3 w-3" /> +22%</Badge>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <EarningsAreaChart />
            <TripsBarChart />
          </div>
        </motion.div>

        <motion.div variants={fadeUp}>
          <Tabs defaultValue="completed">
            <TabsList className="rounded-2xl bg-secondary/50 p-1">
              <TabsTrigger value="completed" className="rounded-xl">Completed ({completed.length})</TabsTrigger>
              <TabsTrigger value="cancelled" className="rounded-xl">Cancelled ({cancelled.length})</TabsTrigger>
              <TabsTrigger value="upcoming" className="rounded-xl">Upcoming ({upcoming.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="completed" className="mt-4"><RideList rides={completed} /></TabsContent>
            <TabsContent value="cancelled" className="mt-4"><RideList rides={cancelled} /></TabsContent>
            <TabsContent value="upcoming" className="mt-4"><RideList rides={upcoming} /></TabsContent>
          </Tabs>
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}

function RideList({ rides }: { rides: Ride[] }) {
  return (
    <div className="space-y-3">
      {rides.map((r, i) => (
        <div key={i} className="grid gap-3 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant md:grid-cols-[auto_1fr_auto_auto]">
          <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white shadow-glow">{r.avatar}</div>
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-3 w-3 text-primary" /> {r.from} <Navigation className="h-3 w-3 text-info" /> {r.to}</div>
            <div className="mt-1 text-xs text-muted-foreground">{r.date} · {r.time} · {r.seats} pax · {r.vehicle}</div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {r.status === "completed" && <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><Star className="mr-1 h-3 w-3 fill-yellow-400 text-yellow-400" /> {r.rating}</Badge>}
            {r.status === "cancelled" && <Badge variant="outline" className="border-destructive/30 text-destructive">Cancelled</Badge>}
            {r.status === "upcoming" && <Badge variant="outline">Upcoming</Badge>}
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Fare</div>
              <div className="text-sm font-bold text-emerald-600">Free (₹0)</div>
            </div>
            <Button size="sm" variant="outline">Details</Button>
          </div>
        </div>
      ))}
    </div>
  );
}