import { createFileRoute, redirect } from "@tanstack/react-router";
import { SOS_ENABLED } from "@/lib/features";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ShieldAlert,
  Phone,
  Users,
  HeartPulse,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Navigation,
  ArrowLeft,
  Share2,
  Siren,
  Copy,
  MapPin,
  ExternalLink,
  ShieldCheck,
  Car,
  Flashlight,
} from "lucide-react";
import { toast } from "sonner";
import {
  triggerRideSOS,
  triggerStandaloneSOS,
  getMySOS,
  SOSIncident,
  type TriggerSOSPayload,
} from "@/lib/api/sos";
import { io, type Socket } from "socket.io-client";
import { SosStatusPanel } from "@/components/safety/SosStatusPanel";
import { applyIncidentUpdate, sosLocationFromFix, sosStaffLine } from "@/lib/sos-status";
import { apiRequest, ApiRequestError, API_BASE_URL } from "@/lib/ride-api";

export const Route = createFileRoute("/student/_app/sos")({
  // SOS is switched off by college decision (9 Dec 2026, lib/features.ts): an old link lands on the dashboard.
  beforeLoad: () => {
    if (!SOS_ENABLED) throw redirect({ to: "/student/dashboard" });
  },
  component: SOSPage,
});

interface PassengerBooking {
  _id: string;
  bookingStatus: string;
  rideId: {
    _id: string;
    source: { address: string };
    destination: { address: string };
    departureTime: string;
    rideStatus: string;
    driverId?: { fullName: string; phone?: string };
    vehicleId?: { model: string; company: string; registrationNumber?: string };
  };
}

const EMERGENCY_CATEGORIES = [
  { id: "other", label: "General Emergency" },
  { id: "unsafe_driving", label: "Reckless Driving" },
  { id: "harassment", label: "Harassment" },
  { id: "medical", label: "Medical Aid" },
  { id: "accident", label: "Accident / Breakdown" },
  { id: "route_deviation", label: "Route Deviation" },
];

const isOpenIncident = (i: SOSIncident) =>
  i.emergencyStatus === "triggered" || i.emergencyStatus === "acknowledged";

