import { createFileRoute, useParams, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { io, Socket } from "socket.io-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LiveRideMap } from "@/components/map/LiveRideMap";
import { RideStatusTimeline } from "@/components/ride/RideStatusTimeline";
import {
  Phone,
  Share2,
  ShieldAlert,
  Clock,
  Route as RouteIcon,
  MessageSquare,
  Star,
  Car,
  CheckCircle2,
  Copy,
  Radio,
  Compass,
  AlertTriangle,
  Navigation,
  ArrowLeft,
  RefreshCw,
  XCircle,
  KeyRound,
  ChevronUp,
  ChevronDown,
  Footprints,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { getRideTracking, type RideTrackingStatus } from "@/lib/api/tracking";
import { getBoardingCredential, cancelBooking, submitRideRating } from "@/lib/api/boarding";
import { triggerEmergencySOS, type SOSIncident } from "@/lib/api/sos";
import { SOS_ENABLED } from "@/lib/features";
import { EmergencyCallButton } from "@/components/safety/EmergencyCallButton";
import { sosLocationLine, sosStaffLine } from "@/lib/sos-status";
import { getRoadRoute } from "@/lib/api/geo";
import { API_BASE_URL, apiRequest } from "@/lib/ride-api";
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

interface AwaitingDriverPayload {
  status: "awaiting_driver";
  trackingActive: false;
  ride: { source: unknown; destination: unknown; departureTime: string };
  driver: { firstName: string };
  message?: string;
}

export const Route = createFileRoute("/student/_app/track/$id")({
  component: TrackPage,
});

const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, "");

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
  const navigate = useNavigate();

  const [loaded, setLoaded] = useState(false);
  const [tracking, setTracking] = useState<RideTrackingStatus | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Real-time WebSocket Live Telemetry
  const [liveDriverLocation, setLiveDriverLocation] = useState<{
    latitude: number;
    longitude: number;
    speed?: number;
    heading?: number;
  } | null>(null);
  const [secondsSinceUpdate, setSecondsSinceUpdate] = useState<number>(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const joinedRoomRef = useRef(false);

  // Road route and ETA (Geoapify)
  const [routePolyline, setRoutePolyline] = useState<[number, number][]>([]);
  const [remainingDistanceKm, setRemainingDistanceKm] = useState<number | null>(null);
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null);
  const [routeCalculating, setRouteCalculating] = useState(false);
  const lastRouteCalcRef = useRef<{ time: number; lat: number; lng: number } | null>(null);
  const liveDriverLocationRef = useRef<{
    latitude: number;
    longitude: number;
    heading?: number;
    speed?: number;
  } | null>(null);

  // Passenger's own location (permission-gated)
  const [passengerGps, setPassengerGps] = useState<{
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  } | null>(null);

  // Boarding OTP & Passenger Reservation State
  const [boardingOtp, setBoardingOtp] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [associatedBookingId, setAssociatedBookingId] = useState<string | null>(null);
  const [passengerBooking, setPassengerBooking] = useState<any | null>(null);
  const [passengerRequest, setPassengerRequest] = useState<any | null>(null);

  // Bottom Sheet 3-Snap Point State: 'mini' | 'half' | 'full'
  const [sheetSnap, setSheetSnap] = useState<"mini" | "half" | "full">("half");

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

  // 1. Passenger GPS (continuous watch). If location is denied or unavailable we show no
  //    passenger marker at all — never a made-up position.
  useEffect(() => {
    let watchId: number | null = null;

    if (typeof navigator !== "undefined" && "geolocation" in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          setPassengerGps({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy || undefined,
          });
        },
        () => {
          // Denied / unavailable: keep the last real fix (if any); otherwise stay null.
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 4000 },
      );
    }

    return () => {
      if (watchId !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, []);

  // 2. Real-time WebSocket Telemetry Pipeline (0ms latency direct room stream)
  useEffect(() => {
    const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
    if (!token || !id) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
      reconnectionAttempts: 8,
    });
    socketRef.current = socket;

    // Riders usually open this page while their request is still pending, when the server refuses
    // the room. Retry once the booking is accepted, otherwise live updates never arrive.
    const joinRide = () => {
      if (!joinedRoomRef.current) socket.emit("join_room", { rideId: id });
    };
    socket.on("connect", () => {
      setSocketConnected(true);
      joinedRoomRef.current = false;
      joinRide();
    });
    socket.on("joined_room", (data: any) => {
      if (String(data?.rideId) === String(id)) joinedRoomRef.current = true;
    });
    socket.on("ride_accepted", joinRide);
    socket.on("ride_status_updated", joinRide);

    socket.on("driver_location_broadcast", (data: any) => {
      if (data && typeof data.latitude === "number" && typeof data.longitude === "number") {
        const nextLoc = {
          latitude: data.latitude,
          longitude: data.longitude,
          heading: data.heading ?? 0,
          speed: data.speed ?? 0,
        };
        liveDriverLocationRef.current = nextLoc;
        setLiveDriverLocation(nextLoc);
        setSecondsSinceUpdate(0);
      }
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
      joinedRoomRef.current = false;
    });

    return () => {
      socket.off("driver_location_broadcast");
      socket.disconnect();
      socketRef.current = null;
    };
  }, [id]);

  // 3. 1-Second GPS Freshness Ticker
  useEffect(() => {
    const ticker = setInterval(() => {
      setSecondsSinceUpdate((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(ticker);
  }, []);

  // 4. Fetch Live Tracking Data (REST fallback heartbeat every 12s)
  const fetchTracking = useCallback(async () => {
    const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
    if (!token) {
      setLoaded(true);
      return;
    }
    try {
      const raw = (await getRideTracking(id)) as RideTrackingStatus | AwaitingDriverPayload;
      setTrackingError(null);
      // Accepted trip but not yet in the live room (e.g. the accept event was missed): join now.
      if (!("status" in raw && raw.status === "awaiting_driver") && !joinedRoomRef.current) {
        socketRef.current?.emit("join_room", { rideId: id });
      }
      if ("status" in raw && raw.status === "awaiting_driver") {
        // Request not accepted yet: calm "waiting" state (no live data, no error banner); polling continues.
        setTracking({
          rideId: id,
          rideStatus: "scheduled",
          trackingActive: false,
          location: null,
          isStale: true,
          route: raw.ride as RideTrackingStatus["route"],
          driver: { _id: "", fullName: raw.driver.firstName },
          message: raw.message,
        });
        return;
      }
      const data = raw as RideTrackingStatus;
      setTracking(data);

      // If live socket hasn't sent data yet, seed from REST (read via ref so GPS ticks don't re-trigger fetchTracking)
      if (!liveDriverLocationRef.current && data.location) {
        const seeded = {
          latitude: data.location.latitude,
          longitude: data.location.longitude,
          heading: data.location.heading,
          speed: data.location.speed,
        };
        liveDriverLocationRef.current = seeded;
        setLiveDriverLocation(seeded);
        setSecondsSinceUpdate(data.secondsSinceUpdate ?? 0);
      }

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
    pollTimerRef.current = setInterval(fetchTracking, 12000);

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [fetchTracking]);

  // 5. Find booking & request for Boarding OTP
  useEffect(() => {
    let cancelled = false;
    let pollTimer: any = null;

    async function loadBooking() {
      try {
        const [bookingsRes, requestsRes] = await Promise.all([
          apiRequest<any>("/bookings/my").catch(() => null),
          apiRequest<any>("/ride-requests/my").catch(() => null),
        ]);
        if (cancelled) return;

        const bList = Array.isArray(bookingsRes) ? bookingsRes : bookingsRes?.bookings || [];
        const rList = Array.isArray(requestsRes) ? requestsRes : requestsRes?.requests || [];

        const bMatch = bList.find((b: any) => {
          const rId = b.rideId?._id || b.rideId;
          return (
            rId === id && ["pending", "confirmed", "ongoing", "completed"].includes(b.bookingStatus)
          );
        });

        const rMatch = rList.find((r: any) => {
          const rId = r.rideId?._id || r.rideId;
          return rId === id;
        });

        if (bMatch) {
          setPassengerBooking(bMatch);
          setAssociatedBookingId(bMatch._id);

          // Fast restore from localStorage if available
          const cached = localStorage.getItem(`boarding_otp_${bMatch._id}`);
          if (cached) setBoardingOtp(cached);

          // If confirmed and not yet verified, fetch OTP credential
          if (["confirmed", "ongoing"].includes(bMatch.bookingStatus) && !bMatch.otpVerified) {
            setOtpLoading(true);
            try {
              const cred = await getBoardingCredential(bMatch._id);
              if (cred?.otp && !cancelled) {
                setBoardingOtp(cred.otp);
                localStorage.setItem(`boarding_otp_${bMatch._id}`, cred.otp);
              }
            } catch {
              // OTP endpoint might already be verified
            } finally {
              if (!cancelled) setOtpLoading(false);
            }
          }
        } else if (rMatch) {
          setPassengerRequest(rMatch);
          // If request is still pending driver acceptance, poll every 5s so we transition immediately upon acceptance!
          if (rMatch.requestStatus === "pending") {
            pollTimer = setTimeout(loadBooking, 5000);
          }
        }
      } catch {
        // Safe
      }
    }

    void loadBooking();

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [id, tracking?.rideStatus]);

  // 6. Periodic Quota-Protected Road Routing (every 30s or >200m movement)
  const currentDriverLat = liveDriverLocation?.latitude ?? tracking?.location?.latitude;
  const currentDriverLng = liveDriverLocation?.longitude ?? tracking?.location?.longitude;

  useEffect(() => {
    if (
      tracking?.rideStatus &&
      ["completed", "cancelled", "expired"].includes(tracking.rideStatus)
    ) {
      if (tracking.rideStatus === "completed") {
        setRemainingDistanceKm(0);
        setEtaMinutes(0);
      }
      return;
    }

    // Only real coordinates: never route from or to a made-up point while data is still loading.
    const dLat = tracking?.route?.destination?.location?.coordinates?.[1];
    const dLng = tracking?.route?.destination?.location?.coordinates?.[0];
    const curLat = currentDriverLat || tracking?.route?.source?.location?.coordinates?.[1];
    const curLng = currentDriverLng || tracking?.route?.source?.location?.coordinates?.[0];
    if (!dLat || !dLng || !curLat || !curLng) return;

    const now = Date.now();
    const last = lastRouteCalcRef.current;

    const shouldRecalc =
      !last ||
      now - last.time >= 25000 ||
      haversineMeters(curLat, curLng, last.lat, last.lng) >= 180;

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
  }, [currentDriverLat, currentDriverLng, tracking?.rideStatus]);

  // Handlers
  const handleCopyLink = () => {
    if (typeof window !== "undefined" && navigator?.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      // Honest scope: this page needs this passenger's sign-in, so it is not a family share link.
      toast.success("Ride link copied", {
        description: "It opens only when you are signed in to this GreenRide account.",
      });
    }
  };

  const handleCopyOtp = () => {
    if (boardingOtp && typeof window !== "undefined" && navigator?.clipboard) {
      navigator.clipboard.writeText(boardingOtp);
      toast.success("Boarding Code copied!", {
        description: `Code ${boardingOtp} copied to clipboard.`,
      });
    }
  };

  const handleCallDriver = () => {
    const phone = tracking?.driver?.phone;
    if (phone) {
      window.location.href = `tel:${phone}`;
    } else {
      toast("Phone number not shared", {
        description:
          "This driver hasn't shared a phone number. Use the in-ride chat to reach them.",
      });
    }
  };

  const handleSOS = async () => {
    if (isSubmittingSOS) return;
    try {
      setIsSubmittingSOS(true);
      toast.info("Sending SOS to GreenRide…", {
        description: "If you are in immediate danger, call 112 now.",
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
        // Only what is proven: the server stored the incident. Staff notification/acknowledgement
        // are shown separately once evidenced (M4). This is not a police or ambulance service.
        toast.success("SOS received by GreenRide", {
          description: `Ref #${result.incident?._id ? result.incident._id.slice(-6).toUpperCase() : "NEW"}. ${sosStaffLine(
            result.incident,
          )} ${sosLocationLine(result.incident)} This is not an emergency service: call 112 if you are in danger. Follow it on the SOS page.`,
          duration: 12000,
        });
      }
    } catch (err: any) {
      toast.error("SOS Alert Failed", {
        description:
          (err?.message ? `${err.message} ` : "") + "The alert was not sent. Call 112 now.",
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
      toast.success("Booking cancelled successfully", {
        description: "Seats restored to campus pool.",
      });
      setShowCancelModal(false);
      fetchTracking();
    } catch (err: any) {
      toast.error("Cancellation failed", {
        description: err?.message || "Unable to cancel booking.",
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleSubmitRating = async () => {
    if (!associatedBookingId || isSubmittingRating) return;
    setIsSubmittingRating(true);
    try {
      await submitRideRating(associatedBookingId, ratingStars, ratingComment);
      toast.success("Thank you for your rating!", {
        description: "Your feedback helps keep campus rides safe.",
      });
      setRatingDone(true);
    } catch (err: any) {
      toast.error("Rating submission error", {
        description: err?.message || "Could not submit rating.",
      });
    } finally {
      setIsSubmittingRating(false);
    }
  };

  // Coordinates formatting — never invent fallback coordinates when the route isn't loaded (U9).
  const sourceCoords = tracking?.route?.source?.location?.coordinates
    ? {
        lat: tracking.route.source.location.coordinates[1],
        lng: tracking.route.source.location.coordinates[0],
        label: tracking.route.source.address,
      }
    : undefined;

  const destCoords = tracking?.route?.destination?.location?.coordinates
    ? {
        lat: tracking.route.destination.location.coordinates[1],
        lng: tracking.route.destination.location.coordinates[0],
        label: tracking.route.destination.address,
      }
    : undefined;

  const driverCoords =
    currentDriverLat && currentDriverLng
      ? {
          latitude: currentDriverLat,
          longitude: currentDriverLng,
          speed: liveDriverLocation?.speed ?? tracking?.location?.speed,
          heading: liveDriverLocation?.heading ?? tracking?.location?.heading,
          label: tracking?.driver?.fullName || "Campus Captain",
        }
      : null;

  const currentStatus = tracking?.rideStatus || "scheduled";
  const isRideCompleted = currentStatus === "completed";
  const isRideCancelled = currentStatus === "cancelled";
  const isRideOngoing = currentStatus === "ongoing" || currentStatus === "in_progress";

  const isPassengerBoarded = Boolean(passengerBooking?.otpVerified || passengerBooking?.boardedAt);
  const isConfirmed = Boolean(
    (passengerBooking &&
      ["confirmed", "scheduled", "upcoming"].includes(passengerBooking.bookingStatus) &&
      !isPassengerBoarded &&
      !isRideCompleted) ||
    (associatedBookingId &&
      !isPassengerBoarded &&
      !isRideCompleted &&
      !isRideCancelled &&
      !isRideOngoing) ||
    currentStatus === "confirmed" ||
    currentStatus === "accepted",
  );
  const isPending = Boolean(
    (!passengerBooking && passengerRequest?.requestStatus === "pending") ||
    (!passengerBooking && !associatedBookingId),
  );
  const isOngoing = isRideOngoing || isPassengerBoarded;
  const isCompleted = isRideCompleted || passengerBooking?.bookingStatus === "completed";
  const isCancelled = isRideCancelled;

  // Dynamic bottom sheet camera offset calculation
  const bottomOffsetPx = useMemo(() => {
    if (sheetSnap === "mini") return 140;
    if (sheetSnap === "full") return 500;
    return 330;
  }, [sheetSnap]);

  // Distance from passenger to pickup point
  const walkingMeters = useMemo(() => {
    if (!passengerGps || !sourceCoords) return null;
    return haversineMeters(
      passengerGps.latitude,
      passengerGps.longitude,
      sourceCoords.lat,
      sourceCoords.lng,
    );
  }, [passengerGps, sourceCoords]);

  return (
    <div className="relative flex flex-col h-[100dvh] w-full overflow-hidden bg-slate-950 text-foreground">
      {/* Main Base Layer: Live 60fps Fullscreen Leaflet Map with Unified Top HUD */}
      <div className="absolute inset-0 w-full h-full z-0">
        <LiveRideMap
          source={sourceCoords}
          destination={destCoords}
          driverLocation={driverCoords}
          passengerLocation={passengerGps}
          routeCoordinates={routePolyline}
          isStale={secondsSinceUpdate > 8}
          secondsSinceUpdate={secondsSinceUpdate}
          trackingActive={tracking?.trackingActive ?? true}
          bottomOffsetPx={bottomOffsetPx}
          vehicleType={tracking?.vehicle?.type === "car" ? "car" : "bike"}
          vehicleModel={
            tracking?.vehicle
              ? `${tracking.vehicle.company || ""} ${tracking.vehicle.model || ""}`.trim()
              : "Campus EV"
          }
          driverName={tracking?.driver?.fullName || "Campus Captain"}
          rideStatus={currentStatus}
          onCallDriver={handleCallDriver}
          onSOS={handleSOS}
          onBack={() => navigate({ to: "/student/bookings" })}
          onShare={handleCopyLink}
          onRefresh={() => fetchTracking()}
          boardingPin={boardingOtp || undefined}
          roadEstimate={
            remainingDistanceKm !== null && etaMinutes !== null
              ? { distanceKm: remainingDistanceKm, minutes: etaMinutes }
              : null
          }
          mapSkin="voyager"
          className="h-full w-full"
        />
      </div>

      {/* Flagship Mobile Bottom Sheet (3-Snap Gesture Drawer) */}
      <div className="absolute bottom-0 left-0 right-0 z-20 w-full max-w-2xl mx-auto px-3 pb-3 pointer-events-none">
        <div className="rounded-3xl border border-border/70 bg-card/95 backdrop-blur-2xl shadow-2xl overflow-hidden pointer-events-auto transition-all duration-300">
          {/* Snap Selector / Drag Handle */}
          <div className="pt-2 pb-1.5 px-4 flex flex-col items-center justify-center border-b border-border/40 select-none">
            {/* Pill Notch */}
            <div
              onClick={() =>
                setSheetSnap((curr) =>
                  curr === "mini" ? "half" : curr === "half" ? "full" : "half",
                )
              }
              className="w-12 h-1.5 rounded-full bg-muted-foreground/35 mb-2 cursor-pointer hover:bg-muted-foreground/60 transition-colors"
            />

            {/* Snap point toggle tabs */}
            <div className="flex items-center justify-between w-full text-xs">
              <span className="font-bold text-foreground uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                RIDE #{id.slice(-6).toUpperCase()}
              </span>

              <div className="flex items-center gap-1 bg-muted/60 rounded-full p-0.5 border border-border/50">
                <button
                  type="button"
                  onClick={() => setSheetSnap("mini")}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                    sheetSnap === "mini"
                      ? "bg-primary text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Mini
                </button>
                <button
                  type="button"
                  onClick={() => setSheetSnap("half")}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                    sheetSnap === "half"
                      ? "bg-primary text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Ride
                </button>
                <button
                  type="button"
                  onClick={() => setSheetSnap("full")}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                    sheetSnap === "full"
                      ? "bg-primary text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Details
                </button>
              </div>
            </div>
          </div>

          <div
            className={`p-4 space-y-3.5 overflow-y-auto transition-all ${
              sheetSnap === "half"
                ? "max-h-[44vh]"
                : sheetSnap === "full"
                  ? "max-h-[78vh]"
                  : "max-h-[140px]"
            }`}
          >
            {/* 1. SNAP: MINI HEADER (Always visible in all snaps) */}
            <div className="flex items-center justify-between">
              {/* Driver identity */}
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-600 text-sm font-black text-white shadow-md">
                    {tracking?.driver?.fullName
                      ? tracking.driver.fullName.slice(0, 2).toUpperCase()
                      : "DR"}
                  </div>
                  <div className="absolute -bottom-1 -right-1 bg-slate-900 text-white rounded-full p-0.5 border border-white">
                    <Zap className="h-3 w-3 text-emerald-400 fill-emerald-400" />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-foreground flex items-center gap-1.5">
                    {tracking?.driver?.fullName || "Campus Captain"}
                    <Badge
                      variant="outline"
                      className="text-[10px] py-0 px-1.5 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                    >
                      Verified
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-[170px] sm:max-w-[240px]">
                    {tracking?.route?.destination?.address || "Destination"}
                  </div>
                </div>
              </div>

              {/* Boarding OTP Quick Pill (Tap to copy) */}
              {isConfirmed && boardingOtp && (
                <button
                  type="button"
                  onClick={handleCopyOtp}
                  className="flex flex-col items-center justify-center bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 px-3 py-1.5 rounded-2xl transition-all shadow-xs"
                >
                  <span className="text-[9px] uppercase font-bold text-emerald-700 dark:text-emerald-300 tracking-wider">
                    BOARDING PIN
                  </span>
                  <span className="text-sm font-mono font-black text-emerald-600 dark:text-emerald-400 tracking-widest flex items-center gap-1">
                    {boardingOtp}
                    <Copy className="h-3 w-3 opacity-70" />
                  </span>
                </button>
              )}
              {isConfirmed && !boardingOtp && otpLoading && (
                <div className="flex flex-col items-center justify-center bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-2xl animate-pulse">
                  <span className="text-[9px] uppercase font-bold text-emerald-600 tracking-wider">
                    PIN
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-500">••••••</span>
                </div>
              )}
            </div>

            {/* Error banner if any */}
            {trackingError && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                <span>{trackingError}</span>
              </div>
            )}

            {/* 2. SNAP: HALF & FULL (Timeline, Status Cards & Actions) */}
            {sheetSnap !== "mini" && (
              <>
                {/* Ride Status Timeline */}
                <RideStatusTimeline currentStatus={currentStatus} />

                {/* State: Pending Confirmation */}
                {isPending && (
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-center space-y-2.5">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
                      <Clock className="h-5 w-5 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">
                        Waiting for {tracking?.driver?.fullName || "the captain"} to accept your
                        request
                      </h4>
                      <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                        Your request was notified to {tracking?.driver?.fullName || "Captain"}. Once
                        accepted, your 6-digit Boarding Code will appear instantly on this screen!
                      </p>
                    </div>
                    <div className="inline-block text-[11px] font-semibold text-amber-600 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                      Auto-refreshing status...
                    </div>
                    {associatedBookingId && (
                      <div className="pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setShowCancelModal(true)}
                          className="text-[11px] h-8 text-destructive hover:bg-destructive/10 border-destructive/30"
                        >
                          Cancel Request
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* State: Confirmed & Ready to Board */}
                {isConfirmed && (
                  <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3 text-center shadow-md">
                    <div className="flex items-center justify-between text-xs">
                      <Badge className="bg-emerald-600 text-white font-extrabold text-[10px] tracking-wider px-2 py-0.5">
                        READY FOR BOARDING
                      </Badge>
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        Share code with captain
                      </span>
                    </div>

                    <div className="py-1">
                      <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1.5">
                        Your 6-Digit Boarding Code
                      </div>
                      {otpLoading && !boardingOtp ? (
                        <div className="text-2xl font-mono font-bold tracking-widest text-muted-foreground animate-pulse">
                          ••••••
                        </div>
                      ) : boardingOtp ? (
                        <div
                          onClick={handleCopyOtp}
                          className="cursor-pointer inline-flex items-center justify-center gap-2 text-3xl sm:text-4xl font-mono font-black tracking-widest text-emerald-600 dark:text-emerald-400 bg-card border-2 border-emerald-500/40 rounded-2xl px-6 py-2.5 shadow-sm hover:scale-[1.02] transition-transform"
                        >
                          {boardingOtp.split("").map((digit, i) => (
                            <span key={i} className="inline-block px-1">
                              {digit}
                            </span>
                          ))}
                          <Copy className="h-4 w-4 ml-1 opacity-70 text-emerald-600" />
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() =>
                            associatedBookingId &&
                            void getBoardingCredential(associatedBookingId).then((c) =>
                              setBoardingOtp(c.otp),
                            )
                          }
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Show Boarding PIN
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Give this 6-digit code to {tracking?.driver?.fullName || "the captain"} to
                      verify pickup and start the ride.
                    </p>
                  </div>
                )}

                {/* State: Ongoing Commute Telemetry Card */}
                {isOngoing && (
                  <div className="flex items-center justify-between rounded-2xl bg-secondary/40 border border-border/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Navigation className="h-3 w-3 text-primary" /> Distance Remaining
                      </div>
                      <div className="text-lg font-black text-foreground">
                        {remainingDistanceKm !== null
                          ? `${remainingDistanceKm.toFixed(1)} km`
                          : "Tracking active"}
                      </div>
                    </div>

                    <div className="text-right space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-end gap-1">
                        <Clock className="h-3 w-3 text-emerald-600" /> Estimated Time
                      </div>
                      <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                        {etaMinutes !== null ? `~${Math.round(etaMinutes)} mins` : "Calculating…"}
                      </div>
                    </div>
                  </div>
                )}

                {/* State: Completed Commute & Rating */}
                {isCompleted && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                      <CheckCircle2 className="h-5 w-5" /> Ride Completed Successfully!
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Green Points and estimated CO2 savings have been updated on your campus account.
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
                              <Star
                                className={`h-6 w-6 ${star <= ratingStars ? "fill-amber-400" : "text-muted-foreground"}`}
                              />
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

                {/* Action Buttons: Call Captain, Ride Chat, and Call 112 (SOS is off by college decision, 9 Dec 2026) */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <Button
                    variant="outline"
                    onClick={handleCallDriver}
                    className="h-11 rounded-2xl font-semibold text-xs border-border/80 flex items-center justify-center gap-1.5"
                  >
                    <Phone className="h-3.5 w-3.5 text-primary" />
                    Call
                  </Button>

                  <Link to="/student/messages" className="w-full">
                    <Button
                      variant="outline"
                      className="w-full h-11 rounded-2xl font-semibold text-xs border-border/80 flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-primary" />
                      Chat
                    </Button>
                  </Link>

                  {SOS_ENABLED ? (
                    <Button
                      variant="destructive"
                      onClick={handleSOS}
                      disabled={isSubmittingSOS}
                      className="h-11 rounded-2xl font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {isSubmittingSOS ? "Sending…" : "SOS"}
                    </Button>
                  ) : (
                    <EmergencyCallButton className="h-11 rounded-2xl" />
                  )}
                </div>
              </>
            )}

            {/* 3. SNAP: FULL EXPANDED VIEW (Trip Stops, Walking Distances, Safety Policies) */}
            {sheetSnap === "full" && (
              <div className="pt-2 border-t border-border/60 space-y-3 text-xs text-muted-foreground animate-in fade-in duration-200">
                {/* Pickup & Destination Cards */}
                <div className="space-y-2 bg-muted/40 rounded-2xl p-3 border border-border/50">
                  <div className="flex items-start gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0"></div>
                    <div>
                      <div className="font-bold text-foreground text-xs">Pickup Location</div>
                      <div className="text-[11px] text-muted-foreground">
                        {sourceCoords?.label || "Pickup Point"}
                      </div>
                      {walkingMeters !== null && walkingMeters > 15 && (
                        <div className="text-[10px] text-blue-500 font-semibold flex items-center gap-1 mt-0.5">
                          <Footprints className="h-3 w-3" /> ~{Math.round(walkingMeters)}m walk to
                          pickup
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border-l-2 border-dashed border-border ml-1 pl-4 py-1 space-y-1">
                    <div className="text-[10px] text-muted-foreground">
                      Route shown is approximate
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-500 mt-1 shrink-0"></div>
                    <div>
                      <div className="font-bold text-foreground text-xs">Destination</div>
                      <div className="text-[11px] text-muted-foreground">
                        {destCoords?.label || "Campus Dropoff"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Real-time Telemetry Diagnostics */}
                {driverCoords && (
                  <div className="flex items-center justify-between text-[11px] bg-secondary/30 rounded-xl px-3 py-2 border border-border/40">
                    <span>
                      GPS: {driverCoords.latitude.toFixed(5)}, {driverCoords.longitude.toFixed(5)}
                    </span>
                    <span className="font-semibold text-foreground">
                      Speed: {Math.round(driverCoords.speed || 0)} km/h
                    </span>
                    <span className="text-emerald-500 font-bold">
                      {socketConnected ? "● WebSocket" : "○ Heartbeat"}
                    </span>
                  </div>
                )}

                {/* Campus Safety Notice */}
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-2.5 text-[11px] flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    Active trips are visible to GreenRide safety staff. In an emergency, call 112.
                  </span>
                </div>

                {/* Cancellation button */}
                {isConfirmed && associatedBookingId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCancelModal(true)}
                    className="w-full text-xs text-destructive hover:bg-destructive/10 h-8"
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
              Are you sure you want to cancel? Your reserved seat will be restored to the campus
              pool for other students.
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
