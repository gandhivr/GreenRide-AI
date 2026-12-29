import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/app/parts";
import { QuickActions } from "@/components/role/QuickActions";
import { RegularCommuteSection } from "@/components/driver/RegularCommuteSection";
import { GoOnlineCard } from "@/components/live/GoOnlineCard";
import { fadeUp, stagger } from "@/components/student/motion";
import { ApiRequestError, apiRequest } from "@/lib/ride-api";
import { verificationStage } from "@/lib/driver-verification";
import { pickCurrentRide, rideWhen } from "@/lib/driver-ride-pick";
import {
  Car,
  Wallet,
  Users,
  Leaf,
  ArrowRight,
  Sparkles,
  Clock,
  MapPin,
  Navigation,
  CheckCircle,
  ShieldCheck,
  BarChart3,
} from "lucide-react";

export const Route = createFileRoute("/driver/_app/dashboard")({
  component: DriverDashboard,
});

export interface DriverDashboardData {
  user: { fullName: string; email: string };
  vehicleInfo: string;
  verificationStatus: string;
  vehicleStatus: string;
  myRides: any[];
  completedRidesCount: number;
  upcomingRidesCount: number;
  studentsCarpooled: number;
  greenPoints: number;
}

export function DriverDashboard() {
  const [data, setData] = useState<DriverDashboardData>({
    user: { fullName: "Driver", email: "" },
    vehicleInfo: "No Vehicle Registered",
    verificationStatus: "Not loaded",
    vehicleStatus: "Not loaded",
    myRides: [],
    completedRidesCount: 0,
    upcomingRidesCount: 0,
    studentsCarpooled: 0,
    greenPoints: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchDriverData() {
      const token = localStorage.getItem("accessToken");
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const [meRes, ridesRes, statusRes, gpRes] = await Promise.allSettled([
          apiRequest<{ user: any }>("/auth/me"),
          apiRequest<any>("/rides/my"),
          apiRequest<any>("/driver/verification/details"),
          apiRequest<{ currentBalance?: number; totalPoints?: number }>("/green-points/my"),
        ]);
        // Rides are refused (403) until a driver is verified: that is expected, not a loading problem.
        const notVerifiedYet =
          statusRes.status === "fulfilled" &&
          statusRes.value?.driverProfile?.verificationStatus !== "VERIFIED";
        const failed = [meRes, ridesRes, statusRes, gpRes].filter(
          (result) =>
            result.status === "rejected" &&
            !(
              result === ridesRes &&
              notVerifiedYet &&
              result.reason instanceof ApiRequestError &&
              result.reason.status === 403
            ),
        );
        setError(failed.length ? "Some dashboard data could not be loaded. Refresh to retry." : "");

        const user =
          meRes.status === "fulfilled" && meRes.value?.user
            ? meRes.value.user
            : { fullName: "Driver", email: "" };
        const greenPoints =
          gpRes.status === "fulfilled"
            ? (gpRes.value?.currentBalance ?? gpRes.value?.totalPoints ?? 0)
            : 0;

        let myRides: any[] = [];
        if (ridesRes.status === "fulfilled") {
          const raw = ridesRes.value;
          myRides = Array.isArray(raw) ? raw : Array.isArray(raw?.rides) ? raw.rides : [];
        }

        const completed = myRides.filter((r: any) => r.rideStatus === "completed");
        const upcoming = myRides.filter((r: any) =>
          ["scheduled", "upcoming", "active", "ongoing"].includes(r.rideStatus),
        );

        // Calculate students carpooled on zero-cost peer rides
        const studentsCarpooled = completed.reduce((sum: number, r: any) => {
          return sum + (r.bookedSeats || 0);
        }, 0);

        let vehicleStr = "No Vehicle Registered";
        if (statusRes.status === "fulfilled") {
          const statusVal = statusRes.value;
          if (statusVal?.vehicle) {
            vehicleStr =
              `${statusVal.vehicle.company || ""} ${statusVal.vehicle.model || ""} (${statusVal.vehicle.registrationNumber || ""})`.trim();
          }
        }

        setData({
          user,
          vehicleInfo: vehicleStr,
          verificationStatus:
            statusRes.status === "fulfilled"
              ? statusRes.value?.driverProfile?.verificationStatus || "PENDING_DOCUMENTS"
              : "Unavailable",
          vehicleStatus:
            statusRes.status === "fulfilled"
              ? statusRes.value?.vehicle?.verificationStatus || "Not verified"
              : "Unavailable",
          myRides,
          completedRidesCount: completed.length,
          upcomingRidesCount: upcoming.length,
          studentsCarpooled,
          greenPoints,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load dashboard");
      } finally {
        setLoading(false);
      }
    }

    fetchDriverData();
  }, []);

  const driverName = data.user.fullName ? data.user.fullName.split(" ")[0] : "Driver";
  // In progress first, else the soonest ride with booked passengers, else the next one (not list order).
  const activeRide = pickCurrentRide(data.myRides);
  const known = !loading && !["Not loaded", "Unavailable"].includes(data.verificationStatus);
  const stage = known ? verificationStage(data.verificationStatus) : "verified";

  return (
    <motion.div
      variants={stagger()}
      initial="hidden"
      animate="show"
      className="space-y-8 overflow-x-clip relative"
    >
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {stage !== "verified" && (
        <section className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-5">
          <h2 className="text-base font-bold">
            {stage === "waiting"
              ? "A reviewer is checking your documents"
              : "Finish your driver verification"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {stage === "waiting"
              ? "You can offer rides as soon as they approve you."
              : "You can offer rides after your ID, licence and vehicle are approved."}
          </p>
          <Button asChild className="mt-3 bg-brand-gradient text-brand-foreground">
            <Link to="/driver/pending">
              {stage === "waiting" ? "See status" : "Continue"}{" "}
              <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </section>
      )}
      {/* M6: one-tap live commute (hidden while LIVE_COMMUTE_ENABLED is off) */}
      <motion.div variants={fadeUp}>
        <GoOnlineCard />
      </motion.div>
      {/* Header Banner */}
      <motion.div
        variants={fadeUp}
        className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-sky-500 via-primary to-emerald-500 p-8 text-white shadow-glow md:p-10"
      >
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-emerald-300/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <Badge className="bg-white/15 text-white hover:bg-white/15">
              <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Driver Console
            </Badge>
            <h1 className="mt-3 text-3xl font-black leading-tight md:text-4xl">
              Hello, {driverName}
            </h1>
            <p className="mt-2 max-w-md text-white/85">
              {data.upcomingRidesCount > 0
                ? `You have ${data.upcomingRidesCount} upcoming ride(s) scheduled on campus.`
                : "Offer your next shared campus ride to start receiving passenger requests."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/driver/offer">
                <Button className="bg-white text-primary hover:bg-white/90">
                  Offer a Ride <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/driver/today">
                <Button
                  variant="outline"
                  className="border-white/30 bg-white/10 text-white hover:bg-white/15"
                >
                  My Rides
                </Button>
              </Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs uppercase tracking-widest text-white/70">
                Driver Verification
              </div>
              <div className="mt-1 text-lg font-bold flex items-center gap-1.5">
                {loading ? "Loading…" : data.verificationStatus.replaceAll("_", " ")}
              </div>
              <div className="text-xs text-white/80">LJ Campus Community</div>
            </div>
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs uppercase tracking-widest text-white/70">Vehicle</div>
              <div className="mt-1 text-sm font-bold truncate max-w-[160px]">
                {data.vehicleInfo}
              </div>
              <div className="text-xs text-white/80">
                {loading ? "Loading…" : data.vehicleStatus}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Driver Stats */}
      <motion.div variants={stagger(0.05)} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <motion.div variants={fadeUp}>
          <StatCard
            label="Students Carpooled"
            value={loading ? "…" : data.studentsCarpooled.toString()}
            delta="Free peer commutes"
            icon={<Users className="h-4 w-4" />}
            tone="brand"
          />
        </motion.div>
        <motion.div variants={fadeUp}>
          <StatCard
            label="Rides Offered"
            value={loading ? "…" : data.myRides.length.toString()}
            delta={`${data.upcomingRidesCount} upcoming`}
            icon={<Car className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={fadeUp}>
          <StatCard
            label="Completed Rides"
            value={loading ? "…" : data.completedRidesCount.toString()}
            delta="Successful trips"
            icon={<CheckCircle className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={fadeUp}>
          <StatCard
            label="Green Points"
            value={loading ? "…" : data.greenPoints.toString()}
            delta="Earned rewards"
            icon={<Leaf className="h-4 w-4" />}
          />
        </motion.div>
      </motion.div>

      {/* Driver Analytics Quick Link Banner */}
      <motion.div
        variants={fadeUp}
        className="flex flex-wrap items-center justify-between rounded-2xl border border-border/60 bg-card/60 px-5 py-3 shadow-xs gap-3"
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <BarChart3 className="h-4 w-4 text-primary" />
          <span>Track weekly commute growth, ride success radial & emissions avoided</span>
        </div>
        <Link to="/driver/analytics">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs font-semibold text-primary hover:bg-emerald-soft"
          >
            View Driver Analytics <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </Link>
      </motion.div>

      {/* Current / next ride first: the ride the driver needs now (booked or in progress). */}
      <div className="grid gap-6 lg:grid-cols-3">
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">
                Current / Next Hosted Ride
              </div>
              <div className="mt-1 text-lg font-bold">
                {activeRide
                  ? `${activeRide.source?.address || "Source"} → ${activeRide.destination?.address || "Destination"}`
                  : "No Active Hosted Ride"}
              </div>
            </div>
            {activeRide && (
              <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft capitalize">
                {activeRide.rideStatus}
              </Badge>
            )}
          </div>

          {activeRide ? (
            <div className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 text-sm border-t border-border/60 pt-4">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                  <div>
                    <div className="text-xs text-muted-foreground">Source</div>
                    <div className="font-medium">
                      {activeRide.source?.address || "Source Address"}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Navigation className="mt-0.5 h-4 w-4 text-info shrink-0" />
                  <div>
                    <div className="text-xs text-muted-foreground">Destination</div>
                    <div className="font-medium">
                      {activeRide.destination?.address || "Destination Address"}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between border-t border-border/60 pt-4 text-xs text-muted-foreground gap-2">
                <span>
                  <Clock className="inline mr-1 h-3.5 w-3.5 text-primary" /> Departure:{" "}
                  {rideWhen(activeRide.departureTime)}
                </span>
                <span className="font-semibold text-foreground">
                  {(activeRide.bookedSeats || 0) > 0
                    ? `${activeRide.bookedSeats} passenger(s) booked`
                    : "No passengers booked yet"}
                </span>
                <span>
                  Available Seats: {activeRide.availableSeats - (activeRide.bookedSeats || 0)} /{" "}
                  {activeRide.availableSeats}
                </span>
                <span className="text-emerald-600 font-semibold">Free Peer Carpool (₹0)</span>
              </div>
              <div className="mt-2 pt-2">
                <Link to="/driver/today" search={{ ride: activeRide._id }}>
                  <Button className="w-full h-12 rounded-2xl bg-brand-gradient text-brand-foreground font-black text-sm shadow-glow flex items-center justify-center gap-2">
                    OPEN THIS RIDE (BOARDING, START, COMPLETE) <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <Link to="/driver/requests">
                    <Button variant="outline" className="w-full rounded-2xl">
                      Ride requests
                    </Button>
                  </Link>
                  <Link to="/driver/today">
                    <Button variant="outline" className="w-full rounded-2xl">
                      All my rides
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 py-8 text-center text-xs text-muted-foreground">
              You have no active rides scheduled right now. Offer a ride to start hosting commuters.
            </div>
          )}
        </motion.div>

        <motion.div variants={fadeUp} className="space-y-4">
          <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
            <div className="flex items-center justify-between text-xs text-white/80">
              <span className="uppercase tracking-widest">Driver Status</span>
            </div>
            <div className="mt-2 text-2xl font-black">
              {data.completedRidesCount} Trips Completed
            </div>
            <div className="mt-1 text-xs text-white/85">Real backend data from GreenRide.AI</div>
            <Link to="/driver/offer">
              <Button className="mt-4 w-full bg-white text-primary hover:bg-white/90">
                Offer New Ride <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </motion.div>
      </div>

      {/* Feature Two: Dedicated "My Regular Commute" Routine & Auto-Availability */}
      <motion.div variants={fadeUp}>
        <RegularCommuteSection />
      </motion.div>

      <motion.div variants={fadeUp}>
        <QuickActions role="driver" columns={5} />
      </motion.div>
    </motion.div>
  );
}
