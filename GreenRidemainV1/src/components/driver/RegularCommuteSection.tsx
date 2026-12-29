import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { LocationSearchInput } from "@/components/location/LocationSearchInput";
import { apiRequest, ApiRequestError, type RideVehicle } from "@/lib/ride-api";
import {
  useCampusConfig,
  gateOptions,
  permittedCampusIds,
  affiliationLabel,
  campusErrorText,
  AFFILIATION_UPDATED_EVENT,
  type Affiliation,
} from "@/lib/campus";
import {
  Clock,
  Calendar,
  MapPin,
  Car,
  CheckCircle2,
  Pause,
  Play,
  CalendarX,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Navigation,
  ArrowRight,
  Sun,
  Moon,
  ChevronRight,
  Edit3,
} from "lucide-react";
import { toast } from "sonner";

interface CommuteProfile {
  _id?: string;
  homeLocation?: {
    address: string;
    coordinates: [number, number];
  };
  collegeLocation?: {
    address: string;
    coordinates: [number, number];
    gateId?: string;
  };
  /** M5: the routine generates no rides until the campus is confirmed / a gate is chosen again. */
  needsAffiliationReview?: boolean;
  affiliationReviewReason?: "not_permitted" | "gate_unresolved" | null;
  morningDepartureTime?: string;
  eveningReturnTime?: string;
  activeDays?: number[];
  availableSeats?: number;
  vehicleId?: any;
  maxPickupRadiusMeters?: number;
  maxRouteDeviationKm?: number;
  preferredPickupAreas?: string[];
  isAutoPublishActive?: boolean;
}

const DAY_LABELS = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

