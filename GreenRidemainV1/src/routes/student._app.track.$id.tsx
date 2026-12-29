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
import {
  getRideTracking,
  type AwaitingDriverPayload,
  type RideTrackingStatus,
} from "@/lib/api/tracking";
import { getBoardingCredential, cancelBooking, submitRideRating } from "@/lib/api/boarding";
import { triggerEmergencySOS, type SOSIncident } from "@/lib/api/sos";
import { SOS_ENABLED } from "@/lib/features";
import { EmergencyCallButton } from "@/components/safety/EmergencyCallButton";
import { sosLocationLine, sosStaffLine } from "@/lib/sos-status";
import { getRoadRoute } from "@/lib/api/geo";
import { currentToken, retryWhenRefused } from "@/lib/live/live-socket";
import { API_BASE_URL, apiRequest } from "@/lib/ride-api";
import { useRidesUpdated } from "@/lib/ride-events";
import {
  canBoard,
  isEnded,
  isLive,
  pinRanOut,
  positionTime,
  rideStatusOf,
  rodeAlong,
  savedPin,
  stateCopy,
  trackState,
  type BoardingPin,
} from "@/lib/track-state";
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

type ListedRide = NonNullable<RideTrackingStatus["route"]> & {
  _id: string;
  rideStatus: string;
  driverId?: { fullName?: string } | null;
};
/** One entry of GET /bookings/my. */
interface ListedBooking {
  _id: string;
  bookingStatus: string;
  /** Not sent by an older server. */
  cancellationReason?: string;
  otpVerified?: boolean;
  rated?: boolean;
  driverId?: { fullName?: string } | null;
  rideId: ListedRide | null;
}
/** One entry of GET /ride-requests/my. */
interface ListedRequest {
  _id: string;
  requestStatus: string;
  effectiveStatus?: string;
  rideId: ListedRide | null;
}

/** This ride's entry (the newest one), or what was known before when the list could not be loaded. */
function pickRide<T extends { rideId: ListedRide | null }>(
  list: T[] | undefined,
  rideId: string,
  before: T | null,
): T | null {
  if (!list) return before;
  return list.find((x) => x.rideId?._id === rideId) ?? null;
}

/** Everything the page knows about this ride. All parts of the page read the same state from it. */
interface TrackData {
  loaded: boolean;
  tracking: RideTrackingStatus | null;
  booking: ListedBooking | null;
  request: ListedRequest | null;
  /** The last refresh did not get through; what is shown can be out of date. */
  offline: boolean;
}

const NO_DATA: TrackData = {
  loaded: false,
  tracking: null,
  booking: null,
  request: null,
  offline: false,
};
const NO_ROUTE: [number, number][] = [];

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
  // Another ride starts with an empty page, never with the last ride's PIN or driver.
  return <TrackRide key={id} id={id} />;
}

