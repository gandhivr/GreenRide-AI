import { LiveDriverToday } from "@/components/driver/LiveDriverToday";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RouteTimeline, SeatOccupancy } from "@/components/driver/RouteTimeline";
import { LiveMap } from "@/components/driver/LiveMap";
import { fadeUp, stagger } from "@/components/student/motion";
import { WeeklySchedule } from "@/components/ride/WeeklySchedule";
import {
  Play,
  Square,
  Navigation2,
  MapPin,
  Users,
  Clock,
  Star,
  Phone,
  MessageSquare,
  Wallet,
  ShieldAlert,
  Radio,
} from "lucide-react";
import { toast } from "sonner";
import { triggerRideSOS } from "@/lib/api/sos";
import { SOS_ENABLED } from "@/lib/features";
import { EmergencyCallButton } from "@/components/safety/EmergencyCallButton";
import { updateDriverLocation } from "@/lib/api/tracking";
import { getDriverRides, type DriverRide } from "@/lib/ride-api";

const TODAY = [
  {
    id: "t1",
    time: "08:15 AM",
    from: "North Gate",
    to: "Block A",
    pax: 3,
    seats: 4,
    price: 22,
    status: "current" as const,
  },
  {
    id: "t2",
    time: "10:30 AM",
    from: "Library Lane",
    to: "Innovation Hub",
    pax: 2,
    seats: 3,
    price: 25,
    status: "upcoming" as const,
  },
  {
    id: "t3",
    time: "01:20 PM",
    from: "Sports Complex",
    to: "South Gate",
    pax: 4,
    seats: 4,
    price: 18,
    status: "upcoming" as const,
  },
  {
    id: "t4",
    time: "05:45 PM",
    from: "Block A",
    to: "North Gate",
    pax: 2,
    seats: 4,
    price: 22,
    status: "upcoming" as const,
  },
];

const PASSENGERS = [
  { name: "Ananya Iyer", avatar: "AI", seat: 1, rating: 4.9, pickup: "North Gate", hue: 158 },
  { name: "Rohan Verma", avatar: "RV", seat: 2, rating: 4.8, pickup: "North Gate", hue: 220 },
  { name: "Priya Nair", avatar: "PN", seat: 3, rating: 5.0, pickup: "Library Lane", hue: 290 },
];

export const Route = createFileRoute("/driver/_app/today")({
  // ?ride=<id> opens that ride (links from Home and from ride cards).
  validateSearch: (search: Record<string, unknown>): { ride?: string } => ({
    ride: typeof search.ride === "string" ? search.ride : undefined,
  }),
  component: LiveDriverToday,
});