export function RegularCommuteSection() {
  const [profile, setProfile] = useState<CommuteProfile | null>(null);
  const [template, setTemplate] = useState<any>(null);
  const [upcomingRides, setUpcomingRides] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<RideVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [skipDialogOpen, setSkipDialogOpen] = useState(false);
  const [skipDate, setSkipDate] = useState("");
  const [skipBusy, setSkipBusy] = useState(false);

  // Form state
  const [homeAddress, setHomeAddress] = useState("");
  const [homeLat, setHomeLat] = useState("");
  const [homeLng, setHomeLng] = useState("");

  // M5 (N19): the campus end is one of the gates the server lists (GET /api/geo/campus) - no
  // coordinates of our own. The old default here was 0.75 km from the gate the server used.
  const { config: campusConfig, error: campusError } = useCampusConfig();
  const [collegeGateId, setCollegeGateId] = useState("");
  const [affiliation, setAffiliation] = useState<Affiliation | null>(null);
  /**
   * Set by a 409 AFFILIATION_PENDING: the form is kept and the driver can save again later. `state`
   * follows that one request (a driver confirmed for another campus is still waiting for this one).
   */
  const [pending, setPending] = useState<{
    message: string;
    gateName?: string;
    campusId?: string;
    state: "waiting" | "confirmed" | "rejected";
  } | null>(null);
  const gates = gateOptions(campusConfig, permittedCampusIds(affiliation));
  const selectedGate = gates.find((g) => g.id === collegeGateId) || null;

  const [morningTime, setMorningTime] = useState("08:00");
  const [eveningTime, setEveningTime] = useState("16:30");
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [seats, setSeats] = useState(3);
  const [vehicleId, setVehicleId] = useState("");
  const [pickupRadius, setPickupRadius] = useState(2000);
  const [maxDeviation, setMaxDeviation] = useState(3);
  const [preferredAreas, setPreferredAreas] = useState("");

  // N61: seats must follow the chosen vehicle. A one-seat scooter can only ever offer one seat, so the
  // form caps and clamps to the selected vehicle's capacity instead of a fixed "3 seats max 6".
  const selectedVehicle = vehicles.find((v) => v._id === vehicleId) || null;
  const maxSeats = selectedVehicle?.seatCapacity ?? 6;

  const fetchProfileAndVehicles = async () => {
    setLoading(true);
    try {
      const [profileRes, vehRes, meRes] = await Promise.allSettled([
        apiRequest("/commute/profile", "GET"),
        apiRequest("/rides/vehicles", "GET"),
        apiRequest<{ user?: { affiliation?: Affiliation } }>("/auth/me", "GET"),
      ]);
      if (meRes.status === "fulfilled") setAffiliation(meRes.value?.user?.affiliation ?? null);

      if (vehRes.status === "fulfilled") {
        const val = vehRes.value as any;
        const vList = val?.vehicles || val?.data || (Array.isArray(val) ? val : []);
        setVehicles(vList);
        if (vList.length > 0 && !vehicleId) {
          setVehicleId(vList[0]._id);
        }
      }

      if (profileRes.status === "fulfilled") {
        const pVal = profileRes.value as any;
        // apiRequest already unwraps the response `data` field
        const data = pVal;
        if (data) {
          const { profile: p, template: t, upcomingRides: rides } = data;
          if (p) {
            setProfile(p);
            setTemplate(t);
            setUpcomingRides(rides || []);

            if (p.homeLocation) {
              setHomeAddress(p.homeLocation.address || "");
              if (p.homeLocation.coordinates) {
                setHomeLng(String(p.homeLocation.coordinates[0]));
                setHomeLat(String(p.homeLocation.coordinates[1]));
              }
            }
            if (p.collegeLocation?.gateId) setCollegeGateId(p.collegeLocation.gateId);
            if (p.morningDepartureTime) setMorningTime(p.morningDepartureTime);
            if (p.eveningReturnTime) setEveningTime(p.eveningReturnTime);
            if (Array.isArray(p.activeDays) && p.activeDays.length > 0)
              setSelectedDays(p.activeDays);
            if (p.availableSeats) setSeats(p.availableSeats);
            if (p.vehicleId)
              setVehicleId(typeof p.vehicleId === "string" ? p.vehicleId : p.vehicleId._id);
            if (p.maxPickupRadiusMeters) setPickupRadius(p.maxPickupRadiusMeters);
            if (p.maxRouteDeviationKm) setMaxDeviation(p.maxRouteDeviationKm);
            if (p.preferredPickupAreas?.length)
              setPreferredAreas(p.preferredPickupAreas.join(", "));
          }
        }
      }
    } catch (e: any) {
      console.error("Failed to load commute profile:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchProfileAndVehicles();
  }, []);

  // N61: when the selected vehicle can't seat the current value (e.g. switching to a 1-seat scooter),
  // clamp down so the routine isn't silently rejected for asking more seats than the vehicle has.
  useEffect(() => {
    const v = vehicles.find((x) => x._id === vehicleId);
    if (v && seats > v.seatCapacity) setSeats(v.seatCapacity);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicleId, vehicles]);

  /**
   * Refresh only the saved routine's summary (hold flag, upcoming rides). Never shows the spinner and
   * never re-seeds the form, so a live campus decision cannot wipe what the driver is editing.
   */
  const refreshSummary = async () => {
    try {
      const data = await apiRequest<{
        profile?: CommuteProfile | null;
        template?: unknown;
        upcomingRides?: unknown[];
      }>("/commute/profile", "GET");
      if (data?.profile) {
        setProfile(data.profile);
        setTemplate(data.template);
        setUpcomingRides(data.upcomingRides || []);
      }
    } catch (e) {
      console.error("Failed to refresh commute summary:", e);
    }
  };

  // M5: no gate chosen yet - preselect the first gate this driver may use (or the first gate).
  useEffect(() => {
    const options = gateOptions(campusConfig, permittedCampusIds(affiliation));
    if (collegeGateId || options.length === 0) return;
    setCollegeGateId((options.find((g) => g.permitted) || options[0]).id);
  }, [campusConfig, affiliation, collegeGateId]);

  // M5: a reviewer's decision arrives live; the form (and any pending notice) updates without a reload.
  useEffect(() => {
    const onUpdate = (e: Event) => {
      const next = (e as CustomEvent).detail as Affiliation | undefined;
      if (!next) return;
      setAffiliation(next);
      setPending((cur) => {
        if (!cur) return cur;
        const granted =
          next.status === "verified" &&
          (!cur.campusId || (next.campusIds ?? []).includes(cur.campusId));
        if (granted) {
          return {
            ...cur,
            state: "confirmed",
            message: "A reviewer confirmed your campus. Save your routine again to start it.",
          };
        }
        if (next.status === "verified") {
          return {
            ...cur,
            state: "rejected",
            message: "A reviewer did not approve this campus. Your confirmed campus is unchanged.",
          };
        }
        if (next.status === "unassigned") {
          return {
            ...cur,
            state: "rejected",
            message: `A reviewer did not confirm your campus${next.reason ? `: ${next.reason}` : "."}`,
          };
        }
        return cur;
      });
      void refreshSummary();
    };
    window.addEventListener(AFFILIATION_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(AFFILIATION_UPDATED_EVENT, onUpdate);
  }, []);

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort(),
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!homeLat || !homeLng || !homeAddress) {
      toast.error("Home Location Required", {
        description: "Please search and select your home starting point.",
      });
      return;
    }
    if (!selectedGate) {
      toast.error("Campus Gate Required", {
        description: "Choose the campus gate you commute to.",
      });
      return;
    }
    if (selectedDays.length === 0) {
      toast.error("Select Days", {
        description: "Please select at least one active commute day of the week.",
      });
      return;
    }
    if (!vehicleId) {
      toast.error("Vehicle Required", {
        description:
          "Please register and verify an approved vehicle before configuring regular commutes.",
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        homeAddress,
        homeLat: parseFloat(homeLat),
        homeLng: parseFloat(homeLng),
        collegeAddress: selectedGate.name,
        collegeLat: selectedGate.lat,
        collegeLng: selectedGate.lng,
        collegeGateId: selectedGate.id,
        morningDepartureTime: morningTime,
        eveningReturnTime: eveningTime,
        activeDays: selectedDays,
        availableSeats: Number(seats),
        vehicleId,
        maxPickupRadiusMeters: Number(pickupRadius),
        maxRouteDeviationKm: Number(maxDeviation),
        preferredPickupAreas: preferredAreas
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean),
      };

      const saved = await apiRequest<{ bookedRidesKept?: number }>(
        "/commute/profile",
        "POST",
        payload,
      );
      setPending(null);
      toast.success("Regular Commute Saved!", {
        description:
          "Your daily schedule is active and recurring rides are published automatically.",
      });
      if (saved?.bookedRidesKept)
        toast.warning(`Already booked rides with the old plan: ${saved.bookedRidesKept}`, {
          description: "They stay as the passengers booked them. Drive them, or cancel them on My Rides.",
          duration: 10000,
        });
      setEditing(false);
      void fetchProfileAndVehicles();
    } catch (err: any) {
      if (err instanceof ApiRequestError && err.code === "AFFILIATION_PENDING") {
        // M5: nothing was saved; the form stays as it is, and the request is in the reviewer queue.
        setPending({
          message: err.message,
          gateName: err.details?.requested?.gateName,
          campusId: err.details?.requested?.campusId,
          state: "waiting",
        });
        setAffiliation((cur) => ({
          ...(cur || {}),
          status: err.details?.affiliationStatus || "pending",
        }));
        return;
      }
      toast.error("Failed to Save Commute Routine", {
        description: campusErrorText(
          err?.code,
          err?.message || "Please check your network connection.",
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePause = async () => {
    if (!template?._id) return;
    const endpoint = `/commute/recurring-templates/${template._id}/${isPaused ? "resume" : "pause"}`;
    try {
      const { template: now } = await apiRequest<{ template?: { status?: string } }>(endpoint, "PATCH");
      // The server pauses it again at once while the driver or the vehicle is not approved.
      if (isPaused && now?.status === "PAUSED") {
        toast.error("Routine still paused", {
          description: "Your vehicle has to be approved before new rides can be created.",
        });
        return;
      }
      toast.success(isPaused ? "Commute Routine Resumed" : "Commute Routine Paused", {
        description: isPaused
          ? "Upcoming rides will now be automatically generated and discoverable."
          : "No new rides are created until you resume. Rides already listed stay open.",
      });
      void fetchProfileAndVehicles();
    } catch (err: any) {
      toast.error("Action Failed", { description: campusErrorText(err?.code, err?.message) });
    }
  };

  const handleSkipDate = async () => {
    if (!template?._id || !skipDate) return;
    setSkipBusy(true);
    try {
      await apiRequest(`/commute/recurring-templates/${template._id}/exception`, "POST", {
        date: skipDate,
        action: "skip",
      });
      // The server cancels the rides of that day, except one that a passenger has already booked.
      const left = await apiRequest<{ occurrences: { occurrenceDate?: string; rideStatus?: string }[] }>(
        `/commute/recurring-templates/${template._id}/occurrences`,
      ).catch(() => null);
      const booked = left?.occurrences.some(
        (r) => r.occurrenceDate === skipDate && r.rideStatus !== "cancelled",
      );
      if (booked)
        toast.warning(`You still have a booked ride on ${skipDate}`, {
          description: "A passenger is counting on it. Drive it, or cancel it on My Rides.",
          duration: 10000,
        });
      else
        toast.success(`Date Skipped: ${skipDate}`, {
          description: "No recurring rides will be generated or offered for this day.",
        });
      setSkipDialogOpen(false);
      setSkipDate("");
      void fetchProfileAndVehicles();
    } catch (err: any) {
      toast.error("Failed to Skip Date", { description: err?.message });
    } finally {
      setSkipBusy(false);
    }
  };

  const isConfigured = Boolean(profile?.homeLocation?.address);
  const isPaused = template?.status === "PAUSED";

  if (loading) {
    return (
      <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-elegant flex items-center justify-center gap-3">
        <RefreshCw className="h-5 w-5 animate-spin text-primary" />
        <span className="text-sm font-medium text-muted-foreground">
          Loading regular commute routine…
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-elegant space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" />
              My Regular Commute
            </h2>
            {isConfigured && (
              <Badge
                className={
                  isPaused
                    ? "bg-amber-500/10 text-amber-600 border-amber-500/30"
                    : "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                }
              >
                {isPaused ? "Paused" : "Auto-Generating Daily"}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure your routine once. GreenRide automatically generates your daily campus rides.
          </p>
        </div>

        {isConfigured && !editing && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={handleTogglePause}
              className="rounded-xl text-xs h-9"
            >
              {isPaused ? (
                <Play className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              ) : (
                <Pause className="h-3.5 w-3.5 mr-1 text-amber-600" />
              )}
              {isPaused ? "Resume" : "Pause"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSkipDialogOpen(true)}
              className="rounded-xl text-xs h-9"
            >
              <CalendarX className="h-3.5 w-3.5 mr-1 text-destructive" />
              Skip Date
            </Button>
            <Button
              size="sm"
              onClick={() => setEditing(true)}
              className="rounded-xl bg-brand-gradient text-brand-foreground font-bold text-xs h-9 shadow-glow"
            >
              <Edit3 className="h-3.5 w-3.5 mr-1" />
              Edit Routine
            </Button>
          </div>
        )}
      </div>

      {/* Zero-Cost Carpooling Policy Reminder */}
      <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
        <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
        <span>
          <strong>Automated Peer Commutes:</strong> All recurring rides generated by your routine
          are 100% free of charge. You earn Green Points and clean commute impact for every seat
          shared!
        </span>
      </div>

      {/* Routine Configured View */}
      {isConfigured && !editing ? (
        <div className="space-y-4">
          {profile?.needsAffiliationReview && (
            <div
              role="status"
              data-testid="routine-needs-review"
              className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
            >
              <p className="font-bold">New rides from this routine are on hold</p>
              <p>
                {profile.affiliationReviewReason === "gate_unresolved"
                  ? "Its campus point is not one of the campus gates. Edit the routine and choose a gate."
                  : "A reviewer must confirm your campus for this gate first. Rides already created are unchanged."}
              </p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Morning Journey */}
            <div className="rounded-2xl border border-border/70 bg-secondary/30 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Sun className="h-4 w-4 text-amber-500" />
                  Morning College Journey
                </span>
                <Badge
                  variant="outline"
                  className="text-[11px] font-semibold border-amber-500/40 text-amber-600"
                >
                  {profile?.morningDepartureTime || "08:00"} IST
                </Badge>
              </div>
              <div className="text-xs space-y-1">
                <div className="flex items-start gap-1.5 text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                  <span className="truncate">{profile?.homeLocation?.address}</span>
                </div>
                <div className="flex items-start gap-1.5 text-foreground font-medium">
                  <span className="h-2 w-2 rounded-full bg-rose-500 mt-1 shrink-0" />
                  <span className="truncate">{profile?.collegeLocation?.address}</span>
                </div>
              </div>
            </div>

            {/* Evening Journey */}
            <div className="rounded-2xl border border-border/70 bg-secondary/30 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Moon className="h-4 w-4 text-indigo-500" />
                  Evening Return Journey
                </span>
                <Badge
                  variant="outline"
                  className="text-[11px] font-semibold border-indigo-500/40 text-indigo-600"
                >
                  {profile?.eveningReturnTime || "16:30"} IST
                </Badge>
              </div>
              <div className="text-xs space-y-1">
                <div className="flex items-start gap-1.5 text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                  <span className="truncate">{profile?.collegeLocation?.address}</span>
                </div>
                <div className="flex items-start gap-1.5 text-foreground font-medium">
                  <span className="h-2 w-2 rounded-full bg-rose-500 mt-1 shrink-0" />
                  <span className="truncate">{profile?.homeLocation?.address}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Commute Parameters Pill List */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Active Days:</span>
            {DAY_LABELS.map(({ day, label }) => {
              const active = profile?.activeDays?.includes(day);
              return (
                <span
                  key={day}
                  className={`px-2 py-0.5 rounded-lg font-bold text-[11px] ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground/50"
                  }`}
                >
                  {label}
                </span>
              );
            })}
            <span className="mx-2 text-muted-foreground/40">·</span>
            <span className="text-muted-foreground">
              Seats: <strong className="text-foreground">{profile?.availableSeats || 3}</strong>
            </span>
            <span className="mx-2 text-muted-foreground/40">·</span>
            <span className="text-muted-foreground">
              Pickup Radius:{" "}
              <strong className="text-foreground">{profile?.maxPickupRadiusMeters || 2000}m</strong>
            </span>
            <span className="mx-2 text-muted-foreground/40">·</span>
            <span className="text-muted-foreground">
              Max Route Deviation:{" "}
              <strong className="text-foreground">{profile?.maxRouteDeviationKm || 3}km</strong>
            </span>
          </div>

          {/* Upcoming Auto-Generated Occurrences */}
          <div className="pt-2 border-t border-border/60">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center justify-between">
              <span>Upcoming Generated Commutes ({upcomingRides.length})</span>
              <span className="text-[10px] lowercase text-primary font-medium">
                updated automatically
              </span>
            </h3>

            {upcomingRides.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                No upcoming dates in the next 14 days match your active days or schedule.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingRides.slice(0, 6).map((r) => {
                  const d = new Date(r.departureTime);
                  const isMorning = r.commuteType === "morning" || d.getHours() < 12;
                  return (
                    <div
                      key={r._id}
                      className="rounded-2xl border border-border/70 bg-card p-3 text-xs space-y-1.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-foreground">
                          {d.toLocaleDateString([], {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {isMorning ? "Morning Commute" : "Evening Commute"}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3 text-primary shrink-0" />
                        {d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} IST ·{" "}
                        {r.availableSeats - (r.bookedSeats || 0)} seats free
                      </div>
                      <div className="text-[11px] truncate text-foreground/80 font-medium flex items-center">
                        <span className="truncate">{r.source.address.split(",")[0]}</span>
                        <ArrowRight className="h-3 w-3 inline mx-1 text-muted-foreground shrink-0" />
                        <span className="truncate">{r.destination.address.split(",")[0]}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Configuration / Edit Form */
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <LocationSearchInput
              label="Home / Starting Address"
              placeholder="Search your home address or society in Ahmedabad..."
              value={homeAddress}
              coordinates={{
                lat: homeLat ? Number(homeLat) : undefined,
                lng: homeLng ? Number(homeLng) : undefined,
              }}
              onSelectLocation={({ address, latitude, longitude }) => {
                setHomeAddress(address);
                setHomeLat(String(latitude));
                setHomeLng(String(longitude));
              }}
              onClear={() => {
                setHomeAddress("");
                setHomeLat("");
                setHomeLng("");
              }}
              presetIds={["prahlad-nagar", "shivranjani", "iscon", "pakwan"]}
              enableGpsButton={true}
              required
              accentColor="primary"
            />

            <div>
              <label
                htmlFor="commute-campus-gate"
                className="text-xs font-bold text-foreground block mb-1.5"
              >
                Campus gate
              </label>
              <select
                id="commute-campus-gate"
                value={collegeGateId}
                onChange={(e) => setCollegeGateId(e.target.value)}
                required
                disabled={!campusConfig}
                className="w-full rounded-2xl border border-input bg-card px-3 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {!campusConfig && (
                  <option value="">
                    {campusError ? "Campus list unavailable" : "Loading campus gates…"}
                  </option>
                )}
                {gates.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {g.permitted ? "" : " — needs campus confirmation"}
                  </option>
                ))}
              </select>
              <p
                className="mt-1.5 text-[11px] text-muted-foreground"
                data-testid="campus-access-status"
              >
                Campus access:{" "}
                <strong className="text-foreground">{affiliationLabel(affiliation?.status)}</strong>
                {selectedGate && !selectedGate.permitted
                  ? " · A reviewer must confirm your campus before rides to this gate are created."
                  : ""}
              </p>
              {campusConfig?.provisional && (
                <p className="mt-1 text-[10px] text-muted-foreground/80">
                  Gate list is provisional until LJ confirms it.
                </p>
              )}
            </div>
          </div>

          {/* Timings */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-foreground block mb-1.5 flex items-center gap-1.5">
                <Sun className="h-3.5 w-3.5 text-amber-500" /> Morning Departure (Home to LJ Campus)
              </label>
              <Input
                type="time"
                value={morningTime}
                onChange={(e) => setMorningTime(e.target.value)}
                required
                className="rounded-2xl h-11 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-foreground block mb-1.5 flex items-center gap-1.5">
                <Moon className="h-3.5 w-3.5 text-indigo-500" /> Evening Return (LJ Campus to Home)
              </label>
              <Input
                type="time"
                value={eveningTime}
                onChange={(e) => setEveningTime(e.target.value)}
                required
                className="rounded-2xl h-11 text-xs"
              />
            </div>
          </div>

          {/* Day of Week Selector */}
          <div>
            <label className="text-xs font-bold text-foreground block mb-1.5">
              Active Commute Days of Week
            </label>
            <div className="flex flex-wrap gap-2">
              {DAY_LABELS.map(({ day, label }) => {
                const active = selectedDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      active
                        ? "bg-brand-gradient text-white shadow-glow"
                        : "border border-border/80 bg-card text-muted-foreground hover:border-primary/50"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vehicle, Seats & Deviation Radius */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-foreground block mb-1.5">Vehicle</label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                required
                className="w-full rounded-2xl border border-input bg-card px-3 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {vehicles.length === 0 ? (
                  <option value="">No approved vehicle</option>
                ) : (
                  vehicles.map((v) => (
                    <option key={v._id} value={v._id}>
                      {[v.company, v.model].filter(Boolean).join(" ")}
                      {v.registrationNumber ? ` (${v.registrationNumber})` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground block mb-1.5">
                Passenger Seats
              </label>
              <Input
                type="number"
                min={1}
                max={maxSeats}
                value={seats}
                onChange={(e) =>
                  setSeats(Math.max(1, Math.min(maxSeats, Number(e.target.value))))
                }
                className="rounded-2xl h-11 text-xs"
              />
              {selectedVehicle ? (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Up to {maxSeats} seat{maxSeats === 1 ? "" : "s"} on this vehicle
                </p>
              ) : null}
            </div>

            <div>
              <label className="text-xs font-bold text-foreground block mb-1.5">
                Max Pickup Radius
              </label>
              <select
                value={pickupRadius}
                onChange={(e) => setPickupRadius(Number(e.target.value))}
                className="w-full rounded-2xl border border-input bg-card px-3 py-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value={1000}>1 km radius</option>
                <option value={2000}>2 km radius (Recommended)</option>
                <option value={3000}>3 km radius</option>
                <option value={5000}>5 km radius</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-foreground block mb-1.5">
              Preferred Pickup Areas along Corridor (Optional)
            </label>
            <Input
              value={preferredAreas}
              onChange={(e) => setPreferredAreas(e.target.value)}
              placeholder="e.g. Bapunagar, Shivranjani, Iscon"
              className="rounded-2xl h-11 text-xs"
            />
          </div>

          {pending && (
            <div
              role="status"
              aria-live="polite"
              data-testid="affiliation-pending-card"
              className={`rounded-2xl border px-4 py-3 text-xs space-y-1 ${
                pending.state === "confirmed"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              }`}
            >
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {pending.state === "confirmed"
                  ? "Campus confirmed"
                  : pending.state === "waiting"
                    ? `Waiting for a reviewer${pending.gateName ? ` · ${pending.gateName}` : ""}`
                    : "Campus not confirmed"}
              </p>
              <p>{pending.message}</p>
              {pending.state === "waiting" && (
                <p className="text-[11px] opacity-80">
                  Nothing was saved yet. Your form is kept here; save again once a reviewer confirms
                  you.
                </p>
              )}
              {pending.state === "rejected" && (
                <p className="text-[11px] opacity-80">
                  Nothing was saved. Saving again sends a new request to a reviewer.
                </p>
              )}
            </div>
          )}

          {/* Form Actions */}
          <div className="flex items-center gap-2 pt-2">
            <Button
              type="submit"
              disabled={saving}
              className="rounded-2xl bg-brand-gradient text-brand-foreground font-bold text-xs h-11 px-6 shadow-glow"
            >
              {saving
                ? "Saving Routine & Generating Availability…"
                : "Save Routine & Auto-Generate Availability"}
            </Button>
            {isConfigured && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(false)}
                className="rounded-2xl text-xs h-11 px-4"
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}

      {/* Skip Date Exception Dialog */}
      <Dialog open={skipDialogOpen} onOpenChange={setSkipDialogOpen}>
        <DialogContent className="max-w-sm rounded-3xl p-5 border border-border/80">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Skip a Specific Commute Date</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Taking a day off or holiday? Skip automatic ride creation for that specific day
              without stopping your recurring routine.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-bold text-foreground block mb-1.5">Date to Skip</label>
              <Input
                type="date"
                value={skipDate}
                onChange={(e) => setSkipDate(e.target.value)}
                className="rounded-2xl h-11 text-xs"
              />
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setSkipDialogOpen(false)}
                className="flex-1 rounded-2xl h-10 text-xs"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSkipDate}
                disabled={skipBusy || !skipDate}
                className="flex-1 rounded-2xl h-10 bg-destructive text-destructive-foreground font-bold text-xs"
              >
                {skipBusy ? "Skipping…" : "Confirm Skip"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