function TrackRide({ id }: { id: string }) {
  const navigate = useNavigate();

  const [data, setData] = useState<TrackData>(NO_DATA);
  // The newest data for refreshes that started before the last render.
  const dataRef = useRef<TrackData>(NO_DATA);
  const mountedRef = useRef(false);
  const refreshRunRef = useRef<Promise<void> | null>(null);
  const refreshAgainRef = useRef(false);
  const { tracking, booking: passengerBooking, request: passengerRequest } = data;
  const associatedBookingId: string | null = passengerBooking?._id ?? null;
  const state = trackState(data);
  const live = isLive(state);
  const ended = isEnded(state);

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
  /** When the position on the map was taken, whether it came live or with a refresh. */
  const lastPositionAtRef = useRef(0);

  // Passenger's own location (permission-gated)
  const [passengerGps, setPassengerGps] = useState<{
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  } | null>(null);

  // Boarding OTP & Passenger Reservation State
  const [boardingPin, setBoardingPin] = useState<BoardingPin | null>(null);
  const boardingOtp = boardingPin?.otp ?? null;
  const [otpLoading, setOtpLoading] = useState(false);

  // Bottom Sheet 3-Snap Point State: 'mini' | 'half' | 'full'
  const [sheetSnap, setSheetSnap] = useState<"mini" | "half" | "full">("half");

  // Cancellation modal
  const [cancelTarget, setCancelTarget] = useState<"booking" | "request" | null>(null);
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
    if (!live) return;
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
  }, [live]);

  const updateData = useCallback((patch: Partial<TrackData>) => {
    dataRef.current = { ...dataRef.current, ...patch };
    setData(dataRef.current);
  }, []);

  /**
   * Asks for the live position, and for the student's booking and request when `withLists` is set,
   * when they are not settled, or when the ride or booking changed. All answers are applied together,
   * so the page never shows a mix of old and new.
   */
  const load = useCallback(
    async (withLists: boolean) => {
      const before = dataRef.current;
      const known = trackState(before);
      const fetchLists = () =>
        Promise.all([
          apiRequest<{ bookings: ListedBooking[] }>("/bookings/my?limit=100").catch(() => null),
          apiRequest<{ requests: ListedRequest[] }>("/ride-requests/my?limit=100").catch(
            () => null,
          ),
        ]);
      const settled = Boolean(before.booking) && (known === "confirmed" || known === "ongoing");
      let listsRun = withLists || !settled ? fetchLists() : null;

      let tracking = before.tracking;
      let refused = false;
      let failed = false;
      try {
        const raw = (await getRideTracking(id)) as RideTrackingStatus | AwaitingDriverPayload;
        tracking =
          "ride" in raw
            ? {
                // Request not accepted yet: calm "waiting" state, no live data.
                rideId: id,
                rideStatus: "scheduled",
                status: "awaiting_driver",
                trackingActive: false,
                location: null,
                isStale: true,
                route: raw.ride,
                driver: { _id: "", fullName: raw.driver.firstName },
                message: raw.message,
              }
            : raw;
      } catch (err: any) {
        // Refused (403/404): no running booking here. The student's own lists say what happened.
        refused = err?.status === 403 || err?.status === 404;
        failed = !refused;
        if (refused) tracking = null;
      }

      const changed =
        tracking?.status !== before.tracking?.status ||
        tracking?.rideStatus !== before.tracking?.rideStatus ||
        tracking?.bookingStatus !== before.tracking?.bookingStatus;
      if (!listsRun && (changed || refused)) listsRun = fetchLists();
      const [bookingsRes, requestsRes] = listsRun ? await listsRun : [undefined, undefined];
      if (!mountedRef.current) return;

      updateData({
        loaded: true,
        tracking,
        booking: pickRide(bookingsRes?.bookings, id, dataRef.current.booking),
        request: pickRide(requestsRes?.requests, id, dataRef.current.request),
        offline: failed || bookingsRes === null || requestsRes === null,
      });

      const now = trackState(dataRef.current);
      if (now !== "confirmed" && now !== "ongoing") return;
      // Accepted trip but not yet in the live room (e.g. the accept event was missed): join now.
      // Not while the connection is down: every emit would wait and be sent at once later.
      const socket = socketRef.current;
      if (socket?.connected && !joinedRoomRef.current) socket.emit("join_room", { rideId: id });
      // The live connection can be down, the driver's too: then this answer has the newer position.
      const position = failed ? null : tracking?.location;
      const at = positionTime(position?.updatedAt, tracking?.secondsSinceUpdate, Date.now());
      if (position && at >= lastPositionAtRef.current) {
        lastPositionAtRef.current = at;
        setLiveDriverLocation({
          latitude: position.latitude,
          longitude: position.longitude,
          heading: position.heading,
          speed: position.speed,
        });
        setSecondsSinceUpdate(tracking?.secondsSinceUpdate ?? 0);
      }
    },
    [id, updateData],
  );

  /** One refresh at a time: a call during a refresh runs one more full refresh after it. */
  const refresh = useCallback(
    (withLists = true): Promise<void> => {
      if (refreshRunRef.current) {
        refreshAgainRef.current = true;
        return refreshRunRef.current;
      }
      const run = (async () => {
        let lists = withLists;
        do {
          refreshAgainRef.current = false;
          await load(lists);
          lists = true;
        } while (refreshAgainRef.current && mountedRef.current);
      })().finally(() => {
        refreshRunRef.current = null;
      });
      refreshRunRef.current = run;
      return run;
    },
    [load],
  );
  useRidesUpdated(() => void refresh());

  // 2. Real-time WebSocket Telemetry Pipeline (0ms latency direct room stream)
  useEffect(() => {
    const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
    // Closed when the ride is over: the refreshes that renew the token have stopped by then.
    if (ended || !token || !id) return;

    const socket = io(SOCKET_URL, { auth: currentToken });
    const stopRetry = retryWhenRefused(socket);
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
    // The ride moved on (accepted, started, completed): join the room and show the new state.
    const onRideChanged = (data: any) => {
      if (data?.rideId && String(data.rideId) !== String(id)) return;
      joinRide();
      void refresh();
    };
    socket.on("ride_accepted", onRideChanged);
    socket.on("ride_status_updated", onRideChanged);

    socket.on("driver_location_broadcast", (data: any) => {
      if (data && typeof data.latitude === "number" && typeof data.longitude === "number") {
        lastPositionAtRef.current = positionTime(data.updatedAt, 0, Date.now());
        setLiveDriverLocation({
          latitude: data.latitude,
          longitude: data.longitude,
          heading: data.heading ?? 0,
          speed: data.speed ?? 0,
        });
        setSecondsSinceUpdate(0);
      }
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
      joinedRoomRef.current = false;
    });

    return () => {
      stopRetry();
      socket.off("driver_location_broadcast");
      socket.disconnect();
      socketRef.current = null;
    };
  }, [id, refresh, ended]);

  // 3. 1-Second GPS Freshness Ticker
  useEffect(() => {
    if (!live) return;
    const ticker = setInterval(() => {
      setSecondsSinceUpdate((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(ticker);
  }, [live]);

  // 4. First load, then the only refresh loop: every 5s while the request waits (so an accepted ride
  //    shows at once), otherwise every 12s. It stops when the ride is over for this student.
  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  const pollMs = ended ? 0 : state === "waiting" ? 5000 : 12000;
  useEffect(() => {
    if (!pollMs) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(async () => {
        await refresh(false);
        if (!stopped) next();
      }, pollMs);
    };
    next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [refresh, pollMs]);

  const driverName: string | undefined =
    tracking?.driver?.fullName ||
    passengerBooking?.driverId?.fullName ||
    passengerRequest?.rideId?.driverId?.fullName ||
    undefined;

  // 5. Boarding PIN: only while the driver can still check this student in
  const rideStatus = rideStatusOf(data);
  const trip: RideTrackingStatus["route"] | undefined =
    tracking?.route ?? passengerBooking?.rideId ?? passengerRequest?.rideId ?? undefined;
  const showPin = canBoard(state, rideStatus, trip?.departureTime, Date.now());
  const pinOver = boardingPin !== null && pinRanOut(boardingPin, Date.now());

  const loadBoardingPin = useCallback(async (bookingId: string) => {
    setOtpLoading(true);
    try {
      const cred = await getBoardingCredential(bookingId);
      if (!cred?.otp || !mountedRef.current) return;
      const pin = { otp: cred.otp, expiresAt: cred.expiresAt };
      setBoardingPin(pin);
      localStorage.setItem(`boarding_otp_${bookingId}`, JSON.stringify(pin));
      return pin;
    } finally {
      if (mountedRef.current) setOtpLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!associatedBookingId) return;
    const key = `boarding_otp_${associatedBookingId}`;
    if (!showPin) {
      setBoardingPin(null);
      localStorage.removeItem(key);
      return;
    }
    // Fast restore from localStorage if available
    const saved = savedPin(localStorage.getItem(key), Date.now());
    if (saved) setBoardingPin(saved);
    // The server keeps a PIN for 15 minutes and gives a new one when asked after that. Ask as soon as
    // it runs out (`pinOver`), and every minute as well because this phone's clock can be wrong.
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const renew = async () => {
      let pin: BoardingPin | undefined;
      try {
        pin = await loadBoardingPin(associatedBookingId);
      } catch {
        // No PIN is better than one that ran out: the card then has its "Show Boarding PIN" button.
        setBoardingPin((old) => (old && pinRanOut(old, Date.now()) ? null : old));
      }
      // Sooner after a failure, or when the server still gave the PIN that is over by this clock.
      const wait = pin && !pinRanOut(pin, Date.now()) ? 60_000 : 10_000;
      if (!stopped) timer = setTimeout(renew, wait);
    };
    void renew();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [associatedBookingId, showPin, pinOver, rideStatus, loadBoardingPin]);

  // 6. Periodic Quota-Protected Road Routing (every 30s or >200m movement)
  const currentDriverLat = live
    ? (liveDriverLocation?.latitude ?? tracking?.location?.latitude)
    : undefined;
  const currentDriverLng = live
    ? (liveDriverLocation?.longitude ?? tracking?.location?.longitude)
    : undefined;

  useEffect(() => {
    if (!live) return;

    // Only real coordinates: never route from or to a made-up point while data is still loading.
    const dLat = trip?.destination?.location?.coordinates?.[1];
    const dLng = trip?.destination?.location?.coordinates?.[0];
    const curLat = currentDriverLat || trip?.source?.location?.coordinates?.[1];
    const curLng = currentDriverLng || trip?.source?.location?.coordinates?.[0];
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
  }, [currentDriverLat, currentDriverLng, tracking?.rideStatus, live]);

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
      if (state === "waiting") {
        toast("You can call after the driver accepts your request.");
        return;
      }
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
      await refresh();
      // Shown at once, also when the refresh did not get through.
      if (dataRef.current.booking) {
        updateData({ booking: { ...dataRef.current.booking, bookingStatus: "cancelled" } });
      }
      setCancelTarget(null);
    } catch (err: any) {
      toast.error("Cancellation failed", {
        description: err?.message || "Unable to cancel booking.",
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCancelRequest = async () => {
    const requestId = passengerRequest?._id;
    if (!requestId || isCancelling) return;
    setIsCancelling(true);
    try {
      await apiRequest(`/ride-requests/${requestId}/cancel`, "PATCH");
      toast.success("Request cancelled");
      await refresh();
      if (dataRef.current.request?._id === requestId) {
        updateData({
          request: {
            ...dataRef.current.request,
            requestStatus: "cancelled",
            effectiveStatus: "cancelled",
          },
        });
      }
    } catch (err: any) {
      // For example: the driver accepted in the same moment. Show what is true now.
      toast.error("Your request was not cancelled", { description: err?.message });
      void refresh();
    } finally {
      setIsCancelling(false);
      setCancelTarget(null);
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
  const sourceCoords = trip?.source?.location?.coordinates
    ? {
        lat: trip.source.location.coordinates[1],
        lng: trip.source.location.coordinates[0],
        label: trip.source.address,
      }
    : undefined;

  const destCoords = trip?.destination?.location?.coordinates
    ? {
        lat: trip.destination.location.coordinates[1],
        lng: trip.destination.location.coordinates[0],
        label: trip.destination.address,
      }
    : undefined;

  const driverCoords =
    currentDriverLat && currentDriverLng
      ? {
          latitude: currentDriverLat,
          longitude: currentDriverLng,
          speed: liveDriverLocation?.speed ?? tracking?.location?.speed,
          heading: liveDriverLocation?.heading ?? tracking?.location?.heading,
          label: driverName || "Your driver",
        }
      : null;

  const rode = rodeAlong(data);
  // A later pickup: the ride is moving while this student still waits to board.
  const rideMoving = rideStatus === "ongoing" || rideStatus === "in_progress";
  const copy =
    state === "none" && data.offline
      ? { title: "This ride could not be loaded", text: "Please check your internet connection." }
      : stateCopy(state, {
          driverName,
          hasBooking: Boolean(passengerBooking || tracking?.bookingStatus),
          rideStatus,
          rodeAlong: rode,
        });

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
          passengerLocation={live ? passengerGps : null}
          routeCoordinates={live ? routePolyline : NO_ROUTE}
          isStale={secondsSinceUpdate > 8}
          secondsSinceUpdate={secondsSinceUpdate}
          trackingActive={live && (tracking?.trackingActive ?? true)}
          statusHeadline={copy.title}
          statusText={copy.text}
          ended={ended || state === "none"}
          bottomOffsetPx={bottomOffsetPx}
          vehicleType={tracking?.vehicle?.type === "car" ? "car" : "bike"}
          vehicleModel={
            tracking?.vehicle
              ? `${tracking.vehicle.company || ""} ${tracking.vehicle.model || ""}`.trim()
              : "Campus EV"
          }
          driverName={driverName}
          rideStatus={rideStatus}
          onCallDriver={handleCallDriver}
          onSOS={handleSOS}
          onBack={() => navigate({ to: "/student/bookings" })}
          onShare={handleCopyLink}
          onRefresh={() => void refresh()}
          boardingPin={(showPin && boardingOtp) || undefined}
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
                <span
                  className={`w-2 h-2 rounded-full ${live ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/40"}`}
                ></span>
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
                    {driverName ? driverName.slice(0, 2).toUpperCase() : "DR"}
                  </div>
                  <div className="absolute -bottom-1 -right-1 bg-slate-900 text-white rounded-full p-0.5 border border-white">
                    <Zap className="h-3 w-3 text-emerald-400 fill-emerald-400" />
                  </div>
                </div>
                <div>
                  <div className="font-extrabold text-sm text-foreground flex items-center gap-1.5">
                    {driverName || "Your driver"}
                    {driverName && (
                      <Badge
                        variant="outline"
                        className="text-[10px] py-0 px-1.5 h-4 bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                      >
                        Verified
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-[170px] sm:max-w-[240px]">
                    {trip?.destination?.address || "Destination"}
                  </div>
                </div>
              </div>

              {/* Boarding OTP Quick Pill (Tap to copy) */}
              {showPin && boardingOtp && (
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
              {showPin && !boardingOtp && otpLoading && (
                <div className="flex flex-col items-center justify-center bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-2xl animate-pulse">
                  <span className="text-[9px] uppercase font-bold text-emerald-600 tracking-wider">
                    PIN
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-500">••••••</span>
                </div>
              )}
            </div>

            {/* Refresh problem: plain words, never the server's own text */}
            {data.offline && !ended && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                <span>
                  We can't get the latest update right now. This page keeps trying by itself.
                </span>
              </div>
            )}

            {/* 2. SNAP: HALF & FULL (Timeline, Status Cards & Actions) */}
            {sheetSnap !== "mini" && (
              <>
                {/* Ride Status Timeline */}
                {(live || state === "completed") && (
                  <RideStatusTimeline currentStatus={state === "waiting" ? "pending" : state} />
                )}

                {state === "loading" && (
                  <p className="py-4 text-center text-xs text-muted-foreground animate-pulse">
                    Loading your ride…
                  </p>
                )}

                {/* States: declined, expired, cancelled, not on board, or nothing to track */}
                {((ended && state !== "completed") || (state === "none" && !data.offline)) && (
                  <div className="rounded-2xl border border-border/70 bg-muted/40 p-4 text-center space-y-2.5">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                      <XCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">{copy.title}</h4>
                      <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                        {copy.text}
                      </p>
                    </div>
                    <Button
                      asChild
                      className="w-full h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      <Link to="/student/find">Find another ride</Link>
                    </Button>
                  </div>
                )}

                {/* State: Pending Confirmation */}
                {state === "waiting" && (
                  <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 text-center space-y-2.5">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
                      <Clock className="h-5 w-5 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">
                        Waiting for {driverName || "the driver"} to accept your request
                      </h4>
                      <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                        Your request was sent to {driverName || "the driver"}. Once it is accepted,
                        your 6-digit boarding code appears on this screen.
                      </p>
                    </div>
                    <div className="inline-block text-[11px] font-semibold text-amber-600 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                      Auto-refreshing status...
                    </div>
                    {passengerRequest?._id && (
                      <div className="pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCancelTarget("request")}
                          className="text-[11px] h-9 text-destructive hover:bg-destructive/10 border-destructive/30"
                        >
                          Cancel Request
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* State: Confirmed & Ready to Board */}
                {state === "confirmed" && !showPin && (
                  <div className="rounded-2xl border border-border/70 bg-muted/40 p-4 text-center text-xs text-muted-foreground">
                    The time to board this ride has passed.
                  </div>
                )}
                {showPin && (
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
                            void loadBoardingPin(associatedBookingId).catch((err: any) =>
                              toast.error("Your boarding PIN could not be loaded", {
                                description: err?.message,
                              }),
                            )
                          }
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Show Boarding PIN
                        </Button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Give this 6-digit code to {driverName || "the driver"} to verify pickup and
                      start the ride.
                    </p>
                  </div>
                )}

                {/* State: Ongoing Commute Telemetry Card */}
                {(state === "ongoing" || (state === "confirmed" && rideMoving)) && (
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
                {state === "completed" && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                      <CheckCircle2 className="h-5 w-5" /> {copy.title}
                    </div>
                    {rode && (
                      <p className="text-xs text-muted-foreground">
                        Green Points and estimated CO2 savings have been updated on your campus
                        account.
                      </p>
                    )}

                    {!rode || !associatedBookingId ? null : !ratingDone &&
                      !passengerBooking?.rated ? (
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
                {(live || state === "completed") && (
                  <div className={`grid gap-2 pt-1 ${live ? "grid-cols-3" : "grid-cols-2"}`}>
                    {live && (
                      <Button
                        variant="outline"
                        onClick={handleCallDriver}
                        className="h-11 rounded-2xl font-semibold text-xs border-border/80 flex items-center justify-center gap-1.5"
                      >
                        <Phone className="h-3.5 w-3.5 text-primary" />
                        Call
                      </Button>
                    )}

                    <Link to="/student/messages" search={{ ride: id }} className="w-full">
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
                )}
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
                {live && (
                  <div className="rounded-2xl bg-primary/5 border border-primary/20 p-2.5 text-[11px] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      Active trips are visible to GreenRide safety staff. In an emergency, call 112.
                    </span>
                  </div>
                )}

                {/* Cancellation button */}
                {state === "confirmed" && associatedBookingId && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCancelTarget("booking")}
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
      <AlertDialog
        open={cancelTarget === "booking" && state === "confirmed"}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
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

      {/* Closes by itself when the driver answers first */}
      <AlertDialog
        open={cancelTarget === "request" && state === "waiting"}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this request?</AlertDialogTitle>
            <AlertDialogDescription>
              {driverName || "The driver"} will no longer be able to accept it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCancelling}>Keep Request</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleCancelRequest();
              }}
              disabled={isCancelling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCancelling ? "Cancelling…" : "Yes, Cancel Request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
