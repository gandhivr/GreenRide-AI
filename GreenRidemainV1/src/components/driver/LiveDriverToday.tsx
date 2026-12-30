import { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "@tanstack/react-router";
import { io, Socket } from "socket.io-client";
import {
  getDriverRides,
  apiRequest,
  resumesSharing,
  API_BASE_URL,
  SHARING_RIDE_KEY,
  type DriverRide,
} from "@/lib/ride-api";
import { pickCurrentRide, rideOptionLabel, sortDriverRides } from "@/lib/driver-ride-pick";
import { updateDriverLocation, getRideTracking } from "@/lib/api/tracking";
import { useRidesUpdated } from "@/lib/ride-events";
import { currentToken, retryWhenRefused } from "@/lib/live/live-socket";
import { triggerRideSOS, triggerStandaloneSOS, getGPSLocationSnapshot } from "@/lib/api/sos";
import { SOS_ENABLED } from "@/lib/features";
import { EmergencyCallButton } from "@/components/safety/EmergencyCallButton";
import { raiseFirstAccepted, sosLocationLine, sosStaffLine } from "@/lib/sos-status";
import { startRide, completeRide } from "@/lib/api/boarding";
import { GeoMap, type GeoPoint } from "@/components/map/GeoMap";
import { getRoadRoute, type GeoRouteResult } from "@/lib/api/geo";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PassengerManifest } from "./PassengerManifest";
import {
  Car,
  Navigation,
  Users,
  Clock,
  ShieldAlert,
  MessageSquare,
  Play,
  CheckCircle2,
  Radio,
  AlertTriangle,
  RefreshCw,
  Phone,
  MapPin,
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

const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, "");

/** The booking fields this screen reads from `/rides/:id/bookings`. */
type ManifestBooking = {
  bookingStatus?: string;
  OTPVerified?: boolean;
  otpVerified?: boolean;
  passengerId?: { fullName?: string } | null;
  /** The passenger's own pickup; sent only while they are booked and not yet on board. */
  pickupLocation?: { address?: string; coordinates?: number[] } | null;
};

