import {LivePassengerTracking} from '@/components/ride/LivePassengerTracking';
import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SmartRouteMap } from "@/components/ride/SmartRouteMap";
import { GeoMap } from "@/components/map/GeoMap";
import { SkeletonMap } from "@/components/realtime/Skeletons";
import {
  Phone, Share2, ShieldAlert, Clock, Gauge, Route as RouteIcon,
  MessageSquare, Star, Car, CheckCircle2, Copy, Radio, Compass, AlertTriangle, Loader2
} from "lucide-react";
import { RIDES } from "@/lib/greenride-data";
import { toast } from "sonner";
import { getRideTracking, RideTrackingStatus } from "@/lib/api/tracking";
import { triggerEmergencySOS, SOSIncident } from "@/lib/api/sos";
import { getRoadRoute } from "@/lib/api/geo";

export const Route = createFileRoute("/student/_app/track/$id")({
  component: TrackPage,
});

function TrackPage() {
  const { id } = useParams({ from: "/student/_app/track/$id" });
  const ride = RIDES.find((r) => r.id === id) ?? RIDES[0];

  const [loaded, setLoaded] = useState(false);
  const [tracking, setTracking] = useState<RideTrackingStatus | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Live road routing state (Geoapify)
  const [routePolyline, setRoutePolyline] = useState<[number, number][]>([]);
  const [remainingDistanceKm, setRemainingDistanceKm] = useState<number | null>(null);
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null);
  const [routeCalculating, setRouteCalculating] = useState(false);
  const lastRouteCalcRef = useRef<{ time: number; lat: number; lng: number } | null>(null);

  function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  const fetchTracking = useCallback(async () => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      setLoaded(true);
      return;
    }
    try {
      const data = await getRideTracking(id);
      setTracking(data);
      setTrackingError(null);

      // Stop polling when ride reaches terminal state
      if (!data.trackingActive && ["completed", "cancelled", "expired"].includes(data.rideStatus)) {
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      }
    } catch (err: any) {
      setTrackingError(err?.message || "Unable to fetch live tracking");
      if (err?.statusCode === 401 || err?.statusCode === 403) {
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      }
    } finally {
      setLoaded(true);
    }
  }, [id]);

  useEffect(() => {
    fetchTracking();
    // Controlled polling: 4000ms
    pollTimerRef.current = setInterval(fetchTracking, 4000);

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [fetchTracking]);

  // Periodic quota-protected road route & ETA recalculation (approx every 30s or on >200m movement)
  useEffect(() => {
    // If ride is terminal or cancelled/expired, stop routing
    if (tracking?.rideStatus && ["completed", "cancelled", "expired"].includes(tracking.rideStatus)) {
      if (tracking.rideStatus === "completed") {
        setRemainingDistanceKm(0);
        setEtaMinutes(0);
      }
      return;
    }

    const dLat = tracking?.route?.destination?.location?.coordinates?.[1] || 22.9961;
    const dLng = tracking?.route?.destination?.location?.coordinates?.[0] || 72.4862;

    // Origin is live driver coordinates if active, otherwise source coordinates
    const curLat = tracking?.location?.latitude || tracking?.route?.source?.location?.coordinates?.[1] || 23.0373;
    const curLng = tracking?.location?.longitude || tracking?.route?.source?.location?.coordinates?.[0] || 72.5074;

    const now = Date.now();
    const last = lastRouteCalcRef.current;

    // Quota Protection Policy:
    // Update road route:
    // 1. On initial load
    // 2. >= 30 seconds since last route calculation
    // 3. Driver moved >= 200 meters from last calculation point
    const shouldRecalc =
      !last ||
      now - last.time >= 30000 ||
      haversineMeters(curLat, curLng, last.lat, last.lng) >= 200;

    if (shouldRecalc) {
      lastRouteCalcRef.current = { time: now, lat: curLat, lng: curLng };
      setRouteCalculating(true);
      getRoadRoute(curLat, curLng, dLat, dLng)
        .then((data) => {
          if (data) {
            setRoutePolyline(data.geometry.coordinates);
            setRemainingDistanceKm(data.distanceKm);
            setEtaMinutes(data.durationMinutes);
          }
        })
        .catch((err) => {
          console.warn("Live route update error:", err);
        })
        .finally(() => {
          setRouteCalculating(false);
        });
    }
  }, [tracking?.location?.latitude, tracking?.location?.longitude, tracking?.rideStatus]);

  const sourceAddress = tracking?.route?.source?.address || ride.from;
  const destinationAddress = tracking?.route?.destination?.address || ride.to;
  const driverName = tracking?.driver?.fullName || ride.driver;
  const driverPhone = tracking?.driver?.phone;
  const driverInitials = driverName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const progress = tracking?.rideStatus === "completed" ? 1.0 : (tracking?.location ? 0.45 : 0.1);
  const speed = tracking?.location?.speed !== undefined ? tracking.location.speed : 0;

  const share = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator?.clipboard) navigator.clipboard.writeText(url);
    toast.success("Ride link copied", { description: "Share it with someone you trust." });
  };

  const call = () => {
    if (driverPhone) {
      window.location.href = `tel:${driverPhone}`;
    } else {
      toast("Calling driver…", { description: `${driverName} · secure line` });
    }
  };

  const [isSubmittingSOS, setIsSubmittingSOS] = useState(false);
  const [sosIncident, setSosIncident] = useState<SOSIncident | null>(null);

  const handleSOS = async () => {
    if (isSubmittingSOS) return;

    const token = typeof window !== "undefined"
      ? localStorage.getItem("token") || localStorage.getItem("accessToken")
      : null;
    if (!token) {
      toast.error("Authentication required", {
        description: "Please log in to trigger an emergency SOS alert.",
      });
      return;
    }

    try {
      setIsSubmittingSOS(true);
      toast.info("Transmitting emergency alert…", {
        description: "Acquiring GPS snapshot and contacting campus dispatch.",
      });

      const result = await triggerEmergencySOS(id, {
        emergencyType: "other",
        message: "Emergency triggered from Live Tracking screen",
      });

      setSosIncident(result.incident);
      if (result.isDuplicate) {
        toast.warning("Active Emergency Alert", {
          description: `An alert is already active for this ride. Ref: #${result.incident?._id ? result.incident._id.slice(-6).toUpperCase() : "ACTIVE"}`,
        });
      } else {
        toast.success("EMERGENCY SOS TRANSMITTED", {
          description: `Campus security & emergency contacts alerted. Ref: #${result.incident?._id ? result.incident._id.slice(-6).toUpperCase() : "NEW"}`,
          duration: 8000,
        });
      }
    } catch (err: any) {
      toast.error("SOS Alert Failed", {
        description: err?.message || "Failed to transmit emergency SOS. Please contact campus security directly.",
      });
    } finally {
      setIsSubmittingSOS(false);
    }
  };

  const sourceCoords = tracking?.route?.source?.location?.coordinates
    ? {
        lat: tracking.route.source.location.coordinates[1],
        lng: tracking.route.source.location.coordinates[0],
        label: sourceAddress,
      }
    : { lat: 23.0373, lng: 72.5074, label: sourceAddress };

  const destCoords = tracking?.route?.destination?.location?.coordinates
    ? {
        lat: tracking.route.destination.location.coordinates[1],
        lng: tracking.route.destination.location.coordinates[0],
        label: destinationAddress,
      }
    : { lat: 22.9961, lng: 72.4862, label: destinationAddress };

  const driverCoords = tracking?.location
    ? {
        lat: tracking.location.latitude,
        lng: tracking.location.longitude,
        label: `${driverName} (Driver)`,
      }
    : undefined;

  return (
    <SectionPage
      title="Live Tracking"
      subtitle={`Ride #${id.slice(-6).toUpperCase()} · en route to ${destinationAddress}`}
      action={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => fetchTracking()}>
            Refresh GPS
          </Button>
          <Link to="/student/bookings">
            <Button variant="outline" size="sm">My Bookings</Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <div className="relative">
            {!loaded ? (
              <div className="h-[420px]"><SkeletonMap /></div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="h-[420px]"
              >
                <GeoMap
                  source={sourceCoords}
                  destination={destCoords}
                  driverLocation={driverCoords}
                  routeCoordinates={routePolyline}
                  className="h-full rounded-3xl"
                />
              </motion.div>
            )}

            {/* Floating live badge */}
            <div className="pointer-events-none absolute right-4 bottom-4 flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold shadow-elegant backdrop-blur dark:bg-slate-900/90">
              {tracking?.trackingActive && !tracking?.isStale ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400">LIVE GPS</span>
                </>
              ) : tracking?.trackingActive && tracking?.isStale ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                  <span className="text-amber-700 dark:text-amber-400">UPDATING…</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  <span className="text-muted-foreground">{tracking?.rideStatus?.toUpperCase() || "INACTIVE"}</span>
                </>
              )}
            </div>
          </div>

          {/* Tracking Error Notice if any */}
          {trackingError && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              <span>{trackingError}</span>
            </div>
          )}

          {/* Real GPS Coordinate Ribbon */}
          {tracking?.location && (
            <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/30 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Compass className="h-3.5 w-3.5 text-primary" />
                <span className="font-semibold">Driver Position:</span>
                <span className="font-mono text-muted-foreground">
                  {tracking.location.latitude.toFixed(5)}, {tracking.location.longitude.toFixed(5)}
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                {tracking.secondsSinceUpdate !== undefined
                  ? `Updated ${tracking.secondsSinceUpdate}s ago`
                  : "Live tracking active"}
              </span>
            </div>
          )}

          {/* Live Road Status & ETA Information Panel (Stage 14) */}
          <div className="rounded-3xl border border-border/70 bg-card p-4 sm:p-5 shadow-elegant space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Live Road Status
                </span>
                {tracking?.trackingActive && !tracking?.isStale ? (
                  <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 flex items-center gap-1 font-semibold">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    LIVE
                  </Badge>
                ) : tracking?.trackingActive && tracking?.isStale ? (
                  <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 font-semibold">
                    UPDATING…
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground font-semibold">
                    {tracking?.rideStatus?.toUpperCase() || "INACTIVE"}
                  </Badge>
                )}
              </div>
              {routeCalculating && (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground animate-pulse">
                  <Loader2 className="h-3 w-3 animate-spin text-primary" /> Updating road route…
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-2xl border border-border/50 bg-secondary/30 p-3">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase">Remaining</span>
                <p className="text-sm sm:text-base font-bold text-foreground mt-0.5">
                  {remainingDistanceKm !== null ? `${remainingDistanceKm} km` : "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-border/50 bg-secondary/30 p-3">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase">ETA</span>
                <p className="text-sm sm:text-base font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                  {etaMinutes !== null ? `${etaMinutes} min` : "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-border/50 bg-secondary/30 p-3">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase">Last Updated</span>
                <p className="text-sm sm:text-base font-bold text-foreground mt-0.5">
                  {tracking?.secondsSinceUpdate !== undefined ? `${tracking.secondsSinceUpdate}s ago` : "Waiting"}
                </p>
              </div>
              <div className="rounded-2xl border border-border/50 bg-secondary/30 p-3">
                <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase">Destination</span>
                <p className="text-xs font-semibold text-foreground truncate mt-1" title={destinationAddress}>
                  {destinationAddress}
                </p>
              </div>
            </div>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Metric
              icon={Radio}
              label="Live Status"
              value={tracking?.trackingActive ? (tracking.isStale ? "Stale" : "Tracking") : (tracking?.rideStatus?.toUpperCase() || "Inactive")}
              tone="brand"
            />
            <Metric
              icon={Clock}
              label="Freshness"
              value={tracking?.secondsSinceUpdate !== undefined ? `${tracking.secondsSinceUpdate}s ago` : "Waiting"}
            />
            <Metric
              icon={Gauge}
              label="Speed"
              value={speed > 0 ? `${speed} km/h` : "—"}
            />
            <Metric
              icon={Compass}
              label="Accuracy"
              value={tracking?.location?.accuracyMeters !== undefined ? `±${Math.round(tracking.location.accuracyMeters)}m` : "Good"}
            />
          </div>

          {/* Progress bar */}
          <div className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{sourceAddress}</span>
              <span>{destinationAddress}</span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-secondary">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-brand-gradient"
                animate={{ width: `${progress * 100}%` }}
                transition={{ ease: "easeOut", duration: 0.8 }}
              />
              <motion.div
                animate={{ left: `calc(${progress * 100}% - 8px)` }}
                transition={{ ease: "easeOut", duration: 0.8 }}
                className="absolute top-1/2 grid h-4 w-4 -translate-y-1/2 place-items-center rounded-full bg-white shadow-glow"
              >
                <Car className="h-2.5 w-2.5 text-primary" />
              </motion.div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] uppercase tracking-widest text-muted-foreground">
              <span>Picked up</span>
              <span>En route</span>
              <span>Arriving</span>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
          >
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white shadow-glow">
                {driverInitials}
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold">{driverName}</div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> 4.9
                  <span>·</span> Verified Campus EV/Vehicle
                </div>
              </div>
              <Badge className="bg-emerald-soft text-primary">
                {tracking?.trackingActive ? "On the way" : (tracking?.rideStatus?.toUpperCase() || "Scheduled")}
              </Badge>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <Button onClick={call} variant="outline" className="rounded-2xl">
                <Phone className="mr-2 h-4 w-4" /> Call
              </Button>
              <Link to="/student/messages" className="col-span-1">
                <Button variant="outline" className="w-full rounded-2xl">
                  <MessageSquare className="mr-2 h-4 w-4" /> Chat
                </Button>
              </Link>
              <Button onClick={share} className="rounded-2xl bg-brand-gradient text-brand-foreground">
                <Share2 className="mr-2 h-4 w-4" /> Share
              </Button>
            </div>
          </motion.div>

          {/* Share ride card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
          >
            <div className="text-sm font-semibold">Share your ride</div>
            <div className="mt-1 text-xs text-muted-foreground">Trusted contacts get a live link & auto SOS if you go off-route.</div>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-secondary/60 p-2">
              <div className="flex-1 truncate px-2 text-xs text-muted-foreground">greenride.ai/t/{id.slice(-6).toUpperCase()}</div>
              <Button size="sm" variant="ghost" onClick={share}><Copy className="h-4 w-4" /></Button>
            </div>
          </motion.div>

          {/* SOS Incident Banner if active */}
          {sosIncident && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-3xl border border-destructive/60 bg-destructive/15 p-4 text-xs shadow-elegant space-y-2"
            >
              <div className="flex items-center justify-between font-bold text-destructive">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 animate-pulse" />
                  <span>EMERGENCY DISPATCH ACTIVE</span>
                </div>
                <Badge variant="destructive" className="uppercase font-mono text-[10px]">
                  {sosIncident.emergencyStatus || "TRIGGERED"}
                </Badge>
              </div>
              <p className="text-muted-foreground">
                Incident Ref: <span className="font-mono text-foreground font-semibold">#{sosIncident._id ? sosIncident._id.slice(-6).toUpperCase() : "ACTIVE"}</span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                Campus security, safety admins, and emergency contacts have been notified with your ride details.
              </p>
            </motion.div>
          )}

          {/* SOS */}
          <motion.button
            whileTap={{ scale: isSubmittingSOS ? 1 : 0.97 }}
            onClick={handleSOS}
            disabled={isSubmittingSOS}
            className={`group relative w-full overflow-hidden rounded-3xl border border-destructive/40 bg-gradient-to-br from-red-500 to-rose-600 p-5 text-left text-white shadow-[0_20px_60px_-20px_rgba(239,68,68,0.6)] ${
              isSubmittingSOS ? "opacity-75 cursor-not-allowed" : ""
            }`}
          >
            <motion.span
              animate={{ opacity: [0.25, 0.6, 0.25] }}
              transition={{ duration: 1.6, repeat: Infinity }}
              className="pointer-events-none absolute inset-0 bg-white/10"
            />
            <div className="relative flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-white/20">
                {isSubmittingSOS ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ShieldAlert className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="text-sm font-bold">
                  {isSubmittingSOS ? "Transmitting SOS…" : "Emergency SOS"}
                </div>
                <div className="text-xs text-white/80">
                  {isSubmittingSOS
                    ? "Acquiring GPS & alerting authorities…"
                    : "Tap to notify security, police & contacts."}
                </div>
              </div>
            </div>
          </motion.button>

          {/* Timeline mini */}
          <AnimatePresence>
            <motion.div
              key="timeline"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
            >
              <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Ride progress</div>
              <ol className="mt-3 space-y-3 text-sm">
                {[
                  { label: "Ride accepted", done: true },
                  { label: "Driver arriving", done: progress > 0.05 },
                  { label: "On the way", done: progress > 0.2 },
                  { label: "Arriving soon", done: progress > 0.8 },
                  { label: "Completed", done: progress >= 0.98 },
                ].map((s, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <motion.span
                      animate={{ scale: s.done ? [1, 1.2, 1] : 1 }}
                      transition={{ duration: 0.5 }}
                      className={`grid h-6 w-6 place-items-center rounded-full ${s.done ? "bg-brand-gradient text-white" : "bg-secondary text-muted-foreground"}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </motion.span>
                    <span className={s.done ? "font-medium" : "text-muted-foreground"}>{s.label}</span>
                  </li>
                ))}
              </ol>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </SectionPage>
  );
}

function Metric({ icon: Icon, label, value, tone }: { icon: any; label: string; value: string; tone?: "brand" }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`rounded-3xl border border-border/60 p-4 shadow-elegant ${tone === "brand" ? "bg-brand-gradient text-brand-foreground" : "bg-card"}`}
    >
      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest opacity-80">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <motion.div
        key={value}
        initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
        className="mt-1 text-2xl font-bold"
      >
        {value}
      </motion.div>
    </motion.div>
  );
}
