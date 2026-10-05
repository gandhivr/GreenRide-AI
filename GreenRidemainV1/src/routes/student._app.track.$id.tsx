import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LiveRideMap } from "@/components/map/LiveRideMap";
import { RideStatusTimeline } from "@/components/ride/RideStatusTimeline";
import {
  Phone, Share2, ShieldAlert, Clock, Route as RouteIcon,
  MessageSquare, Star, Car, CheckCircle2, Copy, Radio, Compass,
  AlertTriangle, Navigation, ArrowLeft, RefreshCw, XCircle, KeyRound, ChevronUp, ChevronDown
} from "lucide-react";
import { toast } from "sonner";
import { getRideTracking, type RideTrackingStatus } from "@/lib/api/tracking";
import { getBoardingCredential, cancelBooking, submitRideRating } from "@/lib/api/boarding";
import { triggerEmergencySOS, type SOSIncident } from "@/lib/api/sos";
import { getRoadRoute } from "@/lib/api/geo";
import { apiRequest } from "@/lib/ride-api";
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

export const Route = createFileRoute("/student/_app/track/$id")({
  component: TrackPage,
});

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

function TrackPage() {
  const { id } = useParams({ from: "/student/_app/track/$id" });

  const [loaded, setLoaded] = useState(false);
  const [tracking, setTracking] = useState<RideTrackingStatus | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Road route and ETA (Geoapify)
  const [routePolyline, setRoutePolyline] = useState<[number, number][]>([]);
  const [remainingDistanceKm, setRemainingDistanceKm] = useState<number | null>(null);
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null);
  const [routeCalculating, setRouteCalculating] = useState(false);
  const lastRouteCalcRef = useRef<{ time: number; lat: number; lng: number } | null>(null);

  // Passenger's own location (permission-gated)
  const [passengerGps, setPassengerGps] = useState<{ latitude: number; longitude: number; accuracyMeters?: number } | null>(null);

  // Boarding OTP
  const [boardingOtp, setBoardingOtp] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [associatedBookingId, setAssociatedBookingId] = useState<string | null>(null);

  // Bottom Sheet expansion on mobile (collapsed, half, expanded)
  const [sheetExpanded, setSheetExpanded] = useState(false);

  // Cancellation modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  // SOS state
  const [isSubmittingSOS, setIsSubmittingSOS] = useState(false);
  const [sosIncident, setSosIncident] = useState<SOSIncident | null>(null);

  // Rating modal
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [ratingDone, setRatingDone] = useState(false);

  // 1. Fetch Passenger GPS with permission
  useEffect(() => {
    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setPassengerGps({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
          });
        },
        () => {
          // Graceful fallback: passenger location remains optional
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  }, []);

  // 2. Fetch Live Tracking Data
  const fetchTracking = useCallback(async () => {
    const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
    if (!token) {
      setLoaded(true);
      return;
    }
    try {
      const data = await getRideTracking(id);
      setTracking(data);
      setTrackingError(null);

      // If ride is terminal, stop polling
      if (!data.trackingActive && ["completed", "cancelled", "expired"].includes(data.rideStatus)) {
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      }
    } catch (err: any) {
      setTrackingError(err?.message || "Unable to fetch live tracking telemetry");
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
    pollTimerRef.current = setInterval(fetchTracking, 4000);

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [fetchTracking]);

  // 3. Find booking for Boarding OTP
  useEffect(() => {
    async function loadBooking() {
      try {
        const bookingsRes = await apiRequest<any>("/bookings/my");
        const list = Array.isArray(bookingsRes) ? bookingsRes : bookingsRes?.bookings || [];
        const match = list.find((b: any) => {
          const rId = b.rideId?._id || b.rideId;
          return rId === id && ["pending", "confirmed", "ongoing", "completed"].includes(b.bookingStatus);
        });

        if (match) {
          setAssociatedBookingId(match._id);
          // If confirmed and no OTP yet, fetch OTP credential
          if (["confirmed", "ongoing"].includes(match.bookingStatus)) {
            setOtpLoading(true);
            try {
              const cred = await getBoardingCredential(match._id);
              if (cred?.otp) setBoardingOtp(cred.otp);
            } catch {
              // OTP endpoint might already be verified
            } finally {
              setOtpLoading(false);
            }
          }
        }
      } catch {
        // Safe
      }
    }
    loadBooking();
  }, [id, tracking?.rideStatus]);

  // 4. Periodic Quota-Protected Road Routing (every 30s or >200m movement)
  useEffect(() => {
    if (tracking?.rideStatus && ["completed", "cancelled", "expired"].includes(tracking.rideStatus)) {
      if (tracking.rideStatus === "completed") {
        setRemainingDistanceKm(0);
        setEtaMinutes(0);
      }
      return;
    }

    const dLat = tracking?.route?.destination?.location?.coordinates?.[1] || 22.9961;
    const dLng = tracking?.route?.destination?.location?.coordinates?.[0] || 72.4862;

    const curLat = tracking?.location?.latitude || tracking?.route?.source?.location?.coordinates?.[1] || 23.0373;
    const curLng = tracking?.location?.longitude || tracking?.route?.source?.location?.coordinates?.[0] || 72.5074;

    const now = Date.now();
    const last = lastRouteCalcRef.current;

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

  // Handlers
  const handleCopyLink = () => {
    if (typeof window !== "undefined" && navigator?.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Ride tracking link copied", { description: "Share with family or emergency contacts." });
    }
  };

  const handleCallDriver = () => {
    const phone = tracking?.driver?.phone;
    if (phone) {
      window.location.href = `tel:${phone}`;
    } else {
      toast("Calling driver…", { description: `${tracking?.driver?.fullName || "Driver"} · secure campus line` });
    }
  };

  const handleSOS = async () => {
    if (isSubmittingSOS) return;
    try {
      setIsSubmittingSOS(true);
      toast.info("Transmitting emergency alert…", {
        description: "Acquiring GPS snapshot and contacting campus security dispatch.",
      });

      const result = await triggerEmergencySOS(id, {
        emergencyType: "other",
        message: "Emergency SOS triggered from Live Tracking screen",
      });

      setSosIncident(result.incident);
      if (result.isDuplicate) {
        toast.warning("Active Emergency Alert", {
          description: `An alert is already active for this ride. Ref: #${result.incident?._id ? result.incident._id.slice(-6).toUpperCase() : "ACTIVE"}`,
        });
      } else {
        toast.success("EMERGENCY SOS TRANSMITTED", {
          description: `Campus security & emergency dispatch notified. Ref: #${result.incident?._id ? result.incident._id.slice(-6).toUpperCase() : "NEW"}`,
          duration: 8000,
        });
      }
    } catch (err: any) {
      toast.error("SOS Alert Failed", {
        description: err?.message || "Failed to transmit emergency SOS. Contact campus security directly.",
      });
    } finally {
      setIsSubmittingSOS(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!associatedBookingId || isCancelling) return;
    setIsCancelling(true);
    try {
      await cancelBooking(associatedBookingId, "Cancelled by passenger from live tracking");
      toast.success("Booking cancelled successfully", { description: "Seats restored to campus pool." });
      setShowCancelModal(false);
      fetchTracking();
    } catch (err: any) {
      toast.error("Cancellation failed", { description: err?.message || "Unable to cancel booking." });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleSubmitRating = async () => {
    if (!associatedBookingId || isSubmittingRating) return;
    setIsSubmittingRating(true);
    try {
      await submitRideRating(associatedBookingId, ratingStars, ratingComment);
      toast.success("Thank you for your rating!", { description: "Your feedback helps keep campus rides safe." });
      setRatingDone(true);
    } catch (err: any) {
      toast.error("Rating submission error", { description: err?.message || "Could not submit rating." });
    } finally {
      setIsSubmittingRating(false);
    }
  };

  // Coordinates formatting
  const sourceCoords = tracking?.route?.source?.location?.coordinates
    ? {
        lat: tracking.route.source.location.coordinates[1],
        lng: tracking.route.source.location.coordinates[0],
        label: tracking.route.source.address,
      }
    : { lat: 23.0373, lng: 72.5074, label: "Pickup Point" };

  const destCoords = tracking?.route?.destination?.location?.coordinates
    ? {
        lat: tracking.route.destination.location.coordinates[1],
        lng: tracking.route.destination.location.coordinates[0],
        label: tracking.route.destination.address,
      }
    : { lat: 22.9961, lng: 72.4862, label: "Destination" };

  const driverCoords = tracking?.location
    ? {
        latitude: tracking.location.latitude,
        longitude: tracking.location.longitude,
        speed: tracking.location.speed,
        heading: tracking.location.heading,
        label: tracking.driver?.fullName || "Driver",
      }
    : null;

  const currentStatus = tracking?.rideStatus || "scheduled";
  const isOngoing = currentStatus === "ongoing" || currentStatus === "in_progress";
  const isCompleted = currentStatus === "completed";
  const isCancelled = currentStatus === "cancelled";
  const isConfirmed = currentStatus === "confirmed" || currentStatus === "accepted";
  const isPending = currentStatus === "pending" || currentStatus === "requested";

  return (
    <div className="relative flex flex-col h-[calc(100dvh-4rem)] md:h-[calc(100vh-4rem)] w-full overflow-hidden bg-background">
      {/* Top Floating App Bar */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
        <Link to="/student/bookings" className="pointer-events-auto">
          <Button
            size="icon"
            variant="outline"
            className="h-10 w-10 rounded-full bg-background/90 backdrop-blur-md shadow-md border-border/80"
            aria-label="Back to bookings"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>

        <div className="pointer-events-auto flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={handleCopyLink}
            className="h-9 rounded-full bg-background/90 backdrop-blur-md text-xs font-semibold shadow-md border-border/80 flex items-center gap-1.5 px-3"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </Button>
          <Button
            size="sm"
            onClick={() => fetchTracking()}
            variant="outline"
            className="h-9 w-9 p-0 rounded-full bg-background/90 backdrop-blur-md shadow-md border-border/80"
            aria-label="Refresh telemetry"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Main Base Layer: Live Map */}
      <div className="flex-1 w-full relative z-0">
        <LiveRideMap
          source={sourceCoords}
          destination={destCoords}
          driverLocation={driverCoords}
          passengerLocation={passengerGps}
          routeCoordinates={routePolyline}
          isStale={tracking?.isStale}
          secondsSinceUpdate={tracking?.secondsSinceUpdate}
          trackingActive={tracking?.trackingActive}
          bottomOffsetPx={sheetExpanded ? 420 : 250}
          className="h-full w-full"
        />
      </div>

      {/* Flagship Mobile Bottom Sheet / Persistent Ride Overlay */}
      <div className="relative z-20 w-full max-w-2xl mx-auto px-3 pb-3 -mt-6">
        <div className="rounded-3xl border border-border/80 bg-card/95 backdrop-blur-xl shadow-2xl overflow-hidden transition-all duration-300">
          {/* Drag Handle / Tap to Expand Header */}
          <div
            onClick={() => setSheetExpanded(!sheetExpanded)}
            className="flex flex-col items-center justify-center pt-2 pb-1 cursor-pointer select-none border-b border-border/40 hover:bg-muted/30 transition-colors"
          >
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mb-1" />
            <div className="flex items-center justify-between w-full px-5 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground uppercase tracking-wider text-[11px]">
                Ride #{id.slice(-6).toUpperCase()}
              </span>
              <div className="flex items-center gap-1 text-[11px]">
                <span>{sheetExpanded ? "Collapse sheet" : "Ride details"}</span>
                {sheetExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Status Timeline */}
            <RideStatusTimeline currentStatus={currentStatus} />

            {/* Error banner if any */}
            {trackingError && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                <span>{trackingError}</span>
              </div>
            )}

            {/* 1. STATE: PENDING / WAITING FOR DRIVER */}
            {isPending && (
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 text-center space-y-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
                  <Clock className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-foreground">Waiting for Driver Confirmation</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Your request was received by {tracking?.driver?.fullName || "the driver"}. Seats will be reserved once accepted.
                  </p>
                </div>
                {associatedBookingId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowCancelModal(true)}
                    className="text-xs text-destructive hover:bg-destructive/10 border-destructive/30"
                  >
                    Cancel Request
                  </Button>
                )}
              </div>
            )}

            {/* 2. STATE: CONFIRMED / BOARDING OTP CARD */}
            {isConfirmed && (
              <div className="rounded-2xl border border-primary/30 bg-emerald-soft/40 p-4 space-y-3 text-center">
                <div className="flex items-center justify-between">
                  <Badge className="bg-emerald-600 text-white font-bold text-[10px]">
                    READY FOR BOARDING
                  </Badge>
                  <span className="text-xs text-muted-foreground">Show code to driver</span>
                </div>

                <div className="py-2">
                  <div className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wider">
                    Your Boarding Code
                  </div>
                  {otpLoading ? (
                    <div className="text-2xl font-mono font-bold tracking-widest text-muted-foreground animate-pulse">
                      ••••••
                    </div>
                  ) : boardingOtp ? (
                    <div className="flex items-center justify-center gap-2 text-3xl sm:text-4xl font-mono font-extrabold tracking-widest text-primary drop-shadow-sm">
                      {boardingOtp.split("").map((digit, i) => (
                        <span key={i} className="inline-block bg-background border border-primary/20 rounded-xl px-2.5 py-1 shadow-xs">
                          {digit}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm font-semibold text-primary">
                      Ready at pickup point
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground">
                  The driver will verify this code to start your trip. Keep it ready!
                </p>
              </div>
            )}

            {/* 3. STATE: ONGOING COMMUTE — LIVE ETA & TELEMETRY */}
            {isOngoing && (
              <div className="flex items-center justify-between rounded-2xl bg-secondary/40 border border-border/60 p-3.5">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Navigation className="h-3.5 w-3.5 text-primary" /> Remaining Distance
                  </div>
                  <div className="text-xl font-black text-foreground">
                    {remainingDistanceKm !== null ? `${remainingDistanceKm.toFixed(1)} km` : "Tracking active"}
                  </div>
                </div>

                <div className="text-right space-y-0.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-end gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-emerald-600" /> Estimated Time
                  </div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                    {etaMinutes !== null ? `~${Math.round(etaMinutes)} mins` : "Calculating…"}
                  </div>
                </div>
              </div>
            )}

            {/* 4. STATE: COMPLETED SUMMARY & RATING */}
            {isCompleted && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                  <CheckCircle2 className="h-5 w-5" /> Ride Completed Successfully!
                </div>
                <p className="text-xs text-muted-foreground">
                  Your eco-friendly commute has finished. Green Points and carbon savings have been credited to your campus account.
                </p>

                {!ratingDone ? (
                  <div className="pt-2 border-t border-emerald-500/20 space-y-2.5">
                    <div className="text-xs font-semibold">Rate your driver:</div>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingStars(star)}
                          className="p-1 text-amber-400 hover:scale-110 transition-transform"
                          aria-label={`${star} star`}
                        >
                          <Star className={`h-6 w-6 ${star <= ratingStars ? "fill-amber-400" : "text-muted-foreground"}`} />
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      placeholder="Add an optional review comment…"
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs"
                    />
                    <Button
                      size="sm"
                      onClick={handleSubmitRating}
                      disabled={isSubmittingRating}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold"
                    >
                      {isSubmittingRating ? "Submitting…" : "Submit Review & Finish"}
                    </Button>
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-emerald-600 flex items-center gap-1.5 pt-1">
                    <CheckCircle2 className="h-4 w-4" /> Thank you for rating this commute!
                  </div>
                )}
              </div>
            )}

            {/* Driver Card & Route Preview */}
            <div className="flex items-center justify-between border-t border-border/60 pt-3">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white uppercase shadow-sm">
                  {tracking?.driver?.fullName ? tracking.driver.fullName.slice(0, 2) : "DR"}
                </div>
                <div>
                  <div className="font-bold text-sm text-foreground">
                    {tracking?.driver?.fullName || "Campus Driver"}
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                    To: {tracking?.route?.destination?.address || "Destination"}
                  </div>
                </div>
              </div>

              {/* Call driver */}
              <Button
                size="sm"
                variant="outline"
                onClick={handleCallDriver}
                className="rounded-full h-9 px-3 gap-1.5 text-xs font-semibold border-border/80"
              >
                <Phone className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Call</span>
              </Button>
            </div>

            {/* Action Bar: Chat & SOS */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Link to="/student/messages" className="w-full">
                <Button
                  variant="outline"
                  className="w-full h-11 rounded-2xl font-semibold text-xs border-border/80 flex items-center justify-center gap-2"
                >
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Ride Chat
                </Button>
              </Link>

              <Button
                variant="destructive"
                onClick={handleSOS}
                disabled={isSubmittingSOS}
                className="w-full h-11 rounded-2xl font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center gap-2 shadow-sm"
              >
                <ShieldAlert className="h-4 w-4" />
                {isSubmittingSOS ? "Transmitting…" : "Emergency SOS"}
              </Button>
            </div>

            {/* Expandable Details (when user expands sheet) */}
            {sheetExpanded && (
              <div className="pt-3 border-t border-border/60 space-y-3 text-xs text-muted-foreground animate-in fade-in duration-200">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="font-semibold text-foreground">Pickup:</span>
                    <p className="truncate">{tracking?.route?.source?.address || "Pickup Point"}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-foreground">Destination:</span>
                    <p className="truncate">{tracking?.route?.destination?.address || "Destination"}</p>
                  </div>
                </div>
                {tracking?.location && (
                  <div className="flex items-center justify-between text-[11px] bg-secondary/30 rounded-xl p-2">
                    <span>GPS: {tracking.location.latitude.toFixed(5)}, {tracking.location.longitude.toFixed(5)}</span>
                    <span>Speed: {Math.round(tracking.location.speed || 0)} km/h</span>
                  </div>
                )}
                {isConfirmed && associatedBookingId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCancelModal(true)}
                    className="w-full text-xs text-destructive hover:bg-destructive/10"
                  >
                    Cancel Booking
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cancellation Confirmation Dialog */}
      <AlertDialog open={showCancelModal} onOpenChange={setShowCancelModal}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this ride booking?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel? Your reserved seat will be restored to the campus pool for other students.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Keep Booking</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleCancelBooking();
              }}
              disabled={isCancelling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCancelling ? "Cancelling…" : "Yes, Cancel Booking"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
