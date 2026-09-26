import { createFileRoute } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LiveMap } from "@/components/realtime/LiveMap";
import { ShieldAlert, Phone, Users, HeartPulse, Building2, AlertTriangle, CheckCircle2, Clock, Navigation } from "lucide-react";
import { toast } from "sonner";
import { triggerRideSOS, SOSIncident } from "@/lib/api/sos";
import { apiRequest } from "@/lib/ride-api";

export const Route = createFileRoute("/student/_app/sos")({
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

const EMERGENCY_TYPES = [
  { id: "other", label: "General Emergency / Safety Concern" },
  { id: "unsafe_driving", label: "Unsafe or Reckless Driving" },
  { id: "harassment", label: "Harassment or Discomfort" },
  { id: "medical", label: "Medical Assistance Required" },
  { id: "accident", label: "Vehicle Accident / Breakdown" },
  { id: "route_deviation", label: "Severe Route Deviation" },
];

function SOSPage() {
  const [holding, setHolding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeIncident, setActiveIncident] = useState<SOSIncident | null>(null);
  const [eligibleBookings, setEligibleBookings] = useState<PassengerBooking[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string>("");
  const [emergencyType, setEmergencyType] = useState<string>("other");
  const [message, setMessage] = useState<string>("");
  const [gpsStatus, setGpsStatus] = useState<string>("Ready to capture GPS");

  // Load user's bookings to automatically bind the active or upcoming ride
  useEffect(() => {
    async function loadBookings() {
      try {
        const bookings = await apiRequest<PassengerBooking[]>("/bookings/my");
        if (Array.isArray(bookings)) {
          const eligible = bookings.filter(
            (b) => b.rideId && ["confirmed", "ongoing"].includes(b.bookingStatus) && !["cancelled", "completed", "expired"].includes(b.rideId.rideStatus)
          );
          setEligibleBookings(eligible);
          if (eligible.length > 0) {
            setSelectedBookingId(eligible[0]._id);
          }
        }
      } catch (err: any) {
        // Fallback gracefully without breaking page
      }
    }
    loadBookings();
  }, []);

  const currentBooking = eligibleBookings.find((b) => b._id === selectedBookingId) || eligibleBookings[0];

  const handleTriggerSOS = async () => {
    if (isSubmitting) return;

    if (!currentBooking) {
      toast.error("No eligible active ride found", {
        description: "Emergency SOS must be linked to your confirmed or ongoing campus ride.",
      });
      return;
    }

    setIsSubmitting(true);
    setGpsStatus("Requesting location snapshot…");

    // Acquire location snapshot non-blockingly with 3-second timeout
    let coords: { latitude?: number; longitude?: number; accuracyMeters?: number } = {};
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        coords = await new Promise((resolve) => {
          const timer = setTimeout(() => {
            setGpsStatus("Location timeout. Submitting without coordinates.");
            resolve({});
          }, 3000);

          navigator.geolocation.getCurrentPosition(
            (pos) => {
              clearTimeout(timer);
              setGpsStatus("Location snapshot acquired.");
              resolve({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracyMeters: pos.coords.accuracy,
              });
            },
            () => {
              clearTimeout(timer);
              setGpsStatus("Location permission denied. Proceeding without GPS.");
              resolve({});
            },
            { enableHighAccuracy: true, timeout: 3000, maximumAge: 10000 }
          );
        });
      } catch {
        coords = {};
      }
    }

    try {
      const response = await triggerRideSOS(currentBooking.rideId._id, {
        emergencyType,
        message: message.trim() || undefined,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyMeters: coords.accuracyMeters,
      });

      setActiveIncident(response.incident);
      if (response.isDuplicate) {
        toast.info("Existing Active SOS Retrieved", {
          description: `Reference: #${response.incident._id.slice(-6).toUpperCase()} is already active.`,
        });
      } else {
        toast.error("Emergency incident recorded", {
          description: "Your SOS is available to campus administrators. Call emergency services if you need urgent help.",
        });
      }
    } catch (err: any) {
      toast.error("Failed to register SOS", {
        description: err.message || "Please call Campus Security directly using the phone lines below.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SectionPage
      title="Emergency SOS"
      subtitle="Immediate safety response system for active campus rides."
      action={<Badge variant="outline" className="border-destructive/40 text-destructive font-semibold">Priority Safety Channel</Badge>}
    >
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Left Column: Big SOS Action & Controls */}
        <div className="space-y-6">
          <div className="grid place-items-center rounded-3xl border border-border/60 bg-card p-8 shadow-elegant relative overflow-hidden">
            {activeIncident ? (
              <div className="w-full text-center space-y-4 py-4">
                <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-destructive/10 text-destructive animate-pulse">
                  <AlertTriangle className="h-10 w-10" />
                </div>
                <div>
                  <Badge className="bg-destructive text-white text-xs tracking-wider uppercase">
                    {activeIncident.emergencyStatus.toUpperCase()}
                  </Badge>
                  <h3 className="mt-2 text-xl font-black text-destructive">Emergency SOS Active</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Incident Ref: <span className="font-mono font-bold text-foreground">#{activeIncident._id.slice(-8).toUpperCase()}</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-border/60 bg-secondary/50 p-4 text-left text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status:</span>
                    <span className="font-semibold uppercase text-destructive">{activeIncident.emergencyStatus}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Type:</span>
                    <span className="font-semibold capitalize">{activeIncident.emergencyType.replace("_", " ")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reported:</span>
                    <span className="font-semibold">{new Date(activeIncident.createdAt).toLocaleTimeString()}</span>
                  </div>
                  {activeIncident.acknowledgedAt && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Acknowledged:</span>
                      <span className="font-semibold">Yes by Security Admin</span>
                    </div>
                  )}
                  {activeIncident.currentLocation && (
                    <div className="flex justify-between text-primary">
                      <span>GPS Snapshot:</span>
                      <span className="font-mono">{activeIncident.currentLocation.location.coordinates.join(", ")}</span>
                    </div>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">
                  Your incident is recorded. Delivery to emergency contacts is not confirmed here. Call emergency services if you need urgent help.
                </p>
              </div>
            ) : (
              <>
                <motion.button
                  disabled={isSubmitting}
                  onPointerDown={() => setHolding(true)}
                  onPointerUp={() => setHolding(false)}
                  onPointerLeave={() => setHolding(false)}
                  onClick={handleTriggerSOS}
                  whileTap={{ scale: 0.95 }}
                  className={`relative grid h-60 w-60 place-items-center rounded-full text-white shadow-[0_30px_80px_-20px_rgba(239,68,68,0.6)] ${
                    isSubmitting ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                  }`}
                  style={{ background: "radial-gradient(circle at 30% 30%, #f87171, #dc2626 60%, #991b1b)" }}
                >
                  {[0, 0.4, 0.8].map((d) => (
                    <motion.span
                      key={d}
                      className="absolute inset-0 rounded-full border-2 border-red-400"
                      animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0, 0.6] }}
                      transition={{ duration: 1.8, repeat: Infinity, delay: d }}
                    />
                  ))}
                  <motion.span
                    animate={{ scale: holding ? [1, 1.1, 1] : 1 }}
                    transition={{ duration: 0.6, repeat: holding ? Infinity : 0 }}
                    className="relative grid place-items-center gap-1.5 text-center"
                  >
                    <ShieldAlert className="h-12 w-12" />
                    <span className="text-2xl font-black tracking-widest">SOS</span>
                    <span className="text-xs font-medium text-white/90">
                      {isSubmitting ? "Transmitting…" : "Tap to Trigger"}
                    </span>
                  </motion.span>
                </motion.button>

                <div className="mt-6 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                    <Navigation className="h-3 w-3 text-primary" />
                    <span>{gpsStatus}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Ride Context & Incident Type Selector */}
          {!activeIncident && (
            <div className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant space-y-4">
              <div className="text-sm font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" /> Connected Ride
              </div>

              {eligibleBookings.length > 0 ? (
                <div className="space-y-3">
                  {eligibleBookings.length > 1 && (
                    <select
                      value={selectedBookingId}
                      onChange={(e) => setSelectedBookingId(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background p-2.5 text-xs font-medium"
                    >
                      {eligibleBookings.map((b) => (
                        <option key={b._id} value={b._id}>
                          Ride {b.rideId._id.slice(-6)} ({b.rideId.source.address} → {b.rideId.destination.address})
                        </option>
                      ))}
                    </select>
                  )}

                  {currentBooking && (
                    <div className="rounded-2xl bg-secondary/50 p-3.5 text-xs space-y-1">
                      <div className="font-semibold text-foreground">
                        {currentBooking.rideId.source.address} &rarr; {currentBooking.rideId.destination.address}
                      </div>
                      <div className="text-muted-foreground flex justify-between pt-1">
                        <span>Driver: {currentBooking.rideId.driverId?.fullName || "Assigned Driver"}</span>
                        <span>Status: <strong className="uppercase">{currentBooking.bookingStatus}</strong></span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-secondary/40 p-4 text-xs text-muted-foreground">
                  No active or upcoming confirmed campus rides detected on your account. SOS alerts require an active ride context.
                </div>
              )}

              {/* Emergency Category */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Emergency Category</label>
                <select
                  value={emergencyType}
                  onChange={(e) => setEmergencyType(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-xs font-medium"
                >
                  {EMERGENCY_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Message */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Additional Details (Optional)</label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="e.g. Car is stopped near north perimeter gate"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background p-2.5 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Campus Emergency Lines & Info */}
        <div className="space-y-4">
          <div className="text-sm font-semibold tracking-wide text-muted-foreground uppercase text-xs">
            Direct Emergency Helplines
          </div>

          <ContactRow icon={Building2} name="LJ Campus Security Command" phone="079 2689 0383" tone="brand" />
          <ContactRow icon={Users} name="Campus Student Grievance / Safety" phone="079 2689 0384" />
          <ContactRow icon={Phone} name="Police Control Room" phone="100" tone="danger" />
          <ContactRow icon={HeartPulse} name="Ambulance / Medical Emergency" phone="108" tone="danger" />

          <div className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant text-xs space-y-2 text-muted-foreground">
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" /> Safety Protocol Guarantee
            </div>
            <p>
              Triggering SOS immediately stores an immutable safety audit incident in GreenRide AI. Campus administration and safety officers receive instant notifications with your ride details.
            </p>
            <p className="text-[11px]">
              Coordinates are shared only with authorized security officers. If GPS is unavailable, your scheduled route and driver details are still transmitted.
            </p>
          </div>
        </div>
      </div>
    </SectionPage>
  );
}

function ContactRow({ icon: Icon, name, phone, tone }: { icon: any; name: string; phone: string; tone?: "brand" | "danger" }) {
  const toneCls =
    tone === "brand"
      ? "bg-brand-gradient text-white"
      : tone === "danger"
      ? "bg-destructive/10 text-destructive"
      : "bg-emerald-soft text-primary";

  return (
    <motion.div
      whileHover={{ y: -2 }}
      className="flex items-center gap-3 rounded-3xl border border-border/60 bg-card p-4 shadow-elegant"
    >
      <div className={`grid h-10 w-10 place-items-center rounded-2xl ${toneCls}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold truncate">{name}</div>
        <div className="text-xs text-muted-foreground">{phone}</div>
      </div>
      <a href={`tel:${phone.replace(/\s+/g, "")}`}>
        <Button size="sm" variant="outline" className="rounded-xl">
          <Phone className="mr-1.5 h-3.5 w-3.5" /> Call
        </Button>
      </a>
    </motion.div>
  );
}