function SOSPage() {
  const [holding, setHolding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeIncident, setActiveIncident] = useState<SOSIncident | null>(null);
  const [eligibleBookings, setEligibleBookings] = useState<PassengerBooking[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string>("");
  const [emergencyType, setEmergencyType] = useState<string>("other");
  const [gpsStatus, setGpsStatus] = useState<string>("Locating device…");
  // Real device location only. Never substitute a made-up position: responders would
  // be sent to the wrong place. Without GPS the alert is still sent, just without location.
  const [coords, setCoords] = useState<{
    latitude?: number;
    longitude?: number;
    accuracyMeters?: number;
  }>({});
  const [isStrobeActive, setIsStrobeActive] = useState(false);
  const hasLocation = coords.latitude !== undefined && coords.longitude !== undefined;

  // M4: an alert raised earlier (or from another page) is shown again after a reload, and each
  // stage updates live as the server records new evidence (staff alerted, acknowledged, resolved).
  // Responses and pushes can arrive in any order: applyIncidentUpdate keeps the newest state.
  useEffect(() => {
    getMySOS()
      .then((r) => {
        const incident = r?.incident;
        if (incident) setActiveIncident((shown) => applyIncidentUpdate(shown, incident));
      })
      .catch(() => undefined);
    const token = localStorage.getItem("accessToken");
    if (!token) return;
    let socket: Socket | null = null;
    try {
      socket = io(API_BASE_URL.replace(/\/api\/?$/, ""), {
        auth: { token },
        transports: ["websocket", "polling"],
        reconnectionAttempts: 5,
      });
      socket.on("sos_status_updated", (incident: SOSIncident) =>
        setActiveIncident((shown) => applyIncidentUpdate(shown, incident)),
      );
    } catch {
      // the page still works by reloading
    }
    return () => {
      socket?.disconnect();
    };
  }, []);

  // Keep the GPS fix fresh while the page is open (the person may be moving)
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Location unavailable on this device. Alerts will be sent without GPS.");
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
        setGpsStatus(
          `GPS active (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}, ±${Math.round(pos.coords.accuracy)} m)`,
        );
      },
      () => {
        setGpsStatus(
          "Location permission off or no GPS fix. Alerts will be sent without location.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Screen strobe effect when activated
  useEffect(() => {
    if (!isStrobeActive) return;
    const interval = setInterval(() => {
      document.body.classList.toggle("invert");
    }, 250);
    return () => {
      clearInterval(interval);
      document.body.classList.remove("invert");
    };
  }, [isStrobeActive]);

  // Load user's bookings to automatically bind active or upcoming ride
  useEffect(() => {
    async function loadBookings() {
      try {
        const bookings = await apiRequest<PassengerBooking[]>("/bookings/my");
        if (Array.isArray(bookings)) {
          const eligible = bookings.filter(
            (b) =>
              b.rideId &&
              ["confirmed", "ongoing"].includes(b.bookingStatus) &&
              !["cancelled", "completed", "expired"].includes(b.rideId.rideStatus),
          );
          setEligibleBookings(eligible);
          if (eligible.length > 0) {
            setSelectedBookingId(eligible[0]._id);
          }
        }
      } catch {
        // Fallback cleanly
      }
    }
    loadBookings();
  }, []);

  const currentBooking =
    eligibleBookings.find((b) => b._id === selectedBookingId) || eligibleBookings[0];

  const handleTriggerSOS = async () => {
    if (isSubmitting) return;

    setIsSubmitting(true);

    const payload: TriggerSOSPayload = {
      emergencyType,
      ...sosLocationFromFix({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracyMeters,
      }),
    };

    try {
      let response: Awaited<ReturnType<typeof triggerStandaloneSOS>>;
      if (currentBooking) {
        try {
          response = await triggerRideSOS(currentBooking.rideId._id, {
            ...payload,
            message: "Passenger SOS raised from the in-ride safety page.",
          });
        } catch (rideErr) {
          // The server refused to attach the alert to this ride (e.g. outside the ride's
          // time window). The emergency is still real, so raise it without the ride.
          if (!(rideErr instanceof ApiRequestError) || rideErr.status >= 500) throw rideErr;
          response = await triggerStandaloneSOS({
            ...payload,
            message: "Student SOS (could not be linked to their booked ride).",
          });
        }
      } else {
        response = await triggerStandaloneSOS({
          ...payload,
          message: "Student SOS raised while not on a ride.",
        });
      }

      // The live push with the email outcome can arrive before this response: never go back to it.
      const incident = response.incident;
      setActiveIncident((shown) => applyIncidentUpdate(shown, incident));
      toast.error(response.isDuplicate ? "Your alert is already active" : "Alert recorded", {
        description: `Ref #${incident._id.slice(-6).toUpperCase()}. ${sosStaffLine(incident)} If you are in danger, call 112.`,
      });
    } catch (err: unknown) {
      // Never pretend an alert went out when it didn't.
      const reason =
        err instanceof Error && err.message ? err.message : "Could not reach the server.";
      toast.error("Alert NOT sent", {
        description: `${reason} Call 112 now using the button above.`,
        duration: 15000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShareLocationWhatsApp = () => {
    const locationLine = hasLocation
      ? `My location: https://maps.google.com/?q=${coords.latitude},${coords.longitude}`
      : "My phone could not get a GPS location. Please call me.";
    const text = encodeURIComponent(
      `🚨 EMERGENCY SOS from GreenRide:\nI need immediate assistance.\n${locationLine}\nRide status: ${
        currentBooking ? "On a GreenRide trip" : "Not on a ride"
      }`,
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  };

  const handleCopyLocation = async () => {
    if (!hasLocation) {
      toast.error("No GPS location yet", {
        description: "Turn on location for this app, then try again.",
      });
      return;
    }
    const text = `GreenRide SOS Location: https://maps.google.com/?q=${coords.latitude},${coords.longitude}`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Location link copied to clipboard");
    } catch {
      toast.error("Couldn't copy", { description: text });
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-36 px-1">
      {/* 1. Header Navigation Bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          onClick={() => window.history.back()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-card/80 px-3 py-1.5 text-xs font-semibold text-foreground shadow-xs hover:bg-accent active:scale-95 transition-all touch-manipulation"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="gap-1.5 border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400"
          >
            <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
            Priority Safety Hub
          </Badge>
          <Badge
            variant="outline"
            className="hidden sm:inline-flex gap-1.5 border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Not a 24/7 service: in danger call 112
          </Badge>
        </div>
      </div>

      {/* 2. Direct 1-Tap Emergency Speed Dials (Top Priority) */}
      <div className="rounded-3xl border border-border/70 bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 text-rose-500" /> Instant Emergency Helplines (1-Tap Call)
          </span>
          <span className="text-[10px] text-muted-foreground">Toll-Free</span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Campus security number: not yet confirmed by LJ, so it is not listed here. Use 112.
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href="tel:112"
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-center transition-all active:scale-95 hover:bg-rose-500/15 touch-manipulation"
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500 text-white shadow-xs">
              <Siren className="h-5 w-5 animate-pulse" />
            </div>
            <span className="text-xs font-bold text-rose-700 dark:text-rose-300">Police 112</span>
            <span className="text-[10px] text-muted-foreground">National Helpline</span>
          </a>

          <a
            href="tel:108"
            className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-center transition-all active:scale-95 hover:bg-amber-500/15 touch-manipulation"
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-500 text-white shadow-xs">
              <HeartPulse className="h-5 w-5" />
            </div>
            <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
              Ambulance 108
            </span>
            <span className="text-[10px] text-muted-foreground">Medical Aid</span>
          </a>
        </div>
      </div>

      {/* 3. Centerpiece: Tactile Emergency SOS Trigger */}
      <div className="relative overflow-hidden rounded-3xl border border-rose-500/30 bg-gradient-to-b from-rose-500/[0.04] via-card to-card p-6 shadow-md text-center">
        {activeIncident && isOpenIncident(activeIncident) ? (
          <div className="space-y-4 py-2">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-destructive/15 text-destructive animate-pulse">
              <AlertTriangle className="h-8 w-8" />
            </div>

            <div>
              <Badge className="bg-destructive text-white text-xs tracking-wider uppercase px-3 py-1 font-bold">
                ALERT ACTIVE · {activeIncident.emergencyStatus.toUpperCase()}
              </Badge>
              <h2 className="mt-2 text-xl font-black tracking-tight text-destructive">
                SOS alert recorded
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Incident Reference:{" "}
                <span className="font-mono font-bold text-foreground">
                  #{activeIncident._id.slice(-6).toUpperCase()}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-secondary/60 p-3.5 text-left text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Category:</span>
                <span className="font-semibold capitalize text-foreground">
                  {activeIncident.emergencyType.replace("_", " ")}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Raised at:</span>
                <span className="font-semibold text-foreground">
                  {new Date(activeIncident.createdAt).toLocaleTimeString()}
                </span>
              </div>
              <div className="flex justify-between items-center text-primary">
                <span>GPS Location:</span>
                <span className="font-mono font-medium">
                  {activeIncident.currentLocation
                    ? `${activeIncident.currentLocation.location.coordinates[1].toFixed(4)}, ${activeIncident.currentLocation.location.coordinates[0].toFixed(4)}`
                    : "Not sent (no GPS)"}
                </span>
              </div>
            </div>

            <SosStatusPanel incident={activeIncident} />

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <a href="tel:112" className="flex-1">
                <Button className="w-full gap-2 rounded-xl bg-destructive hover:bg-destructive/90 text-white font-bold h-11">
                  <Phone className="h-4 w-4" /> Call 112 now
                </Button>
              </a>
              <Button
                variant="outline"
                onClick={handleShareLocationWhatsApp}
                className="gap-2 rounded-xl h-11 border-border/80 font-semibold"
              >
                <Share2 className="h-4 w-4 text-emerald-600" /> Share via WhatsApp
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            {activeIncident ? (
              // A closed alert stays visible for reference, but never blocks raising a new one.
              <div className="mb-5 w-full space-y-2 text-left">
                <div className="text-xs font-semibold text-muted-foreground">
                  Your last SOS alert
                </div>
                <SosStatusPanel incident={activeIncident} />
              </div>
            ) : null}
            <div className="text-center mb-5">
              <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
                Emergency SOS
              </h1>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
                Tap to alert GreenRide safety staff (Safety Operators and System Admins), with your
                location if your phone shares it. In danger, call 112 first.
              </p>
            </div>

            {/* Glowing Tactile Circular SOS Button */}
            <motion.button
              disabled={isSubmitting}
              onPointerDown={() => setHolding(true)}
              onPointerUp={() => setHolding(false)}
              onPointerLeave={() => setHolding(false)}
              onClick={handleTriggerSOS}
              whileTap={{ scale: 0.94 }}
              className={`relative grid h-48 w-48 sm:h-56 sm:w-56 place-items-center rounded-full text-white shadow-[0_20px_60px_-15px_rgba(239,68,68,0.7)] transition-all touch-manipulation select-none ${
                isSubmitting
                  ? "opacity-70 cursor-not-allowed"
                  : "cursor-pointer active:shadow-inner"
              }`}
              style={{
                background:
                  "radial-gradient(circle at 35% 35%, #f87171 0%, #dc2626 55%, #991b1b 100%)",
              }}
              aria-label="Trigger Emergency SOS"
            >
              {/* Radar pulse ripples */}
              {[0, 0.45, 0.9].map((delay) => (
                <motion.span
                  key={delay}
                  className="absolute inset-0 rounded-full border-2 border-red-400 pointer-events-none"
                  animate={{ scale: [1, 1.3, 1], opacity: [0.65, 0, 0.65] }}
                  transition={{ duration: 2, repeat: Infinity, delay }}
                />
              ))}

              <motion.div
                animate={{ scale: holding ? 1.08 : 1 }}
                transition={{ duration: 0.2 }}
                className="relative grid place-items-center gap-1 text-center"
              >
                <ShieldAlert className="h-11 w-11 drop-shadow-md" />
                <span className="text-3xl font-black tracking-wider drop-shadow-sm">SOS</span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
                  {isSubmitting ? "Broadcasting…" : "Tap to Trigger"}
                </span>
              </motion.div>
            </motion.button>

            {/* Live GPS Chip */}
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/90 px-3.5 py-1.5 text-xs text-muted-foreground shadow-xs">
              <Navigation className="h-3.5 w-3.5 text-primary animate-pulse" />
              <span className="font-medium text-foreground">{gpsStatus}</span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Active Ride Context / Standalone Campus Safety Banner */}
      {!(activeIncident && isOpenIncident(activeIncident)) && (
        <div className="rounded-3xl border border-border/70 bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-foreground">
            <span className="flex items-center gap-1.5">
              <Car className="h-4 w-4 text-primary" />
              {currentBooking ? "Connected Campus Ride" : "Not on a ride"}
            </span>
            {currentBooking && (
              <Badge
                variant="outline"
                className="border-primary/40 bg-emerald-soft text-primary text-[10px] uppercase font-bold"
              >
                {currentBooking.bookingStatus}
              </Badge>
            )}
          </div>

          {currentBooking ? (
            <div className="rounded-2xl border border-border/60 bg-secondary/50 p-3 text-xs space-y-1.5">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span>
                  {currentBooking.rideId.source.address} &rarr;{" "}
                  {currentBooking.rideId.destination.address}
                </span>
              </div>
              <div className="text-muted-foreground flex justify-between items-center text-[11px] pt-0.5">
                <span>
                  Driver:{" "}
                  <strong className="text-foreground">
                    {currentBooking.rideId.driverId?.fullName || "Assigned Driver"}
                  </strong>
                </span>
                <span>
                  Vehicle:{" "}
                  <strong className="text-foreground">
                    {currentBooking.rideId.vehicleId?.model || "Verified Vehicle"}
                  </strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-secondary/40 p-3 text-xs text-muted-foreground leading-relaxed">
              <p className="font-medium text-foreground">SOS without a ride</p>
              <p className="text-[11px] mt-0.5">
                You're not on a booked ride right now. SOS will still alert GreenRide safety staff
                with your account details and your GPS location (if your phone shares it).
              </p>
            </div>
          )}

          {/* Quick Category Chips */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-2">
              Select Incident Nature (Optional)
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {EMERGENCY_CATEGORIES.map((cat) => {
                const isSelected = emergencyType === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEmergencyType(cat.id)}
                    className={`rounded-xl border p-2 text-left text-xs font-semibold transition-all touch-manipulation ${
                      isSelected
                        ? "border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 shadow-xs"
                        : "border-border/70 bg-card text-muted-foreground hover:bg-secondary/60"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5. Quick Emergency Actions (Share Location + Beacon) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button
          onClick={handleShareLocationWhatsApp}
          variant="outline"
          className="h-12 w-full gap-2 rounded-2xl border-emerald-500/40 bg-card text-xs font-semibold text-foreground shadow-xs hover:bg-emerald-500/10 active:scale-95 touch-manipulation"
        >
          <Share2 className="h-4 w-4 text-emerald-600" />
          <span>Share GPS via WhatsApp to Family</span>
        </Button>

        <Button
          onClick={handleCopyLocation}
          variant="outline"
          className="h-12 w-full gap-2 rounded-2xl border-border/80 bg-card text-xs font-semibold text-foreground shadow-xs hover:bg-secondary active:scale-95 touch-manipulation"
        >
          <Copy className="h-4 w-4 text-primary" />
          <span>Copy Live Coordinates Link</span>
        </Button>
      </div>

      {/* 6. Campus Safety Protocol Footer Note */}
      <div className="rounded-3xl border border-border/60 bg-card/60 p-4 text-[11px] text-muted-foreground space-y-1.5 leading-relaxed">
        <div className="font-semibold text-foreground flex items-center gap-1.5 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" /> How GreenRide SOS works
        </div>
        <p>
          Every SOS is recorded and shown to GreenRide safety staff (Safety Operators and System
          Admins) with your name, phone and location if your phone shares it. The status above shows
          only what has actually happened. GreenRide is not a 24/7 emergency service: in a
          life-threatening emergency, call 112 first.
        </p>
      </div>
    </div>
  );
}
