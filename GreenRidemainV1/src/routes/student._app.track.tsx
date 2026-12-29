import { createFileRoute, Link, useNavigate, Outlet, useParams } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { SOS_ENABLED } from "@/lib/features";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiRequest, campusDateTime, type PassengerRide } from "@/lib/ride-api";
import { trackState } from "@/lib/track-state";
import {
  MapPin,
  Radio,
  Compass,
  Car,
  Ticket,
  Search,
  ArrowRight,
  Clock,
  ShieldCheck,
  RefreshCw,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { motion } from "framer-motion";

interface BookingItem {
  _id: string;
  rideId: PassengerRide | null;
  driverId: { fullName: string };
  seatsBooked: number;
  bookingStatus: string;
}

interface RequestItem {
  _id: string;
  rideId: PassengerRide | null;
  passengerId: { fullName: string };
  seatsRequested: number;
  requestStatus: string;
  effectiveStatus: string;
  requestTime: string;
}

export const Route = createFileRoute("/student/_app/track")({
  component: StudentTrackParentComponent,
});

function StudentTrackParentComponent() {
  const params = useParams({ strict: false }) as any;
  if (params?.id) {
    return <Outlet />;
  }
  return <StudentTrackLandingPage />;
}

function StudentTrackLandingPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeBookings, setActiveBookings] = useState<BookingItem[]>([]);
  const [pendingRequests, setPendingRequests] = useState<RequestItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bookingsRes, requestsRes] = await Promise.all([
        apiRequest<{ bookings: BookingItem[] }>("/bookings/my").catch(() => ({ bookings: [] })),
        apiRequest<{ requests: RequestItem[] }>("/ride-requests/my").catch(() => ({
          requests: [],
        })),
      ]);

      // A booking can still say "confirmed" after its ride has ended; only open rides are listed.
      const active = (bookingsRes.bookings || []).filter(
        (b) =>
          b.rideId && ["confirmed", "ongoing"].includes(trackState({ loaded: true, booking: b })),
      );
      setActiveBookings(active);

      const pending = (requestsRes.requests || []).filter(
        (r) => r.rideId && trackState({ loaded: true, request: r }) === "waiting",
      );
      setPendingRequests(pending);

      // If user has exactly one active ride, seamlessly navigate to its live tracking
      if (active.length === 1 && active[0].rideId?._id) {
        navigate({
          to: "/student/track/$id",
          params: { id: active[0].rideId._id },
        });
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load active rides");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  return (
    <SectionPage
      title="Live Ride Tracking"
      subtitle="Live driver location and route map for your ride"
      action={
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((k) => k + 1)}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link to="/student/bookings">
            <Button variant="outline" size="sm">
              My Bookings
            </Button>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-border/70 bg-card/60 p-16 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 text-sm font-medium text-muted-foreground">
              Scanning for active rides & telemetry…
            </p>
          </div>
        ) : error ? (
          <div className="rounded-3xl border border-destructive/30 bg-destructive/10 p-6 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
            <h3 className="mt-2 text-base font-semibold text-destructive">
              Unable to load tracking
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
            <Button
              className="mt-4"
              variant="outline"
              size="sm"
              onClick={() => setRefreshKey((k) => k + 1)}
            >
              Try Again
            </Button>
          </div>
        ) : activeBookings.length > 0 ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
                Active Confirmed Rides ({activeBookings.length})
              </h2>
              <span className="text-xs text-muted-foreground">
                Select a ride to launch live GPS tracking
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {activeBookings.map((b) => {
                const ride = b.rideId!;
                return (
                  <motion.div
                    key={b._id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-6 shadow-elegant hover:border-primary/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <Badge className="bg-emerald-soft text-primary font-medium">
                        {b.bookingStatus === "ongoing" ? "In Transit (Ongoing)" : "Confirmed"}
                      </Badge>
                      <span className="text-xs text-muted-foreground font-mono">
                        #{b._id.slice(-6).toUpperCase()}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className="flex items-start gap-2">
                        <MapPin className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs text-muted-foreground">Pickup</p>
                          <p className="text-sm font-semibold">{ride.source.address}</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Compass className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs text-muted-foreground">Destination</p>
                          <p className="text-sm font-semibold">{ride.destination.address}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Car className="h-3.5 w-3.5" />
                        <span>
                          Driver: <strong className="text-foreground">{b.driverId.fullName}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{campusDateTime(ride.departureTime)} IST</span>
                      </div>
                    </div>

                    <div className="mt-5">
                      <Link to="/student/track/$id" params={{ id: ride._id }} className="w-full">
                        <Button className="w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow flex items-center justify-center gap-2">
                          <Radio className="h-4 w-4 animate-pulse" />
                          Open Live GPS Tracking
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Show pending notice if applicable */}
            {pendingRequests.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl border border-amber-500/30 bg-amber-500/10 p-5 shadow-elegant"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-2xl bg-amber-500/20 p-2.5 text-amber-600 dark:text-amber-400">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                        Booking Request Pending Driver Confirmation
                      </h4>
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 text-amber-700 dark:text-amber-300"
                      >
                        Pending
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-300/90">
                      Your request for{" "}
                      <strong>
                        {pendingRequests[0].rideId?.source.address} →{" "}
                        {pendingRequests[0].rideId?.destination.address}
                      </strong>{" "}
                      is awaiting the driver’s approval. Live tracking coordinates will activate the
                      moment your driver confirms.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <Link to="/student/bookings">
                        <Button size="sm" variant="outline" className="border-amber-500/30 text-xs">
                          Check Bookings Status
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Empty State */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="relative overflow-hidden rounded-3xl border border-dashed border-border/70 bg-card/60 p-10 text-center shadow-elegant"
            >
              <div className="relative grid place-items-center gap-4">
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                  className="grid h-16 w-16 place-items-center rounded-3xl bg-brand-gradient text-white shadow-glow"
                >
                  <MapPin className="h-7 w-7" />
                </motion.div>
                <div>
                  <h3 className="text-lg font-bold">No Active Ride to Track Right Now</h3>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
                    Live tracking starts when you have a confirmed or ongoing ride and the driver
                    shares their location.
                  </p>
                </div>

                {/* 3 Step Guidance Cards */}
                <div className="mt-4 grid w-full max-w-2xl gap-3 text-left sm:grid-cols-3">
                  <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                      <Search className="h-3.5 w-3.5" /> Step 1
                    </div>
                    <p className="mt-1 text-xs font-medium">Find a Ride</p>
                    <p className="text-[11px] text-muted-foreground">
                      Search campus rides going your way.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                      <Ticket className="h-3.5 w-3.5" /> Step 2
                    </div>
                    <p className="mt-1 text-xs font-medium">Driver Confirms</p>
                    <p className="text-[11px] text-muted-foreground">
                      Driver accepts your seat reservation.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                      <Radio className="h-3.5 w-3.5" /> Step 3
                    </div>
                    <p className="mt-1 text-xs font-medium">Live GPS Map</p>
                    <p className="text-[11px] text-muted-foreground">
                      Watch driver progress in real time.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <Link to="/student/find">
                    <Button className="rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow flex items-center gap-2">
                      <Search className="h-4 w-4" />
                      Find a Ride
                    </Button>
                  </Link>
                  <Link to="/student/bookings">
                    <Button variant="outline" className="rounded-2xl flex items-center gap-2">
                      <Ticket className="h-4 w-4" />
                      View My Bookings
                    </Button>
                  </Link>
                  {SOS_ENABLED && (
                    <Link to="/student/sos">
                      <Button
                        variant="ghost"
                        className="rounded-2xl flex items-center gap-2 text-muted-foreground"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Safety & SOS
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </SectionPage>
  );
}
