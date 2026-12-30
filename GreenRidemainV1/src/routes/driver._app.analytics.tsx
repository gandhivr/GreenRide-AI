import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { StatCard } from "@/components/app/parts";
import { fadeUp, stagger } from "@/components/student/motion";
import { apiRequest } from "@/lib/ride-api";
import { Users, Star, Car, Leaf, CalendarClock, XCircle } from "lucide-react";

export const Route = createFileRoute("/driver/_app/analytics")({
  component: DriverAnalyticsPage,
});

/**
 * Driver analytics built only from the driver's own real rides.
 * (Previously this page showed hard-coded demo numbers to every driver.)
 */
function DriverAnalyticsPage() {
  const [rides, setRides] = useState<any[]>([]);
  const [rating, setRating] = useState<number | null>(null);
  const [greenPoints, setGreenPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [ridesRes, statusRes, gpRes] = await Promise.allSettled([
        apiRequest<any>("/rides/my"),
        apiRequest<any>("/driver/verification/details"),
        apiRequest<{ currentBalance?: number; totalPoints?: number }>("/green-points/my"),
      ]);
      if (cancelled) return;
      if (ridesRes.status === "fulfilled") {
        const raw = ridesRes.value;
        setRides(Array.isArray(raw) ? raw : Array.isArray(raw?.rides) ? raw.rides : []);
      } else {
        setError("Could not load your rides. Please try again later.");
      }
      if (statusRes.status === "fulfilled") {
        const avg = Number(statusRes.value?.driverProfile?.averageRating);
        // Every new driver profile starts at 5.0, so show it only once someone has really rated them.
        setRating(Number(statusRes.value?.reviewCount) > 0 && avg > 0 ? avg : null);
      }
      if (gpRes.status === "fulfilled") {
        setGreenPoints(gpRes.value?.currentBalance ?? gpRes.value?.totalPoints ?? 0);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const completed = rides.filter((r) => r.rideStatus === "completed");
    const cancelledRides = rides.filter((r) => r.rideStatus === "cancelled");
    const upcoming = rides.filter((r) =>
      ["scheduled", "upcoming", "active", "ongoing"].includes(r.rideStatus),
    );
    const studentsCarpooled = completed.reduce((sum, r) => sum + (r.bookedSeats || 0), 0);
    const decided = completed.length + cancelledRides.length;
    const successRate = decided > 0 ? Math.round((completed.length / decided) * 100) : null;

    // Completed trips per day for the last 7 days (local time).
    const days: { label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = new Date(d);
      next.setDate(d.getDate() + 1);
      const count = completed.filter((r) => {
        const t = new Date(r.departureTime).getTime();
        return t >= d.getTime() && t < next.getTime();
      }).length;
      days.push({ label: d.toLocaleDateString("en-IN", { weekday: "short" }), count });
    }
    return {
      completed: completed.length,
      cancelled: cancelledRides.length,
      upcoming: upcoming.length,
      studentsCarpooled,
      successRate,
      days,
    };
  }, [rides]);

  const maxDay = Math.max(1, ...stats.days.map((d) => d.count));

  return (
    <SectionPage title="Driver Analytics" subtitle="Your real trips, passengers and impact.">
      {error && (
        <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      <motion.div variants={stagger()} initial="hidden" animate="show" className="space-y-6">
        <motion.div variants={fadeUp} className="grid gap-4 grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Students carpooled"
            value={loading ? "…" : String(stats.studentsCarpooled)}
            delta="All time"
            icon={<Users className="h-4 w-4" />}
            tone="brand"
          />
          <StatCard
            label="Trips completed"
            value={loading ? "…" : String(stats.completed)}
            delta={`${stats.upcoming} upcoming`}
            icon={<Car className="h-4 w-4" />}
          />
          <StatCard
            label="Avg. rating"
            value={loading ? "…" : rating ? rating.toFixed(1) : "New"}
            delta={rating ? "From passenger reviews" : "No reviews yet"}
            icon={<Star className="h-4 w-4" />}
          />
          <StatCard
            label="Green Points"
            value={loading ? "…" : String(greenPoints)}
            delta="Earned by sharing seats"
            icon={<Leaf className="h-4 w-4" />}
          />
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-3">
          <motion.div
            variants={fadeUp}
            className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2"
          >
            <div className="text-sm font-semibold">Completed trips · last 7 days</div>
            <div className="mt-4 flex h-40 items-end gap-2">
              {stats.days.map((d) => (
                <div
                  key={d.label}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="text-xs font-semibold">{d.count}</span>
                  <div
                    className="w-full rounded-t-lg bg-primary/80"
                    style={{ height: `${(d.count / maxDay) * 75}%`, minHeight: 4 }}
                  />
                  <span className="text-[11px] text-muted-foreground">{d.label}</span>
                </div>
              ))}
            </div>
            {!loading && stats.completed === 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                No completed trips yet. Offer a ride to start building your history.
              </p>
            )}
          </motion.div>
          <motion.div
            variants={fadeUp}
            className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
          >
            <div className="text-sm font-semibold">Ride reliability</div>
            <div className="text-xs text-muted-foreground">Completed vs. cancelled rides</div>
            <div className="mt-6 text-center">
              <div className="text-4xl font-black text-primary">
                {stats.successRate === null ? "—" : `${stats.successRate}%`}
              </div>
              <div className="mt-2 flex items-center justify-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <CalendarClock className="h-3 w-3" /> {stats.completed} completed
                </span>
                <span className="flex items-center gap-1">
                  <XCircle className="h-3 w-3" /> {stats.cancelled} cancelled
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </SectionPage>
  );
}
