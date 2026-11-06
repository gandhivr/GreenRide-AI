import {DriverDashboard} from './driver._app.dashboard';
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { StatCard } from "@/components/app/parts";
import { Badge } from "@/components/ui/badge";
import { EarningsAreaChart, TripsBarChart, PassengersLineChart, CarbonSavedChart, SuccessRadial, RideMixDonut } from "@/components/driver/DriverCharts";
import { fadeUp, stagger } from "@/components/student/motion";
import { Wallet, Users, Star, Car, Leaf, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/driver/_app/analytics")({
  component: () => true ? <DriverDashboard/> : (
    <SectionPage title="Driver analytics" subtitle="Trips, passengers, ride success, and carbon impact.">
      <motion.div variants={stagger()} initial="hidden" animate="show" className="space-y-6">
        <motion.div variants={fadeUp} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Students Carpooled (30d)" value="184" delta="+22% MoM" icon={<Users className="h-4 w-4" />} tone="brand" />
          <StatCard label="Trips completed" value="184" delta="+18 vs. last" icon={<Car className="h-4 w-4" />} />
          <StatCard label="Unique passengers" value="112" delta="+9 new" icon={<Users className="h-4 w-4" />} />
          <StatCard label="Avg. rating" value="4.94" delta="Top 2%" icon={<Star className="h-4 w-4" />} />
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-3">
          <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold">Shared Commutes · last 7 days</div>
                <div className="text-xs text-muted-foreground">100% Free Campus Carpooling</div>
              </div>
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><TrendingUp className="mr-1 h-3 w-3" /> +22%</Badge>
            </div>
            <div className="mt-4"><EarningsAreaChart /></div>
          </motion.div>
          <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Ride success</div>
            <div className="text-xs text-muted-foreground">Completed / accepted</div>
            <div className="relative mt-2">
              <SuccessRadial value={96} />
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <div className="text-3xl font-black text-primary">96%</div>
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">success</div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Trips per day</div>
            <div className="mt-3"><TripsBarChart /></div>
          </motion.div>
          <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Passenger growth</div>
            <div className="mt-3"><PassengersLineChart /></div>
          </motion.div>
          <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold flex items-center gap-2"><Leaf className="h-4 w-4 text-primary" /> Carbon saved</div>
            <div className="mt-3"><CarbonSavedChart /></div>
          </motion.div>
        </div>

        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Ride mix</div>
          <div className="mt-3 grid items-center gap-4 md:grid-cols-[240px_1fr]">
            <RideMixDonut />
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between rounded-xl bg-secondary/40 p-3"><span>Solo rides</span><span className="font-semibold">18%</span></div>
              <div className="flex items-center justify-between rounded-xl bg-secondary/40 p-3"><span>Shared (2 pax)</span><span className="font-semibold">34%</span></div>
              <div className="flex items-center justify-between rounded-xl bg-secondary/40 p-3"><span>Shared (3+ pax)</span><span className="font-semibold">48%</span></div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </SectionPage>
  ),
});