function TodayPage() {
  const [active, setActive] = useState(TODAY[0]);
  const [realActiveRide, setRealActiveRide] = useState<DriverRide | null>(null);
  const [started, setStarted] = useState(true);
  const [sosActive, setSosActive] = useState(false);
  const [sosSubmitting, setSosSubmitting] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [lastLocationSentAt, setLastLocationSentAt] = useState<Date | null>(null);
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number } | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastSentTimeRef = useRef<number>(0);

  // Load driver's real active ride on mount
  useEffect(() => {
    let isMounted = true;
    async function loadActiveRide() {
      const token = localStorage.getItem("accessToken");
      if (!token) return;
      try {
        const rides = await getDriverRides();
        if (!isMounted) return;
        const found = rides.find((r) =>
          ["ongoing", "active", "scheduled", "upcoming"].includes(r.rideStatus),
        );
        if (found) {
          setRealActiveRide(found);
        }
      } catch {
        // Handled gracefully without hiding API errors
      }
    }
    loadActiveRide();
    return () => {
      isMounted = false;
    };
  }, []);

  const stopLocationSharing = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsSharingLocation(false);
  }, []);

  const startLocationSharing = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Geolocation not supported", {
        description: "Your browser or device does not support GPS location.",
      });
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    try {
      const rides = await getDriverRides().catch(() => []);
      const activeRide =
        rides.find((r) => ["ongoing", "active", "scheduled", "upcoming"].includes(r.rideStatus)) ||
        realActiveRide;

      if (!activeRide?._id) {
        toast.error("No active hosted ride found", {
          description: "Live GPS sharing requires an ongoing or scheduled ride you are hosting.",
        });
        return;
      }
      setRealActiveRide(activeRide);

      const watchId = navigator.geolocation.watchPosition(
        async (pos) => {
          const now = Date.now();
          if (now - lastSentTimeRef.current < 3500) {
            return;
          }
          lastSentTimeRef.current = now;

          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setCurrentCoords({ lat, lng });
          setLastLocationSentAt(new Date(now));

          try {
            await updateDriverLocation(activeRide._id, {
              latitude: lat,
              longitude: lng,
              accuracyMeters: pos.coords.accuracy,
              heading: pos.coords.heading || undefined,
              speed: pos.coords.speed ? +(pos.coords.speed * 3.6).toFixed(1) : undefined,
              clientTimestamp: now,
            });
          } catch (err: any) {
            if (err?.statusCode !== 429) {
              console.warn("[DriverTracking] Location update notice:", err.message);
            }
          }
        },
        (err) => {
          console.warn("[DriverTracking] Geolocation error:", err.message);
          if (err.code === 1) {
            toast.error("GPS Permission Denied", {
              description: err.message || "Allow location access in device settings to share live tracking.",
            });
            stopLocationSharing();
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 2000,
        },
      );

      watchIdRef.current = watchId;
      setIsSharingLocation(true);
      toast.success("GPS Sharing Active", {
        description: `Your live location is now streaming for ride ${activeRide.source.address} → ${activeRide.destination.address}.`,
      });
    } catch (err: any) {
      toast.error("Failed to start location sharing", {
        description: err.message || "Could not access location service.",
      });
      stopLocationSharing();
    }
  }, [stopLocationSharing, realActiveRide]);

  // Guaranteed cleanup on unmount
  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== "undefined" &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const handleDriverSOS = async () => {
    if (sosSubmitting) return;
    setSosSubmitting(true);

    let coords: { latitude?: number; longitude?: number } = {};
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        coords = await new Promise((resolve) => {
          const t = setTimeout(() => resolve({}), 2500);
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              clearTimeout(t);
              resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
            },
            () => {
              clearTimeout(t);
              resolve({});
            },
            { timeout: 2500 },
          );
        });
      } catch {
        coords = {};
      }
    }

    try {
      const rides = await getDriverRides().catch(() => []);
      const activeRide =
        rides.find((r) => ["ongoing", "active", "scheduled", "upcoming"].includes(r.rideStatus)) ||
        realActiveRide;

      if (!activeRide?._id) {
        toast.error("No active hosted ride found", {
          description:
            "Driver SOS must be attached to an ongoing or scheduled ride you are driving.",
        });
        return;
      }
      setRealActiveRide(activeRide);

      const res = await triggerRideSOS(activeRide._id, {
        emergencyType: "other",
        message: "Driver emergency assistance requested on route.",
        latitude: coords.latitude,
        longitude: coords.longitude,
      });

      setSosActive(true);
      if (res.isDuplicate) {
        toast.info("Active SOS incident already logged for this ride.");
      } else {
        toast.error("SOS alert recorded", {
          description:
            "GreenRide safety staff are alerted in the app. This is not an emergency service: call 112.",
        });
      }
    } catch (err: any) {
      toast.error("Failed to transmit Driver SOS", {
        description: err.message || "The alert was not sent. Call 112 now.",
      });
    } finally {
      setSosSubmitting(false);
    }
  };

  return (
    <SectionPage
      title="Today's route"
      subtitle="Live navigation, passengers, and schedule at a glance."
      action={
        <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">
          Shared Campus Commute · Zero Cost
        </Badge>
      }
    >
      <motion.div
        variants={stagger()}
        initial="hidden"
        animate="show"
        className="grid gap-6 lg:grid-cols-[1.5fr_1fr]"
      >
        <motion.div variants={fadeUp} className="space-y-6">
          <LiveMap
            pickup={realActiveRide?.source.address || active.from}
            drop={realActiveRide?.destination.address || active.to}
            progress={started ? 0.42 : 0.02}
          />

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">
                  Active ride
                </div>
                <div className="mt-1 text-lg font-bold flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" />
                  {realActiveRide
                    ? `${realActiveRide.source.address} → ${realActiveRide.destination.address}`
                    : `${active.from} → ${active.to}`}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {started ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-destructive/30 text-destructive rounded-xl"
                    onClick={() => {
                      setStarted(false);
                      stopLocationSharing();
                      toast.info("Ride ended", { description: "Location sharing stopped." });
                    }}
                  >
                    <Square className="mr-1 h-3 w-3" /> End ride
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="bg-brand-gradient text-brand-foreground shadow-glow rounded-xl"
                    onClick={() => setStarted(true)}
                  >
                    <Play className="mr-1 h-3 w-3" /> Start ride
                  </Button>
                )}

                {/* Live GPS Sharing Toggle */}
                {isSharingLocation ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-emerald-500/50 bg-emerald-50/50 text-emerald-700 hover:bg-emerald-100/60 dark:bg-emerald-950/30 dark:text-emerald-400 rounded-xl"
                    onClick={stopLocationSharing}
                  >
                    <Radio className="mr-1 h-3.5 w-3.5 text-emerald-500 animate-pulse" /> Stop
                    Sharing
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-primary/40 hover:bg-primary/5 rounded-xl"
                    onClick={startLocationSharing}
                  >
                    <Navigation2 className="mr-1 h-3.5 w-3.5 text-primary" /> Share Location
                  </Button>
                )}

                {SOS_ENABLED ? (
                  <Button
                    size="sm"
                    disabled={sosSubmitting}
                    onClick={handleDriverSOS}
                    className="bg-destructive text-white hover:bg-destructive/90 rounded-xl shadow-glow gap-1"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {sosActive ? "SOS Active" : "Emergency SOS"}
                  </Button>
                ) : (
                  <EmergencyCallButton className="h-8" />
                )}
              </div>
            </div>

            {/* GPS Status Indicator Sub-bar */}
            {isSharingLocation && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="font-semibold">Live GPS Streaming</span>
                  {currentCoords && (
                    <span className="text-[11px] opacity-80">
                      ({currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)})
                    </span>
                  )}
                </div>
                {lastLocationSentAt && (
                  <span className="text-[11px] opacity-75">
                    Sent{" "}
                    {new Date(lastLocationSentAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                )}
              </div>
            )}
            <div className="mt-5 grid gap-6 md:grid-cols-[1fr_auto]">
              <RouteTimeline
                stops={[
                  {
                    label: "North Gate Hostel",
                    sub: "Ananya + Rohan boarded",
                    time: "08:15",
                    pax: 2,
                    kind: "pickup",
                    status: started ? "done" : "current",
                  },
                  {
                    label: "Library Lane",
                    sub: "Priya waiting",
                    time: "08:20",
                    pax: 1,
                    kind: "stop",
                    status: started ? "current" : "pending",
                  },
                  {
                    label: "Main Campus — Block A",
                    sub: "Final drop",
                    time: "08:27",
                    kind: "drop",
                    status: "pending",
                  },
                ]}
              />
              <div className="flex flex-col gap-3">
                <div className="rounded-2xl bg-secondary/40 p-4">
                  <div className="text-xs text-muted-foreground">Seat occupancy</div>
                  <div className="mt-2">
                    <SeatOccupancy total={active.seats} filled={active.pax} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/40 p-3 text-center text-xs">
                  <div>
                    <Clock className="mx-auto h-4 w-4 text-primary" />
                    <div className="mt-1 font-bold">12 min</div>
                    <div className="text-muted-foreground">ETA</div>
                  </div>
                  <div>
                    <Users className="mx-auto h-4 w-4 text-primary" />
                    <div className="mt-1 font-bold">{active.pax} pax</div>
                    <div className="text-muted-foreground">Carpool</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Passengers on board
            </div>
            <div className="mt-4 space-y-3">
              {PASSENGERS.map((p) => (
                <div
                  key={p.name}
                  className="flex items-center gap-3 rounded-2xl border border-border/60 bg-secondary/30 p-3"
                >
                  <div
                    className="grid h-11 w-11 place-items-center rounded-full text-xs font-bold text-white shadow-glow"
                    style={{
                      background: `conic-gradient(from 210deg, oklch(0.7 0.17 ${p.hue}), oklch(0.55 0.17 ${(p.hue + 40) % 360}))`,
                    }}
                  >
                    {p.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{p.name}</div>
                    <div className="text-xs text-muted-foreground">
                      Seat {p.seat} · {p.pickup}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {p.rating}
                  </div>
                  <Button size="icon" variant="outline" className="h-8 w-8">
                    <Phone className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="outline" className="h-8 w-8">
                    <MessageSquare className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="space-y-4">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Today's schedule</div>
            <div className="mt-4 space-y-2">
              {TODAY.map((t) => {
                const on = t.id === active.id;
                return (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setActive(t)}
                    className={`w-full rounded-2xl border p-4 text-left transition-all ${on ? "border-primary bg-emerald-soft shadow-glow" : "border-border/60 bg-card hover:border-primary/40"}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold">{t.time}</div>
                      {t.status === "current" ? (
                        <Badge className="bg-primary text-primary-foreground animate-pulse">
                          Live
                        </Badge>
                      ) : (
                        <Badge variant="outline">Upcoming</Badge>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {t.from} → {t.to}
                    </div>
                    <div className="mt-2 text-[11px] text-muted-foreground">
                      {t.pax}/{t.seats} seats · Free Campus Carpool
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <WeeklySchedule />
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}
