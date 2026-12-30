import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Leaf, ShieldCheck, Car, Clock, Navigation, ArrowRight, Sparkles, MapPin, Wind, Zap, GraduationCap, Radio, BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/app/parts";
import { QuickActions } from "@/components/role/QuickActions";
import { RideNowCard } from "@/components/live/RideNowCard";
import { fadeUp, stagger } from "@/components/student/motion";
import { apiRequest } from "@/lib/ride-api";

export const Route = createFileRoute("/student/_app/dashboard")({
  component: StudentDashboard,
});

export interface StudentDashboardData {
  user: { fullName: string; email: string; isVerified: boolean };
  greenPoints: number;
  carbonSaved: number;
  upcomingBookings: any[];
  totalBookingsCount: number;
}

function StudentDashboard() {
  const [data, setData] = useState<StudentDashboardData>({
    user: { fullName: "Student", email: "", isVerified: false },
    greenPoints: 0,
    carbonSaved: 0,
    upcomingBookings: [],
    totalBookingsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchDashboard() {
      const token = localStorage.getItem("accessToken");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const [meRes, gpRes, csRes, bookingsRes] = await Promise.allSettled([
          apiRequest<{ user: any }>("/auth/me"),
          apiRequest<{ totalPoints?: number; currentBalance?: number }>("/green-points/my"),
          apiRequest<{ totalCarbonSavedKg?: number }>("/carbon-savings/my"),
          apiRequest<any>("/bookings/my"),
        ]);
        setError([meRes,gpRes,csRes,bookingsRes].some(r=>r.status==='rejected') ? "Some dashboard data is unavailable. Refresh to retry." : "");

        const user = meRes.status === "fulfilled" && meRes.value?.user ? meRes.value.user : { fullName: "Student", email: "", isVerified: false };
        const greenPoints = gpRes.status === "fulfilled" ? (gpRes.value?.currentBalance ?? gpRes.value?.totalPoints ?? 0) : 0;
        const carbonSaved = csRes.status === "fulfilled" ? (csRes.value?.totalCarbonSavedKg ?? 0) : 0;
        
        let bookingsList: any[] = [];
        let totalBookingsCount = 0;
        if (bookingsRes.status === "fulfilled") {
          const raw = bookingsRes.value;
          bookingsList = Array.isArray(raw) ? raw : Array.isArray(raw?.bookings) ? raw.bookings : [];
          // The list is one page; the server also sends how many there are in all.
          totalBookingsCount = raw?.total ?? bookingsList.length;
        }

        const upcoming = bookingsList.filter((b: any) => ["confirmed", "ongoing"].includes(b.bookingStatus));

        setData({
          user,
          greenPoints,
          carbonSaved,
          upcomingBookings: upcoming,
          totalBookingsCount,
        });
      } catch (err) {
        setError("Unable to load dashboard. Refresh to retry.");
      } finally {
        setLoading(false);
      }
    }

    fetchDashboard();
  }, []);

  const firstName = data.user.fullName ? data.user.fullName.split(" ")[0] : "Student";
  const nextRide = data.upcomingBookings[0];

  return (
    <motion.div variants={stagger(0.08)} initial="hidden" animate="show" className="space-y-8 overflow-x-clip relative">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {/* Greeting Header */}
      <motion.div variants={fadeUp} className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-r from-emerald-500/10 via-primary/5 to-info/10 p-6 shadow-elegant">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-emerald-soft px-3 py-0.5 text-xs font-semibold text-primary">
              <GraduationCap className="h-3.5 w-3.5" /> GreenRide Student Portal
            </div>
            <h2 className="text-2xl font-black text-foreground">Welcome back, {firstName}!</h2>
            <p className="text-xs text-muted-foreground">
              {data.upcomingBookings.length > 0
                ? `You have ${data.upcomingBookings.length} confirmed upcoming ride booking(s).`
                : "Search available rides to book your next eco-friendly campus commute."}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link to="/student/find">
              <Button className="rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow">
                <Car className="mr-2 h-4 w-4" /> Find a Ride <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </motion.div>

      {/* M6: Ride now (hidden while LIVE_COMMUTE_ENABLED is off) */}
      <motion.div variants={fadeUp}>
        <RideNowCard />
      </motion.div>

      {/* Quick Commute Shortcuts (M7: the weather placeholder was removed) */}
      <motion.div variants={fadeUp} className="grid gap-6">
        <div>
          <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary uppercase tracking-widest">
                <Zap className="h-3.5 w-3.5 text-primary" /> Popular Campus Commute Routes
              </div>
              <Badge variant="outline" className="border-primary/30 text-primary text-[10px]">Route shortcuts</Badge>
            </div>
            
            <h3 className="mt-2 text-base font-bold">Campus Route Presets</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Select a route to search published campus rides. Driver acceptance is required.
            </p>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {[
                { from: "LJ Campus Main Gate, Ahmedabad", to: "Iscon Cross Roads, Ahmedabad", tag: "SG Hwy North", display: "LJ Main Gate → Iscon" },
                { from: "LJ Canteen & Central Hub, Ahmedabad", to: "Pakwan Cross Roads, Ahmedabad", tag: "Express Route", display: "LJ Canteen → Pakwan" },
                { from: "LJ Campus Main Gate, Ahmedabad", to: "Satellite / Shivranjani, Ahmedabad", tag: "Hostel Loop", display: "LJ Main Gate → Shivranjani" },
              ].map((route, i) => (
                <Link key={i} to="/student/find" search={{ source: route.from, destination: route.to }} className="group">
                  <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3 transition-all group-hover:border-primary/50 group-hover:bg-emerald-soft/50 group-hover:shadow-sm">
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground font-medium">
                      <span>{route.tag}</span>
                      <ArrowRight className="h-3 w-3 text-primary opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-foreground group-hover:text-primary transition-colors flex items-center justify-between">
                      <span>{route.display}</span>
                      <span className="text-[10px] font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">Search</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between border-t border-border/60 pt-3.5 gap-2 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Car className="h-3.5 w-3.5 text-primary" /> Have a vehicle on campus? 
              </div>
              <Link to="/driver/student-id">
                <Button variant="ghost" size="sm" className="h-7 text-xs font-semibold text-primary hover:bg-emerald-soft">
                  Upgrade to Driver Profile <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Real Stats */}
      <motion.div variants={fadeUp} className="grid gap-4 md:grid-cols-4">
        <StatCard label="Green points" value={loading ? "…" : data.greenPoints.toString()} delta="From completed rides" icon={<Leaf className="h-4 w-4" />} />
        <StatCard label="Carbon saved" value={loading ? "…" : `${data.carbonSaved.toFixed(1)} kg`} delta="Estimate" icon={<Wind className="h-4 w-4" />} />
        <StatCard label="Account status" value={loading ? "…" : data.user.isVerified ? "LJ email verified" : "Pending"} delta="ID check is shown on your profile" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatCard label="Total rides booked" value={loading ? "…" : data.totalBookingsCount.toString()} delta="Completed & active" icon={<Car className="h-4 w-4" />} />
      </motion.div>

      {/* Eco Analytics Quick Link Banner */}
      <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-between rounded-2xl border border-border/60 bg-card/60 px-5 py-3 shadow-xs gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <BarChart3 className="h-4 w-4 text-primary" />
          <span>Track live campus leaderboard podium, trees equivalent & emissions cut</span>
        </div>
        <Link to="/student/community">
          <Button variant="ghost" size="sm" className="h-7 text-xs font-semibold text-primary hover:bg-emerald-soft">
            View Eco Analytics & Leaderboard <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </Link>
      </motion.div>

      {/* Next Upcoming Ride Card */}
      <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">Upcoming Ride Booking</div>
          <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">
            {nextRide ? nextRide.bookingStatus : "No Active Booking"}
          </Badge>
        </div>

        {nextRide ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white uppercase">
                {nextRide.driverId?.fullName ? nextRide.driverId.fullName.slice(0, 2) : "DR"}
              </div>
              <div>
                <div className="font-semibold">{nextRide.driverId?.fullName || "Campus Driver"}</div>
                <div className="text-xs text-muted-foreground">Booking #{nextRide._id?.slice(-6)}</div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 text-sm border-t border-border/60 pt-4">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                <div>
                  <div className="text-xs text-muted-foreground">Pickup Address</div>
                  <div className="font-medium">{nextRide.rideId?.source?.address || "Pickup Point"}</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Navigation className="mt-0.5 h-4 w-4 text-info shrink-0" />
                <div>
                  <div className="text-xs text-muted-foreground">Destination Address</div>
                  <div className="font-medium">{nextRide.rideId?.destination?.address || "Destination Point"}</div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-border/60 pt-4">
              <div className="text-xs text-muted-foreground">
                <Clock className="inline mr-1 h-3.5 w-3.5 text-primary" /> Departure: {nextRide.rideId?.departureTime ? new Date(nextRide.rideId.departureTime).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Scheduled"}
              </div>
              <Link to="/student/track/$id" params={{ id: nextRide.rideId?._id || nextRide.rideId }}>
                <Button size="sm" className="bg-brand-gradient text-brand-foreground rounded-xl font-bold shadow-glow"><Radio className="h-3.5 w-3.5 mr-1.5 animate-pulse inline" /> Track Live Ride</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 py-8 text-center text-xs text-muted-foreground">
            You currently have no active or confirmed ride bookings. Click "Find a Ride" to explore available campus rides.
          </div>
        )}
      </motion.div>

      {/* Quick actions */}
      <motion.div variants={fadeUp}><QuickActions role="student" columns={4} /></motion.div>
    </motion.div>
  );
}
