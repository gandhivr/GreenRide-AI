import { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "@tanstack/react-router";
import { getDriverRides, apiRequest, type DriverRide } from "@/lib/ride-api";
import { updateDriverLocation, getRideTracking } from "@/lib/api/tracking";
import { triggerRideSOS } from "@/lib/api/sos";
import { startRide, completeRide } from "@/lib/api/boarding";
import { GeoMap, type GeoPoint } from "@/components/map/GeoMap";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PassengerManifest } from "./PassengerManifest";
import {
  Car, Navigation, Users, Clock, ShieldAlert, MessageSquare,
  Play, CheckCircle2, Radio, AlertTriangle, RefreshCw, Phone
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";

export function LiveDriverToday() {
  const [rides, setRides] = useState<DriverRide[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [point, setPoint] = useState<GeoPoint | undefined>();
  const [passengerPoints, setPassengerPoints] = useState<GeoPoint[]>([]);
  const [lastUpdateSecAgo, setLastUpdateSecAgo] = useState<number | null>(null);

  // Complete Ride confirmation modal
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  const watcher = useRef<number | null>(null);
  const last = useRef(0);
  const sending = useRef(false);
  const generation = useRef(0);

  const ride = rides.find((r) => r._id === selected);

  const stopSharing = useCallback(() => {
    generation.current++;
    if (watcher.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watcher.current);
      watcher.current = null;
    }
    setSharing(false);
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const rows = await getDriverRides();
      const active = rows.filter((r) =>
        ["upcoming", "scheduled", "active", "ongoing"].includes(r.rideStatus),
      );
      setRides(active);
      setSelected((id) => (active.some((r) => r._id === id) ? id : active[0]?._id || ""));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load rides");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      stopSharing();
    };
  }, [stopSharing]);

  // Poll tracking and load passenger pickup locations
  useEffect(() => {
    stopSharing();
    setPoint(undefined);
    setPassengerPoints([]);
    setLastUpdateSecAgo(null);

    if (!selected) return;

    let live = true;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    async function pollTracking() {
      if (!selected) return;
      try {
        const tracking = await getRideTracking(selected);
        if (!live) return;
        if (tracking.trackingActive && tracking.location) {
          setPoint({
            lat: tracking.location.latitude,
            lng: tracking.location.longitude,
            label: tracking.isStale ? "Last reported position (stale)" : "Live driver GPS",
          });
          setLastUpdateSecAgo(tracking.secondsSinceUpdate ?? 0);
        }
      } catch {
        // Safe
      }

      if (live) {
        pollTimer = setTimeout(() => void pollTracking(), 4000);
      }
    }

    async function loadPassengers() {
      if (!selected) return;
      try {
        const res = await apiRequest<{ bookings: any[] }>(`/rides/${selected}/bookings`);
        if (!live) return;
        const pts: GeoPoint[] = (res.bookings || [])
          .filter((b) => b.bookingStatus === "confirmed" || b.bookingStatus === "ongoing")
          .map((b, idx) => {
            const name = b.passengerId?.fullName || `Passenger ${idx + 1}`;
            const lat = b.pickupLocation?.coordinates?.[1] ?? ride?.source.location.coordinates[1] ?? 23.0373;
            const lng = b.pickupLocation?.coordinates?.[0] ?? ride?.source.location.coordinates[0] ?? 72.5074;
            return { lat, lng, label: `${name} (${b.OTPVerified ? "Boarded" : "Pickup"})` };
          });
        setPassengerPoints(pts);
      } catch {
        // Safe
      }
    }

    void pollTracking();
    void loadPassengers();

    return () => {
      live = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [selected, ride?.source.location.coordinates, stopSharing]);

  function startSharing() {
    if (!ride) return;
    setError("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolocation is not supported by your mobile browser.");
      return;
    }
    stopSharing();
    last.current = 0;
    const activeGeneration = generation.current;
    setSharing(true);

    watcher.current = navigator.geolocation.watchPosition(
      async (p) => {
        if (
          activeGeneration !== generation.current ||
          sending.current ||
          Date.now() - last.current < 3500
        )
          return;
        sending.current = true;
        last.current = Date.now();
        try {
          await updateDriverLocation(ride._id, {
            latitude: p.coords.latitude,
            longitude: p.coords.longitude,
            accuracyMeters: p.coords.accuracy,
            heading: p.coords.heading ?? undefined,
            speed: p.coords.speed ? p.coords.speed * 3.6 : undefined,
            clientTimestamp: p.timestamp,
          });
          if (activeGeneration === generation.current) {
            setPoint({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Live GPS Broadcast" });
            setLastUpdateSecAgo(0);
            setMessage("Broadcasting live GPS coordinates to passengers.");
          }
        } catch (e) {
          if (activeGeneration === generation.current) {
            setError(e instanceof Error ? e.message : "Unable to broadcast GPS telemetry");
            stopSharing();
          }
        } finally {
          sending.current = false;
        }
      },
      (e) => {
        setError(e.code === 1 ? "Location permission denied. Please allow GPS access in browser settings to share location." : "GPS signal lost.");
        stopSharing();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
    );
  }

  async function handleStartRide() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      await startRide(ride._id);
      toast.success("Ride started successfully!", { description: "Drive safely and start location sharing." });
      startSharing();
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to start ride.");
      toast.error("Ride Start Failed", { description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteRide() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      await completeRide(ride._id);
      stopSharing();
      setShowCompleteModal(false);
      toast.success("Ride completed!", { description: "Passenger rewards and Green Points have been credited." });
      await load();
    } catch (e: any) {
      setError(e?.message || "Failed to complete ride.");
      toast.error("Completion Failed", { description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleSOS() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      await triggerRideSOS(ride._id, {
        emergencyType: "other",
        message: "Driver emergency triggered from Today Workspace screen",
      });
      toast.success("Driver Emergency SOS Recorded", {
        description: "Campus emergency dispatch has been alerted.",
      });
    } catch (e: any) {
      setError(e?.message || "Unable to transmit SOS");
    } finally {
      setBusy(false);
    }
  }

  const isOngoing = ride?.rideStatus === "ongoing" || ride?.rideStatus === "active";
  const isScheduled = ride?.rideStatus === "scheduled" || ride?.rideStatus === "upcoming";

  return (
    <SectionPage
      title="Driver Today Workspace"
      subtitle="Complete active ride controls: boarding checks, live GPS sharing, and ride lifecycle."
      action={
        <Button
          variant="outline"
          size="sm"
          disabled={loading || sharing}
          onClick={() => void load()}
          className="rounded-xl text-xs gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      }
    >
      <div className="space-y-6 max-w-4xl mx-auto">
        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void load()}
              className="text-xs h-8 border-destructive/30 hover:bg-destructive/10 text-destructive shrink-0"
            >
              Retry
            </Button>
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-border/70 bg-card p-10 text-center space-y-3 shadow-sm">
            <div className="flex justify-center">
              <RefreshCw className="h-7 w-7 animate-spin text-primary" />
            </div>
            <div className="text-sm font-bold text-foreground">Loading today's workspace…</div>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Syncing scheduled rides, boarding passes, and live telemetry channels.
            </p>
          </div>
        ) : !rides.length ? (
          <div className="rounded-3xl border border-border/80 bg-card p-8 text-center space-y-3">
            <Car className="h-10 w-10 mx-auto text-muted-foreground" />
            <h3 className="font-bold text-base">No active rides scheduled for today</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              You haven't scheduled any rides departing today. Create a new corridor ride to begin hosting commuters.
            </p>
            <Link to="/driver/offer">
              <Button className="rounded-2xl bg-brand-gradient text-brand-foreground font-semibold text-xs mt-2">
                Offer a Ride Now
              </Button>
            </Link>
          </div>
        ) : (
          <>
            {/* Ride Selector Tab */}
            {rides.length > 1 && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Select Ride
                </label>
                <select
                  aria-label="Select ride"
                  className="w-full rounded-2xl border border-border bg-card p-3 text-xs font-semibold"
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {rides.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.source.address} → {r.destination.address} · {r.rideStatus.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {ride && (
              <div className="space-y-5">
                {/* Active Ride Overview Card */}
                <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge className="bg-emerald-soft text-primary border-primary/30 font-bold uppercase text-xs">
                      {ride.rideStatus}
                    </Badge>
                    <div className="text-xs text-muted-foreground">
                      <Clock className="inline mr-1 h-3.5 w-3.5 text-primary" />
                      Departure: {new Date(ride.departureTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-foreground">
                      {ride.source.address} → {ride.destination.address}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {ride.bookedSeats} passenger(s) booked · {ride.availableSeats - ride.bookedSeats} seats remaining · ₹{ride.pricePerSeat}/seat
                    </p>
                  </div>

                  {/* Primary Ride Action Bar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
                    {/* 1. Start Ride CTA */}
                    {isScheduled && (
                      <Button
                        onClick={handleStartRide}
                        disabled={busy}
                        className="h-12 rounded-2xl bg-brand-gradient text-brand-foreground font-bold text-sm shadow-glow flex items-center justify-center gap-2"
                      >
                        <Play className="h-4 w-4 fill-white" />
                        {busy ? "Starting ride…" : "Start Ride Now"}
                      </Button>
                    )}

                    {/* 2. Ongoing State: Location Sharing & Complete */}
                    {isOngoing && (
                      <>
                        <Button
                          onClick={sharing ? stopSharing : startSharing}
                          className={`h-12 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 ${
                            sharing
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                              : "bg-primary text-primary-foreground"
                          }`}
                        >
                          <Radio className={`h-4 w-4 ${sharing ? "animate-pulse" : ""}`} />
                          {sharing ? "Stop GPS Sharing" : "Start Live GPS Sharing"}
                        </Button>

                        <Button
                          onClick={() => setShowCompleteModal(true)}
                          disabled={busy}
                          className="h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Complete Ride
                        </Button>
                      </>
                    )}

                    {/* Telemetry Status Indicator */}
                    <div className="flex items-center justify-between sm:justify-start gap-2 text-xs bg-secondary/30 rounded-2xl p-3 border border-border/50">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${sharing ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
                        <span className="font-semibold">
                          {sharing ? "Location Sharing Active" : "Location Sharing Paused"}
                        </span>
                      </div>
                      {lastUpdateSecAgo !== null && (
                        <span className="text-[11px] text-muted-foreground ml-auto">
                          Updated {lastUpdateSecAgo}s ago
                        </span>
                      )}
                    </div>

                    {/* Chat & Emergency SOS Actions */}
                    <div className="flex gap-2">
                      <Link to="/driver/messages" className="flex-1">
                        <Button variant="outline" className="w-full h-11 rounded-2xl text-xs font-semibold gap-1.5">
                          <MessageSquare className="h-4 w-4 text-primary" /> Chat
                        </Button>
                      </Link>
                      <Button
                        variant="destructive"
                        onClick={handleSOS}
                        disabled={busy}
                        className="flex-1 h-11 rounded-2xl text-xs font-bold gap-1.5"
                      >
                        <ShieldAlert className="h-4 w-4" /> Driver SOS
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Map Display */}
                <div className="rounded-3xl border border-border/80 bg-card overflow-hidden shadow-sm">
                  <div className="p-3 border-b border-border/60 bg-muted/20 flex items-center justify-between text-xs">
                    <span className="font-bold text-foreground">Route & Passenger Pickups</span>
                    {passengerPoints.length > 0 && (
                      <span className="text-emerald-600 font-semibold">
                        👤 {passengerPoints.length} Passenger Pickup(s)
                      </span>
                    )}
                  </div>
                  <GeoMap
                    source={{
                      lat: ride.source.location.coordinates[1],
                      lng: ride.source.location.coordinates[0],
                      label: ride.source.address,
                    }}
                    destination={{
                      lat: ride.destination.location.coordinates[1],
                      lng: ride.destination.location.coordinates[0],
                      label: ride.destination.address,
                    }}
                    driverLocation={point}
                    passengerLocations={passengerPoints}
                    className="h-72 w-full"
                  />
                </div>

                {/* Passenger Manifest & Boarding OTP Verification */}
                <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-sm">
                  <div className="mb-4">
                    <h3 className="font-bold text-base text-foreground">Passenger Manifest & Boarding Check</h3>
                    <p className="text-xs text-muted-foreground">
                      Verify each student's 6-digit boarding code before departure to record their verified presence.
                    </p>
                  </div>
                  <PassengerManifest rideId={ride._id} />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Complete Ride Confirmation Dialog */}
      <AlertDialog open={showCompleteModal} onOpenChange={setShowCompleteModal}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Complete this ride?</AlertDialogTitle>
            <AlertDialogDescription>
              Marking this ride complete will finalize passenger trips, issue Green Points, calculate carbon savings, and close the ride chat.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleCompleteRide();
              }}
              disabled={busy}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {busy ? "Finalizing…" : "Yes, Complete Ride"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SectionPage>
  );
}