/** Booked passengers (confirmed or on board), for the tab badge. */
const isBooked = (b: ManifestBooking) =>
  b.bookingStatus === "confirmed" || b.bookingStatus === "ongoing";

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
  const [passengersList, setPassengersList] = useState<ManifestBooking[]>([]);
  const [viewMode, setViewMode] = useState<"cockpit" | "manifest">("cockpit");
  const [showManifestDrawer, setShowManifestDrawer] = useState(false);
  const [lastUpdateSecAgo, setLastUpdateSecAgo] = useState<number | null>(null);

  // Active navigation route state
  const [routePolyline, setRoutePolyline] = useState<[number, number][] | undefined>();
  const [routeStats, setRouteStats] = useState<{
    distanceKm: number;
    durationMinutes: number;
  } | null>(null);

  // Complete Ride confirmation modal
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  const mounted = useRef(false);
  const watcher = useRef<number | null>(null);
  const last = useRef(0);
  const sending = useRef(false);
  const generation = useRef(0);
  const socketRef = useRef<Socket | null>(null);
  const lastSent = useRef(0);
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  const lastRouteCalcRef = useRef<{ time: number; lat: number; lng: number } | null>(null);

  const ride = rides.find((r) => r._id === selected);

  // Refresh the manifest whenever the completion dialog opens, so its boarded / not-boarded
  // counts reflect verifications made in the Manifest tab moments earlier.
  useEffect(() => {
    if (!showCompleteModal || !ride?._id) return;
    let live = true;
    apiRequest<{ bookings: ManifestBooking[] }>(`/rides/${ride._id}/bookings`)
      .then((r) => {
        if (live) setPassengersList(r.bookings || []);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [showCompleteModal, ride?._id]);

  // Maintain real-time WebSocket connection to ride room
  useEffect(() => {
    const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
    if (!token || !selected) return;

    const socket = io(SOCKET_URL, { auth: currentToken });
    const stopRetry = retryWhenRefused(socket);
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join_room", { rideId: selected });
    });

    return () => {
      stopRetry();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [selected]);

  const stopSharing = useCallback(() => {
    generation.current++;
    if (watcher.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watcher.current);
      watcher.current = null;
    }
    setSharing(false);
  }, []);

  const loadPassengers = useCallback(async (rideId: string) => {
    try {
      const res = await apiRequest<{ bookings: ManifestBooking[] }>(`/rides/${rideId}/bookings`);
      if (selectedRef.current !== rideId) return;
      const bookings = res.bookings || [];
      setPassengersList(bookings);
      // N63: one marker per passenger still to collect, at the pickup they chose. A passenger
      // without a known pickup gets no marker (never the ride's own start labelled "Pickup").
      const pts: GeoPoint[] = bookings.flatMap((b, idx) => {
        const c = b.pickupLocation?.coordinates;
        if (!c || c.length !== 2 || !c.every(Number.isFinite)) return [];
        const name = b.passengerId?.fullName || `Passenger ${idx + 1}`;
        const where = b.pickupLocation?.address ? `: ${b.pickupLocation.address}` : "";
        const boarded = Boolean(b.OTPVerified || b.otpVerified);
        return [{ lat: c[1], lng: c[0], label: `${name} (${boarded ? "Boarded" : "Pickup"}${where})` }];
      });
      setPassengerPoints(pts);
    } catch {
      // Safe
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await getDriverRides();
      // In progress first, then by departure time; open the ride the driver needs now (a ride in
      // progress, else the soonest one with booked passengers), or the one named in ?ride=<id>.
      const active = sortDriverRides(
        rows.filter((r) => ["upcoming", "scheduled", "active", "ongoing"].includes(r.rideStatus)),
      );
      setRides(active);
      const wanted =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("ride")
          : null;
      setSelected((id) => {
        if (active.some((r) => r._id === id)) return id;
        if (wanted && active.some((r) => r._id === wanted)) return wanted;
        return pickCurrentRide(active)?._id || "";
      });
      if (selectedRef.current) void loadPassengers(selectedRef.current);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load rides");
    } finally {
      setLoading(false);
    }
  }, [loadPassengers]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      stopSharing();
    };
  }, [load, stopSharing]);

  // Poll tracking and load passenger pickup locations
  useEffect(() => {
    stopSharing();
    setPoint(undefined);
    setPassengerPoints([]);
    setLastUpdateSecAgo(null);
    // The road belongs to one ride. An answer that is still on its way is dropped too.
    setRoutePolyline(undefined);
    setRouteStats(null);
    lastRouteCalcRef.current = null;

    if (!selected) return;

    let live = true;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    async function pollTracking() {
      if (!selected) return;
      try {
        const tracking = await getRideTracking(selected);
        if (!live) return;
        // The list can still say "scheduled": the driver tapped Start Ride, left and came back before
        // the answer.
        if (tracking.rideStatus === "ongoing") {
          setRides((list) =>
            list.some((r) => r._id === selected && r.rideStatus !== "ongoing")
              ? list.map((r) => (r._id === selected ? { ...r, rideStatus: "ongoing" } : r))
              : list,
          );
        }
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

    void pollTracking();
    void loadPassengers(selected);

    return () => {
      live = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
    // Only for another ride. Reloading the list (as Start Ride does) must not switch sharing off.
  }, [selected, stopSharing, loadPassengers]);

  // Someone booked or cancelled while this page is open.
  useRidesUpdated(() => {
    if (selected) void loadPassengers(selected);
  });

  // Calculate road route polyline connecting driver GPS, pickup, and destination
  useEffect(() => {
    if (!ride) {
      setRoutePolyline(undefined);
      setRouteStats(null);
      return;
    }

    const sLat = ride.source.location.coordinates[1];
    const sLng = ride.source.location.coordinates[0];
    const dLat = ride.destination.location.coordinates[1];
    const dLng = ride.destination.location.coordinates[0];

    const startLat = point?.lat ?? sLat;
    const startLng = point?.lng ?? sLng;

    // Throttle road route recalculations (≥ 200m moved OR ≥ 30s elapsed) so GPS updates don't hammer OSRM.
    const now = Date.now();
    const prev = lastRouteCalcRef.current;
    if (prev) {
      const movedDeg = Math.hypot(startLat - prev.lat, startLng - prev.lng);
      const movedMeters = movedDeg * 111_000;
      if (movedMeters < 200 && now - prev.time < 30_000) {
        return;
      }
    }
    const calc = { time: now, lat: startLat, lng: startLng };
    lastRouteCalcRef.current = calc;

    getRoadRoute(startLat, startLng, dLat, dLng)
      .then((data) => {
        // Dropped only for a newer question. Every new position runs this effect again, so dropping it
        // in a clean-up left the driver without a road when the answer took longer than 1.5 s.
        if (lastRouteCalcRef.current !== calc) return;
        if (data && data.geometry?.coordinates?.length) {
          setRoutePolyline(data.geometry.coordinates);
          setRouteStats({
            distanceKm: data.distanceKm,
            durationMinutes: data.durationMinutes,
          });
        }
      })
      .catch(() => {
        // Safe fallback
      });
  }, [
    ride?._id,
    ride?.source.location.coordinates,
    ride?.destination.location.coordinates,
    point?.lat,
    point?.lng,
  ]);

  /** The driver (or the end of the ride) switched sharing off; leaving the page only pauses it. */
  function endSharing() {
    localStorage.removeItem(SHARING_RIDE_KEY);
    stopSharing();
  }

  // Back from another page (the chat, for example) during the ride: go on sharing without a tap.
  const ongoingRideId =
    ride?.rideStatus === "ongoing" || ride?.rideStatus === "active" ? ride._id : "";
  useEffect(() => {
    if (!ongoingRideId || !ride || watcher.current !== null) return;
    if (resumesSharing(ride, localStorage.getItem(SHARING_RIDE_KEY))) startSharing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ongoingRideId]);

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
    localStorage.setItem(SHARING_RIDE_KEY, ride._id);

    watcher.current = navigator.geolocation.watchPosition(
      (p) => {
        if (activeGeneration !== generation.current) return;

        // 1.5-second interval throttling
        const now = Date.now();
        if (now - last.current < 1500) {
          return;
        }
        last.current = now;

        const lat = p.coords.latitude;
        const lng = p.coords.longitude;
        const heading = p.coords.heading ?? 0;
        const speed = p.coords.speed ? +(p.coords.speed * 3.6).toFixed(1) : 0;
        const accuracy = p.coords.accuracy;

        // Local UI feedback update
        if (activeGeneration === generation.current) {
          setPoint({ lat, lng, label: "Your live location" });
          setLastUpdateSecAgo(0);
          setMessage("Your passengers can see your live location.");
        }

        if (socketRef.current?.connected) {
          // Live connection: passengers get the position at once and the server saves it every 10s.
          socketRef.current.emit("driver_location_emit", {
            rideId: ride._id,
            latitude: lat,
            longitude: lng,
            heading,
            speed,
            accuracyMeters: accuracy,
          });
          lastSent.current = now;
        } else if (now - lastSent.current >= 3500) {
          // Ordinary requests only while that connection is down. The server saves one position per 3s,
          // so sending the same fix both ways made it refuse the second one (429).
          lastSent.current = now;
          updateDriverLocation(ride._id, {
            latitude: lat,
            longitude: lng,
            accuracyMeters: accuracy,
            heading: heading || undefined,
            speed: speed || undefined,
            clientTimestamp: p.timestamp,
          }).catch((err: { statusCode?: number; message?: string } | undefined) => {
            if (err?.statusCode !== 429) {
              console.warn("[DriverLocation] Sync notice:", err?.message);
            }
          });
        }
      },
      (e) => {
        // Only a denied permission ends sharing. A slow fix (timeout) or a temporarily unavailable
        // position must not: the browser keeps watching, and one slow fix indoors used to switch
        // live location off for the whole ride (3 Dec walkthrough).
        if (e.code === 1) {
          setError(
            "Location permission denied. Please allow GPS access in browser settings to share location.",
          );
          endSharing();
          return;
        }
        if (activeGeneration === generation.current) {
          setMessage(
            "Waiting for a GPS fix… live location continues as soon as the signal returns.",
          );
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 1000 },
    );
  }

  async function handleStartRide() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      // Stored before the wait: a driver who leaves the page meanwhile starts sharing on coming back.
      localStorage.setItem(SHARING_RIDE_KEY, ride._id);
      await startRide(ride._id);
      toast.success("Ride started successfully!", {
        description: "Drive safely and start location sharing.",
      });
      // Sharing that starts in a closed page could not be stopped by any button.
      if (!mounted.current) return;
      startSharing();
      await load();
    } catch (e) {
      const reason = e instanceof Error ? e.message : undefined;
      setError(reason || "Failed to start ride.");
      toast.error("Ride Start Failed", { description: reason });
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteRide() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await completeRide(ride._id);
      endSharing();
      setShowCompleteModal(false);
      const boarded = Number(result?.completedBookingsCount ?? 0);
      const notBoarded = Number(result?.noShowCount ?? 0);
      toast.success("Ride completed", {
        description:
          boarded > 0
            ? `${boarded} boarded passenger(s) credited with Green Points.${notBoarded ? ` ${notBoarded} not verified on board (no points).` : ""}`
            : "No passenger was verified on board, so no Green Points were issued for this trip.",
      });
      await load();
    } catch (e) {
      const reason = e instanceof Error ? e.message : undefined;
      setError(reason || "Failed to complete ride.");
      toast.error("Completion Failed", { description: reason });
    } finally {
      setBusy(false);
    }
  }

  async function handleSOS() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      // A very rough fix is capped at the server's limit (review #28), and if the server still refuses
      // the alert, it is sent once more without location: location data never stops an SOS.
      const gps = await getGPSLocationSnapshot(2500);
      const hasGps = gps.latitude !== undefined && gps.longitude !== undefined;
      const payload = {
        emergencyType: "other",
        message: "Driver emergency triggered from Today Workspace screen",
        ...gps,
      };
      const unlinked = "Driver SOS (could not be linked to the ride).";
      const { result: res } = await raiseFirstAccepted([
        () => triggerRideSOS(ride._id, payload),
        // The ride refused it (e.g. outside its window) or no answer came back (flaky data): the
        // emergency is still real, so it is sent once more without the ride. A 5xx stops here.
        () => triggerStandaloneSOS({ ...payload, message: unlinked }),
        hasGps ? () => triggerStandaloneSOS({ emergencyType: "other", message: unlinked }) : null,
      ]);
      toast.success("SOS received by GreenRide", {
        description: `${sosStaffLine(res.incident)} ${sosLocationLine(res.incident)} This is not an emergency service: call 112 if anyone is in danger.`,
      });
    } catch (e) {
      const reason = e instanceof Error && e.message ? `${e.message} ` : "";
      setError(`${reason}The alert was not sent. Call 112 now.`);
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
              You haven't scheduled any rides departing today. Create a new corridor ride to begin
              hosting commuters.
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
                  Your rides (in progress first, then by departure time)
                </label>
                <select
                  aria-label="Select ride"
                  className="w-full rounded-2xl border border-border bg-card p-3 text-xs font-semibold"
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {rides.map((r) => (
                    <option key={r._id} value={r._id}>
                      {rideOptionLabel(r)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {ride && (
              <div className="space-y-4">
                {/* Mobile-Friendly View Mode Switcher */}
                <div className="flex items-center justify-between gap-1.5 bg-muted/40 p-1.5 rounded-2xl border border-border/60">
                  <button
                    type="button"
                    onClick={() => setViewMode("cockpit")}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                      viewMode === "cockpit"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>Navigation Cockpit</span>
                    <span className="text-[10px] py-0 px-1.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-extrabold uppercase">
                      Live
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("manifest")}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                      viewMode === "manifest"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Manifest & Details</span>
                    {passengersList.some(isBooked) && (
                      <span className="text-[10px] py-0 px-1.5 rounded-full bg-secondary text-secondary-foreground font-bold">
                        {passengersList.filter(isBooked).length}
                      </span>
                    )}
                  </button>
                </div>

                {/* 1. NAVIGATION COCKPIT (Mobile-First Hero Map & Floating Navigation HUD) */}
                {viewMode === "cockpit" && (
                  <div className="relative rounded-3xl border border-border/80 bg-card overflow-hidden shadow-xl">
                    {/* Top Floating Cockpit HUD */}
                    <div className="absolute top-3 left-3 right-3 z-[400] flex flex-col gap-2 pointer-events-none">
                      <div className="flex items-center justify-between gap-2">
                        {/* Destination Pill */}
                        <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2 rounded-full bg-slate-950/95 text-white px-3.5 py-1.5 shadow-xl border border-slate-800/90">
                          <span className="relative flex h-2 w-2 shrink-0">
                            <span
                              className={`animate-ping absolute inline-flex h-full w-full rounded-full ${sharing ? "bg-emerald-400" : "bg-slate-400"} opacity-75`}
                            ></span>
                            <span
                              className={`relative inline-flex rounded-full h-2 w-2 ${sharing ? "bg-emerald-500" : "bg-slate-400"}`}
                            ></span>
                          </span>
                          <div className="text-xs font-bold truncate">
                            <span>{ride.destination.address}</span>
                          </div>
                        </div>

                        {/* 1-Tap Google Maps Voice & Driving Directions */}
                        <Button
                          size="sm"
                          onClick={() => {
                            const sLat = point?.lat ?? ride.source.location.coordinates[1];
                            const sLng = point?.lng ?? ride.source.location.coordinates[0];
                            const dLat = ride.destination.location.coordinates[1];
                            const dLng = ride.destination.location.coordinates[0];
                            window.open(
                              `https://www.google.com/maps/dir/?api=1&origin=${sLat},${sLng}&destination=${dLat},${dLng}&travelmode=driving`,
                              "_blank",
                              "noopener,noreferrer",
                            );
                          }}
                          className="pointer-events-auto shrink-0 min-h-[36px] h-9 px-3 rounded-full text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl border border-emerald-400/30 active:scale-95 transition-all"
                        >
                          <Navigation className="h-3 w-3 fill-white" />
                          <span>Google Maps</span>
                        </Button>
                      </div>

                      {/* Distance & Telemetry Status Badges */}
                      <div className="flex items-center gap-2 pointer-events-auto flex-wrap">
                        {routeStats && (
                          <span className="flex items-center gap-1.5 text-[11px] font-bold text-white bg-slate-950/85 px-3 py-1 rounded-full border border-slate-800/80 backdrop-blur-md shadow-md">
                            <span className="text-emerald-400">{routeStats.distanceKm} km</span>
                            <span className="text-slate-500">·</span>
                            <span>~{routeStats.durationMinutes} min</span>
                          </span>
                        )}
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 bg-slate-950/85 px-2.5 py-1 rounded-full border border-slate-800/80 backdrop-blur-md shadow-md">
                          {sharing ? (
                            <>
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                              <span className="text-emerald-300 font-semibold">
                                Broadcasting Live GPS
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
                              <span>GPS Paused</span>
                            </>
                          )}
                          {lastUpdateSecAgo !== null && (
                            <span className="text-slate-500">({lastUpdateSecAgo}s)</span>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Cockpit Map Canvas */}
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
                      routeCoordinates={routePolyline}
                      className="h-[52vh] sm:h-[62vh] w-full"
                    />

                    {/* Cockpit Floating Bottom Controls */}
                    <div className="p-3.5 bg-card/95 backdrop-blur-md border-t border-border/80 space-y-2.5">
                      {/* Primary Action Button */}
                      <div className="grid grid-cols-2 gap-2">
                        {isScheduled ? (
                          <Button
                            onClick={handleStartRide}
                            disabled={busy}
                            className="col-span-2 h-11 rounded-2xl bg-brand-gradient text-brand-foreground font-bold text-xs shadow-glow flex items-center justify-center gap-2"
                          >
                            <Play className="h-4 w-4 fill-white" />
                            {busy ? "Starting ride…" : "Start Ride Now"}
                          </Button>
                        ) : isOngoing ? (
                          <>
                            <Button
                              onClick={sharing ? endSharing : startSharing}
                              className={`h-11 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 ${
                                sharing
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                  : "bg-primary text-primary-foreground"
                              }`}
                            >
                              <Radio className={`h-4 w-4 ${sharing ? "animate-pulse" : ""}`} />
                              {sharing ? "Stop GPS" : "Share GPS Live"}
                            </Button>

                            <Button
                              onClick={() => setShowCompleteModal(true)}
                              disabled={busy}
                              className="h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Complete Ride
                            </Button>
                          </>
                        ) : null}
                      </div>

                      {/* Quick Passenger Manifest Drawer Toggle & Emergency Tools */}
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          onClick={() => setShowManifestDrawer(!showManifestDrawer)}
                          className={`flex-1 min-h-[44px] h-11 rounded-xl text-xs font-bold gap-1.5 border-border/80 transition-colors ${
                            showManifestDrawer ? "bg-primary/10 border-primary text-primary" : ""
                          }`}
                        >
                          <Users className="h-3.5 w-3.5 text-primary" />
                          <span>
                            {passengersList.length > 0
                              ? `${passengersList.length} Riders (${passengersList.filter((p) => Boolean(p.OTPVerified || p.otpVerified)).length} Boarded)`
                              : "Verify Boarding OTP"}
                          </span>
                        </Button>

                        <Link to="/driver/messages" search={{ ride: ride._id }}>
                          <Button
                            variant="outline"
                            size="sm"
                            className="min-h-[44px] h-11 px-3 rounded-xl text-xs font-semibold gap-1"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-primary" />
                            Chat
                          </Button>
                        </Link>

                        {SOS_ENABLED ? (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={handleSOS}
                            disabled={busy}
                            className="min-h-[44px] h-11 px-3 rounded-xl text-xs font-bold gap-1"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            SOS
                          </Button>
                        ) : (
                          <EmergencyCallButton className="min-h-[44px] h-11 px-3" />
                        )}
                      </div>

                      {/* Inline Boarding Manifest Drawer */}
                      {showManifestDrawer && (
                        <div className="pt-2 border-t border-border/60 animate-in fade-in-0 duration-200">
                          <div className="mb-2">
                            <h4 className="text-xs font-bold text-foreground">
                              Passenger Boarding Verification
                            </h4>
                            <p className="text-[11px] text-muted-foreground">
                              Enter student 6-digit OTP code to verify boarding.
                            </p>
                          </div>
                          <PassengerManifest rideId={ride._id} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. MANIFEST & DETAILS VIEW */}
                {viewMode === "manifest" && (
                  <div className="space-y-4">
                    {/* Active Ride Overview Card */}
                    <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-sm space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge className="bg-emerald-soft text-primary border-primary/30 font-bold uppercase text-xs">
                          {ride.rideStatus}
                        </Badge>
                        <div className="text-xs text-muted-foreground">
                          <Clock className="inline mr-1 h-3.5 w-3.5 text-primary" />
                          Departure:{" "}
                          {new Date(ride.departureTime).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-foreground">
                          {ride.source.address} → {ride.destination.address}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ride.bookedSeats} passenger(s) booked ·{" "}
                          {ride.availableSeats - ride.bookedSeats} seats remaining ·{" "}
                          <span className="text-emerald-600 font-semibold">
                            Free Campus Carpool (₹0)
                          </span>
                        </p>
                      </div>

                      {/* Action Bar */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60">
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

                        {isOngoing && (
                          <>
                            <Button
                              onClick={sharing ? endSharing : startSharing}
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

                        <div className="flex gap-2 sm:col-span-2">
                          <Link
                            to="/driver/messages"
                            search={{ ride: ride._id }}
                            className="flex-1"
                          >
                            <Button
                              variant="outline"
                              className="w-full h-11 rounded-2xl text-xs font-semibold gap-1.5"
                            >
                              <MessageSquare className="h-4 w-4 text-primary" /> Chat
                            </Button>
                          </Link>
                          {SOS_ENABLED ? (
                            <Button
                              variant="destructive"
                              onClick={handleSOS}
                              disabled={busy}
                              className="flex-1 h-11 rounded-2xl text-xs font-bold gap-1.5"
                            >
                              <ShieldAlert className="h-4 w-4" /> Driver SOS
                            </Button>
                          ) : (
                            <EmergencyCallButton className="flex-1 h-11 rounded-2xl" />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Full Passenger Manifest */}
                    <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-sm">
                      <div className="mb-4">
                        <h3 className="font-bold text-base text-foreground">
                          Passenger Manifest & Boarding Check
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Verify each student's 6-digit boarding code before departure to record
                          their verified presence.
                        </p>
                      </div>
                      <PassengerManifest rideId={ride._id} />
                    </div>
                  </div>
                )}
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
              {(() => {
                const active = passengersList.filter(
                  (p) => p.bookingStatus === "confirmed" || p.bookingStatus === "ongoing",
                );
                const boarded = active.filter((p) => p.OTPVerified || p.otpVerified).length;
                const waiting = active.length - boarded;
                return waiting > 0
                  ? `${boarded} of ${active.length} passenger(s) verified on board. Only verified passengers earn Green Points and carbon savings; the other ${waiting} will be marked as not boarded. This also closes the ride chat.`
                  : "Verified passengers earn Green Points and carbon savings, and the ride chat closes.";
              })()}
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
