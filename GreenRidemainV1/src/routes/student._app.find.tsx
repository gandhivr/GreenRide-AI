import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  rideRequest,
  campusDateTime,
  type RideSearchResult,
  type SearchSuggestion,
  type PassengerRide,
  apiRequest,
  ApiRequestError,
} from "@/lib/ride-api";
import { broadcastWhen } from "@/lib/request-card";
import { LOCATION_PRESETS, findExactPreset, getBrowserLocation } from "@/lib/location-presets";

/** Today's date (YYYY-MM-DD) in India Standard Time — the day the backend searches on. */
const istToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
import { LocationSearchInput } from "@/components/location/LocationSearchInput";
import { RoadRoutePreview } from "@/components/ride/RoadRoutePreview";
import { useLiveCorridorRadar } from "@/lib/useLiveCorridorRadar";
import type { AvailableDriverMarker } from "@/components/map/GeoMap";
import {
  MapPin,
  Navigation,
  ChevronDown,
  ChevronUp,
  Search,
  Car,
  Clock,
  ShieldCheck,
  ArrowRight,
  Star,
  Users,
  CheckCircle2,
  AlertTriangle,
  X,
  Zap,
  Loader2,
  Leaf,
  RotateCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/student/_app/find")({
  validateSearch: (search: Record<string, unknown>): { source?: string; destination?: string } => {
    return {
      source: typeof search.source === "string" ? search.source : undefined,
      destination: typeof search.destination === "string" ? search.destination : undefined,
    };
  },
  component: FindRide,
});

function FindRide() {
  const searchParams = Route.useSearch();
  const navigate = useNavigate();

  const [gpsLoading, setGpsLoading] = useState(false);
  const [form, setForm] = useState(() => {
    const s = searchParams?.source || "";
    const d = searchParams?.destination || "";
    const matchS = findExactPreset(s);
    const matchD = findExactPreset(d);
    return {
      source: s,
      destination: d,
      sourceLng: matchS ? String(matchS.lng) : "",
      sourceLat: matchS ? String(matchS.lat) : "",
      destinationLng: matchD ? String(matchD.lng) : "",
      destinationLat: matchD ? String(matchD.lat) : "",
      departureDate: istToday(),
      time: "",
      availableSeats: "1",
      pickupRadius: "2000",
      destinationRadius: "2000",
      luggage: false,
      helmet: false,
    };
  });

  // Pre-fill GPS on initial mount if no search params provided
  useEffect(() => {
    if (!form.source && !searchParams?.source) {
      if (typeof navigator !== "undefined" && "geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setForm((prev) => {
              if (prev.source) return prev;
              return {
                ...prev,
                source: "Current Location",
                sourceLat: String(pos.coords.latitude),
                sourceLng: String(pos.coords.longitude),
              };
            });
          },
          () => {
            // Permission denied or unavailable; graceful fallback
          },
          { timeout: 5000 },
        );
      }
    }
  }, []);

  useEffect(() => {
    if (searchParams?.source || searchParams?.destination) {
      const s = searchParams.source || "";
      const d = searchParams.destination || "";
      const matchS = findExactPreset(s);
      const matchD = findExactPreset(d);
      const sLng = matchS ? String(matchS.lng) : "";
      const sLat = matchS ? String(matchS.lat) : "";
      const dLng = matchD ? String(matchD.lng) : "";
      const dLat = matchD ? String(matchD.lat) : "";

      setForm((prev) => ({
        ...prev,
        source: s || prev.source,
        destination: d || prev.destination,
        sourceLng: sLng || prev.sourceLng,
        sourceLat: sLat || prev.sourceLat,
        destinationLng: dLng || prev.destinationLng,
        destinationLat: dLat || prev.destinationLat,
      }));

      // Automatically execute search if both pickup and destination are supplied!
      if (sLng && sLat && dLng && dLat) {
        const query: Record<string, string> = {
          source: s,
          destination: d,
          sourceLng: sLng,
          sourceLat: sLat,
          destinationLng: dLng,
          destinationLat: dLat,
          departureDate: istToday(),
          availableSeats: "1",
          pickupRadius: "2000",
          destinationRadius: "2000",
        };
        void search(query);
      }
    }
  }, [searchParams?.source, searchParams?.destination]);

  const [result, setResult] = useState<RideSearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<Record<string, string> | null>(null);

  // Selected ride for in-place detail sheet (eliminates page transitions)
  const [selectedRide, setSelectedRide] = useState<any | null>(null);
  const [requestSeats, setRequestSeats] = useState(1);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [instantBookingId, setInstantBookingId] = useState<string | null>(null);

  // Uber/Rapido Live Corridor Radar (Real-Time Driver Discovery & Tracking)
  const {
    drivers: liveDrivers,
    loading: radarLoading,
    selectedDriver,
    setSelectedDriver,
    refreshDrivers,
  } = useLiveCorridorRadar({
    pickupLat: form.sourceLat,
    pickupLng: form.sourceLng,
    destLat: form.destinationLat,
    destLng: form.destinationLng,
    radiusMeters: 15000,
    enabled: true,
  });

  const handleSelectLiveDriver = async (driver: AvailableDriverMarker) => {
    setSelectedDriver(driver);
    try {
      const res = await apiRequest<{ ride: any }>(`/rides/${driver.rideId}`);
      if (res?.ride) {
        // No made-up match score: a radar pick has not been scored against this passenger's route.
        setSelectedRide({
          ...res.ride,
          matchScore: undefined,
          matchLabel: driver.isLiveGps ? "Sharing live location" : "Scheduled ride",
          remainingSeats: driver.availableSeats,
        });
        setRequestSeats(1);
        setRequestSuccess(false);
        setRequestError("");
      }
    } catch (e: any) {
      // Never invent ride details (route, fare, score) when the ride can't be loaded.
      setSelectedRide(null);
      toast.error("Couldn't load this ride", {
        description:
          e?.message ||
          "It may have filled up or been cancelled. Search again to see current rides.",
      });
    }
  };

  /** The passenger's own pickup/drop from the last search, sent with a request so the driver sees it. */
  const requestSegment = (): Record<string, unknown> => {
    const q = submitted;
    const pLat = parseFloat(q?.sourceLat ?? form.sourceLat);
    const pLng = parseFloat(q?.sourceLng ?? form.sourceLng);
    const dLat = parseFloat(q?.destinationLat ?? form.destinationLat);
    const dLng = parseFloat(q?.destinationLng ?? form.destinationLng);
    if (![pLat, pLng, dLat, dLng].every(Number.isFinite)) return {};
    return {
      pickupPoint: {
        address: (q?.source ?? form.source) || "Selected pickup",
        latitude: pLat,
        longitude: pLng,
      },
      dropPoint: {
        address: (q?.destination ?? form.destination) || "Selected destination",
        latitude: dLat,
        longitude: dLng,
      },
    };
  };

  // 1-Click Quick Corridor Search: Sets route and searches immediately (Click 1)
  const handleQuickCorridorSearch = (presetSourceId: string, presetDestId: string) => {
    const matchS = LOCATION_PRESETS.find((p) => p.id === presetSourceId);
    const matchD = LOCATION_PRESETS.find((p) => p.id === presetDestId);
    if (!matchS || !matchD) return;

    const sourceName = `${matchS.name.replace("📍 ", "")}, Ahmedabad`;
    const destName = `${matchD.name.replace("📍 ", "")}, Ahmedabad`;
    const sLng = String(matchS.lng);
    const sLat = String(matchS.lat);
    const dLng = String(matchD.lng);
    const dLat = String(matchD.lat);

    setForm((prev) => ({
      ...prev,
      source: sourceName,
      sourceLng: sLng,
      sourceLat: sLat,
      destination: destName,
      destinationLng: dLng,
      destinationLat: dLat,
      time: "",
    }));
    setError("");

    const query: Record<string, string> = {
      source: sourceName,
      destination: destName,
      sourceLng: sLng,
      sourceLat: sLat,
      destinationLng: dLng,
      destinationLat: dLat,
      departureDate: form.departureDate || istToday(),
      availableSeats: form.availableSeats || "1",
      pickupRadius: form.pickupRadius || "2000",
      destinationRadius: form.destinationRadius || "2000",
    };
    void search(query);
  };

  // Instant 1-Click Ride Request: Requests 1 seat and automatically redirects to Live Track (Click 2)
  const handleInstantRequest = async (ride: PassengerRide) => {
    setInstantBookingId(ride._id);
    try {
      await apiRequest(`/rides/${ride._id}/requests`, "POST", {
        seatsRequested: 1,
        ...requestSegment(),
      });
      toast.success("1-Click Ride Request Sent!", {
        description: `Requested 1 seat from ${ride.driverId.fullName}. Redirecting to Live Tracking...`,
      });
      setTimeout(() => {
        void navigate({ to: "/student/track/$id", params: { id: ride._id } });
      }, 700);
    } catch (e: any) {
      toast.error("Request Failed", { description: e?.message || "Unable to request ride." });
    } finally {
      setInstantBookingId(null);
    }
  };

  async function search(query: Record<string, string>, page = 1) {
    setBusy(true);
    setError("");
    setBroadcastError(null);
    setResult(null);
    try {
      const data = await rideRequest<RideSearchResult>(
        `?${new URLSearchParams({ ...query, page: String(page), limit: "10" })}`,
      );
      setResult(data);
      setSubmitted(query);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to search rides.");
    } finally {
      setBusy(false);
    }
  }

  const applySuggestion = (suggestion: SearchSuggestion) => {
    const updatedForm = { ...form };
    const updatedQuery = { ...(submitted || {}) };

    if (suggestion.criteriaOverride.availableSeats) {
      updatedForm.availableSeats = String(suggestion.criteriaOverride.availableSeats);
      updatedQuery.availableSeats = String(suggestion.criteriaOverride.availableSeats);
    }
    if (suggestion.criteriaOverride.pickupRadius) {
      updatedForm.pickupRadius = String(suggestion.criteriaOverride.pickupRadius);
      updatedQuery.pickupRadius = String(suggestion.criteriaOverride.pickupRadius);
    }
    if (suggestion.criteriaOverride.timeTolerance) {
      updatedQuery.timeTolerance = String(suggestion.criteriaOverride.timeTolerance);
    }
    if (
      "departureDate" in suggestion.criteriaOverride &&
      suggestion.criteriaOverride.departureDate === undefined
    ) {
      delete updatedQuery.departureDate;
      updatedForm.departureDate = "";
    }
    setForm(updatedForm);
    void search(updatedQuery);
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    let sLng = form.sourceLng;
    let sLat = form.sourceLat;
    let dLng = form.destinationLng;
    let dLat = form.destinationLat;

    // Auto-fill coordinates from presets if typed without coordinates
    if (!sLng || !sLat) {
      const matchedSource = findExactPreset(form.source);
      if (!matchedSource) {
        setError("Please pick a pickup location from the suggestions list.");
        return;
      }
      sLng = String(matchedSource.lng);
      sLat = String(matchedSource.lat);
      setForm((prev) => ({ ...prev, sourceLng: sLng, sourceLat: sLat }));
    }
    if (!dLng || !dLat) {
      const matchedDest = findExactPreset(form.destination);
      if (!matchedDest) {
        setError("Please pick a destination from the suggestions list.");
        return;
      }
      dLng = String(matchedDest.lng);
      dLat = String(matchedDest.lat);
      setForm((prev) => ({ ...prev, destinationLng: dLng, destinationLat: dLat }));
    }

    if (sLng === dLng && sLat === dLat) {
      setError("Pickup and destination must be different.");
      return;
    }

    const query: Record<string, string> = {
      source: form.source || "Selected pickup",
      destination: form.destination || "Selected destination",
      sourceLng: sLng,
      sourceLat: sLat,
      destinationLng: dLng,
      destinationLat: dLat,
      departureDate: form.departureDate || istToday(),
      availableSeats: form.availableSeats,
      pickupRadius: form.pickupRadius,
      destinationRadius: form.destinationRadius,
    };
    if (form.time) {
      query.preferredTime = new Date(
        `${form.departureDate || istToday()}T${form.time}:00+05:30`,
      ).toISOString();
    }
    if (form.luggage) query.allowLuggage = "true";
    if (form.helmet) query.helmetAvailable = "true";
    void search(query);
  }

  // Handle in-place ride request (Phase 2 & 3: Fast 1-tap request without jumping pages)
  const handleRequestRide = async () => {
    if (!selectedRide) return;
    setRequestBusy(true);
    setRequestError("");
    try {
      await apiRequest(`/rides/${selectedRide._id}/requests`, "POST", {
        seatsRequested: requestSeats,
        ...requestSegment(),
      });
      setRequestSuccess(true);
      toast.success("Ride request submitted!", {
        description: `Waiting for ${selectedRide.driverId.fullName} to confirm. Redirecting to Live Track...`,
      });
      setTimeout(() => {
        void navigate({ to: "/student/track/$id", params: { id: selectedRide._id } });
      }, 800);
    } catch (e: any) {
      setRequestError(e?.message || "Unable to submit ride request.");
      toast.error("Request Failed", { description: e?.message });
    } finally {
      setRequestBusy(false);
    }
  };

  const [broadcastBusy, setBroadcastBusy] = useState(false);
  // The server's reason, under the button. alreadyAsking: an earlier request is still open.
  const [broadcastError, setBroadcastError] = useState<{
    message: string;
    alreadyAsking: boolean;
  } | null>(null);

  const handleBroadcastRequest = async () => {
    let sLng = form.sourceLng;
    let sLat = form.sourceLat;
    let dLng = form.destinationLng;
    let dLat = form.destinationLat;

    if (!sLng || !sLat) {
      const matchedSource = findExactPreset(form.source);
      if (matchedSource) {
        sLng = String(matchedSource.lng);
        sLat = String(matchedSource.lat);
      }
    }
    if (!dLng || !dLat) {
      const matchedDest = findExactPreset(form.destination);
      if (matchedDest) {
        dLng = String(matchedDest.lng);
        dLat = String(matchedDest.lat);
      }
    }

    if (!sLat || !sLng || !dLat || !dLng) {
      toast.error("Coordinates Missing", {
        description: "Please pick pickup and destination from suggestions to enable broadcast.",
      });
      return;
    }

    const departureTime = broadcastWhen(form.departureDate, form.time);
    if (!departureTime) {
      setBroadcastError({
        message: "Choose a time above first, so drivers know when you want to travel.",
        alreadyAsking: false,
      });
      return;
    }

    setBroadcastBusy(true);
    setBroadcastError(null);
    try {
      await apiRequest("/ride-requests/broadcast", "POST", {
        pickupPoint: {
          address: form.source || "Selected pickup",
          latitude: parseFloat(sLat),
          longitude: parseFloat(sLng),
        },
        dropPoint: {
          address: form.destination || "Selected destination",
          latitude: parseFloat(dLat),
          longitude: parseFloat(dLng),
        },
        seatsRequested: parseInt(form.availableSeats || "1", 10),
        departureTime,
      });
      toast.success("Broadcast Sent to Nearby Drivers!", {
        description:
          "Drivers who travel this route have been notified. Your ride is confirmed when the first driver accepts.",
      });
      // The request and its cancel button are on the bookings page.
      void navigate({ to: "/student/bookings" });
    } catch (e) {
      setBroadcastError({
        message: e instanceof Error ? e.message : "Your request was not sent. Please try again.",
        alreadyAsking: e instanceof ApiRequestError && e.status === 409,
      });
    } finally {
      setBroadcastBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Mobile-First Header Search Card */}
      <div className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-elegant space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-foreground">Find a Campus Ride</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Verified peer rides across Ahmedabad campus corridors
            </p>
          </div>
          <Badge
            variant="outline"
            className="border-primary/30 text-primary bg-emerald-soft text-xs font-semibold"
          >
            Real Match Score
          </Badge>
        </div>

        {/* Zero-Cost University Carpooling Policy Banner */}
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
          <Leaf className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            <strong>Free Campus Carpooling:</strong> All rides on GreenRide are 100% free of charge
            for students and faculty. No fares, splitting, or wallet transactions.
          </span>
        </div>

        {/* 1-Click Campus Corridor Quick Search Bar (Strictly 1-Click to Results) */}
        <div className="rounded-2xl border border-primary/20 bg-emerald-soft/40 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-primary flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 fill-primary text-primary" />
              1-Click Campus Corridors
            </span>
            <span className="text-[10px] text-muted-foreground font-medium">
              Instant search · 0 extra clicks
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Main Gate to Iscon", from: "lj-main-gate", to: "iscon" },
              { label: "Canteen to Pakwan", from: "lj-canteen", to: "pakwan" },
              { label: "Main Gate to Shivranjani", from: "lj-main-gate", to: "shivranjani" },
              { label: "Prahlad Nagar to Main Gate", from: "prahlad-nagar", to: "lj-main-gate" },
            ].map((route) => (
              <button
                key={`${route.from}-${route.to}`}
                type="button"
                onClick={() => handleQuickCorridorSearch(route.from, route.to)}
                disabled={busy}
                className="text-xs px-3 py-1.5 rounded-xl border border-border/80 bg-card hover:border-primary hover:bg-emerald-soft text-foreground hover:text-primary font-semibold transition-all shadow-xs active:scale-95 flex items-center gap-1.5"
              >
                <span>{route.label}</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <LocationSearchInput
              label="Pickup Location"
              placeholder="Search pickup (e.g. LJ Campus, Bapunagar)..."
              value={form.source}
              coordinates={{
                lat: form.sourceLat ? Number(form.sourceLat) : undefined,
                lng: form.sourceLng ? Number(form.sourceLng) : undefined,
              }}
              onSelectLocation={({ address, latitude, longitude }) => {
                setForm((f) => ({
                  ...f,
                  source: address,
                  sourceLat: String(latitude),
                  sourceLng: String(longitude),
                }));
                setError("");
              }}
              onClear={() => {
                setForm((f) => ({ ...f, source: "", sourceLat: "", sourceLng: "" }));
              }}
              presetIds={["lj-main-gate", "lj-canteen", "iscon", "pakwan"]}
              enableGpsButton={true}
              required
              disabled={busy}
              accentColor="primary"
            />

            <LocationSearchInput
              label="Destination"
              placeholder="Search destination (e.g. Iscon, Satellite)..."
              value={form.destination}
              coordinates={{
                lat: form.destinationLat ? Number(form.destinationLat) : undefined,
                lng: form.destinationLng ? Number(form.destinationLng) : undefined,
              }}
              onSelectLocation={({ address, latitude, longitude }) => {
                setForm((f) => ({
                  ...f,
                  destination: address,
                  destinationLat: String(latitude),
                  destinationLng: String(longitude),
                }));
                setError("");
              }}
              onClear={() => {
                setForm((f) => ({ ...f, destination: "", destinationLat: "", destinationLng: "" }));
              }}
              presetIds={["iscon", "pakwan", "shivranjani", "prahlad-nagar"]}
              enableGpsButton={true}
              required
              disabled={busy}
              accentColor="emerald"
            />
          </div>

          {/* Compact filters row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
            <label className="text-xs font-semibold text-muted-foreground flex flex-col gap-1">
              Date
              <Input
                type="date"
                required
                value={form.departureDate}
                onChange={(e) => setForm((f) => ({ ...f, departureDate: e.target.value }))}
                className="h-10 text-xs rounded-xl"
              />
            </label>

            <label className="text-xs font-semibold text-muted-foreground flex flex-col gap-1">
              Time (Optional)
              <Input
                type="time"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                className="h-10 text-xs rounded-xl"
              />
            </label>

            <label className="col-span-2 sm:col-span-1 text-xs font-semibold text-muted-foreground flex flex-col gap-1">
              Seats Needed
              <Input
                type="number"
                min={1}
                max={8}
                value={form.availableSeats}
                onChange={(e) => setForm((f) => ({ ...f, availableSeats: e.target.value }))}
                className="h-10 text-xs rounded-xl"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-4 text-xs font-medium">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.luggage}
                  onChange={(e) => setForm((f) => ({ ...f, luggage: e.target.checked }))}
                  className="rounded border-border"
                />
                Luggage space
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.helmet}
                  onChange={(e) => setForm((f) => ({ ...f, helmet: e.target.checked }))}
                  className="rounded border-border"
                />
                Helmet available
              </label>
            </div>

            <Button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] rounded-2xl bg-brand-gradient text-brand-foreground font-bold px-6 shadow-glow"
            >
              {busy ? "Searching rides…" : "Search Available Rides"}
            </Button>
          </div>
        </form>

        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Live Corridor Radar Bar (Uber / Rapido Style) */}
      <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
              Live Corridor Radar
            </span>
            <Badge
              variant="outline"
              className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 font-bold px-2 py-0"
            >
              {liveDrivers.length} {liveDrivers.length === 1 ? "Driver" : "Drivers"} Offering Rides
            </Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={refreshDrivers}
            disabled={radarLoading}
            className="h-7 px-2 text-[11px] rounded-xl text-muted-foreground hover:text-foreground font-semibold gap-1"
          >
            <RotateCw className={`h-3 w-3 ${radarLoading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>

        {liveDrivers.length > 0 ? (
          <div className="flex gap-2.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
            {liveDrivers.map((driver) => {
              const isSelected = selectedDriver?.rideId === driver.rideId;
              return (
                <button
                  key={driver.rideId}
                  type="button"
                  onClick={() => handleSelectLiveDriver(driver)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl border text-left shrink-0 transition-all active:scale-95 touch-manipulation ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-500/15 shadow-sm ring-1 ring-emerald-500/30"
                      : "border-border/80 bg-card hover:border-emerald-500/40 hover:bg-secondary/40"
                  }`}
                >
                  <div className="relative h-9 w-9 rounded-xl bg-slate-950 border border-slate-800 shadow-sm flex items-center justify-center shrink-0 overflow-hidden">
                    {driver.vehicleType === "bike" ? (
                      <svg width="18" height="28" viewBox="0 0 28 50" fill="none">
                        <rect x="12" y="1" width="4" height="11" rx="2" fill="#94a3b8" />
                        <path
                          d="M3 13C3 11.5 8 10.5 14 10.5C20 10.5 25 11.5 25 13"
                          stroke="#e2e8f0"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                        <circle cx="14" cy="9.5" r="2.5" fill="#fef08a" />
                        <path
                          d="M10 14C10 12 12 11 14 11C16 11 18 12 18 14V20H10V14Z"
                          fill="#0284c7"
                        />
                        <ellipse cx="14" cy="24" rx="6.5" ry="7" fill="#f59e0b" />
                        <ellipse cx="14" cy="27" rx="3.5" ry="2" fill="#d97706" />
                        <rect x="12" y="38" width="4" height="10" rx="2" fill="#94a3b8" />
                      </svg>
                    ) : (
                      <svg width="20" height="32" viewBox="0 0 34 56" fill="none">
                        <path
                          d="M4 12C4 6.5 7.5 2 17 2C26.5 2 30 6.5 30 12V44C30 48.5 26.5 52 17 52C7.5 52 4 48.5 4 44V12Z"
                          fill="#1e293b"
                          stroke="#475569"
                          strokeWidth="1.2"
                        />
                        <path
                          d="M5.5 13.5C5.5 8.5 8.5 4 17 4C25.5 4 28.5 8.5 28.5 13.5V16.5H5.5V13.5Z"
                          fill="#334155"
                        />
                        <path
                          d="M6.5 17.5C8 15.5 11 14.5 17 14.5C23 14.5 26 15.5 27.5 17.5L26 23.5H8L6.5 17.5Z"
                          fill="#0284c7"
                        />
                        <rect x="9.5" y="25.5" width="15" height="11" rx="2" fill="#10b981" />
                        <path
                          d="M8 39H26L27 43.5C26 44.5 22.5 45 17 45C11.5 45 8 44.5 7 43.5L8 39Z"
                          fill="#0284c7"
                        />
                        <circle cx="17" cy="4" r="1.5" fill="#fef08a" />
                      </svg>
                    )}
                    <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate max-w-[120px] text-foreground">
                      {driver.driverName}
                    </div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {driver.availableSeats} {driver.availableSeats === 1 ? "seat" : "seats"}
                      </span>
                      {driver.etaMinutes !== undefined && <span>• ~{driver.etaMinutes}m</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Listening to corridor GPS signals... Active drivers on this road corridor will appear
            live on the map.
          </p>
        )}
      </div>

      {/* Real Road Route Map Preview with Live Moving Vehicles */}
      <RoadRoutePreview
        source={{
          lat: form.sourceLat,
          lng: form.sourceLng,
          address: form.source,
        }}
        destination={{
          lat: form.destinationLat,
          lng: form.destinationLng,
          address: form.destination,
        }}
        availableDrivers={liveDrivers}
        onSelectDriver={handleSelectLiveDriver}
        selectedDriverId={selectedDriver?.rideId}
      />

      {/* Search Results / Bottom List */}
      {result && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground">
              {result.total} {result.total === 1 ? "Ride Found" : "Rides Found"}
            </h2>
            {result.total > 0 && (
              <span className="text-xs text-muted-foreground">Tap a card to view & request</span>
            )}
          </div>

          {result.total === 0 && (
            <div className="rounded-3xl border border-border/70 bg-card p-6 text-center space-y-3">
              <div className="h-10 w-10 mx-auto rounded-full bg-secondary flex items-center justify-center text-muted-foreground">
                <Car className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-sm">No direct rides match this exact route yet</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Don't worry! You can send your request to drivers who regularly travel this route;
                if one accepts, your ride is confirmed.
              </p>
              <div className="pt-2">
                <Button
                  onClick={handleBroadcastRequest}
                  disabled={broadcastBusy}
                  className="rounded-2xl bg-brand-gradient text-brand-foreground font-bold text-xs h-10 px-5 shadow-glow"
                >
                  {broadcastBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                  ) : (
                    <Zap className="h-4 w-4 fill-current mr-1.5" />
                  )}
                  Broadcast Request to Nearby Drivers
                </Button>
              </div>
              {broadcastError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-2"
                >
                  <p>{broadcastError.message}</p>
                  {broadcastError.alreadyAsking && (
                    <Link to="/student/bookings" className="inline-block">
                      <Button variant="outline" size="sm" className="text-foreground">
                        See my request
                      </Button>
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {result.suggestions && result.suggestions.length > 0 && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-3">
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                Corridor Suggestions to find rides:
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {result.suggestions.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl border bg-card p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-foreground">{s.title}</div>
                      <div className="text-[11px] text-muted-foreground">{s.description}</div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs text-primary font-semibold ml-2 shrink-0"
                      onClick={() => applySuggestion(s)}
                    >
                      Apply
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ride Cards Grid */}
          <div className="grid gap-3 sm:grid-cols-2">
            {result.rides.map((ride) => (
              <div
                key={ride._id}
                onClick={() => {
                  setSelectedRide(ride);
                  setRequestSeats(1);
                  setRequestSuccess(false);
                  setRequestError("");
                }}
                className="cursor-pointer rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-sm hover:border-primary/50 hover:shadow-md transition-all active:scale-[0.99] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft border-primary/30 text-[10px] font-bold">
                    {ride.matchScore}% Match · {ride.matchLabel}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-emerald-500/30 text-emerald-600 bg-emerald-500/10 font-bold text-[11px]"
                  >
                    Free Campus Ride
                  </Badge>
                </div>

                <div>
                  <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {ride.source.address}
                  </div>
                  <div className="text-xs font-medium text-foreground flex items-center gap-1.5 mt-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    {ride.destination.address}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs">
                  <div className="flex items-center gap-2">
                    <div className="grid h-7 w-7 place-items-center rounded-full bg-brand-gradient text-[10px] font-bold text-white">
                      {ride.driverId.fullName
                        ? ride.driverId.fullName.slice(0, 2).toUpperCase()
                        : "DR"}
                    </div>
                    <div>
                      <div className="font-semibold">{ride.driverId.fullName}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {ride.vehicleId?.company} {ride.vehicleId?.model}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-semibold text-primary">
                        {ride.remainingSeats} seats left
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {campusDateTime(ride.departureTime)} IST
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      disabled={instantBookingId === ride._id || (ride.remainingSeats ?? 0) < 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleInstantRequest(ride);
                      }}
                      className="rounded-xl bg-brand-gradient text-brand-foreground text-xs font-bold px-3 py-1.5 shadow-glow hover:opacity-95 flex items-center gap-1 shrink-0 active:scale-95 transition-all"
                    >
                      {instantBookingId === ride._id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Zap className="h-3.5 w-3.5 fill-current" />
                      )}
                      1-Click Request (Free)
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {result.pages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy || result.page <= 1}
                onClick={() => submitted && void search(submitted, result.page - 1)}
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {result.page} of {result.pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || result.page >= result.pages}
                onClick={() => submitted && void search(submitted, result.page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      {/* In-Place Ride Detail & Sticky Booking Bottom Sheet / Modal */}
      <Dialog open={!!selectedRide} onOpenChange={(open) => !open && setSelectedRide(null)}>
        <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden border border-border/80">
          {selectedRide && (
            <div>
              <div className="p-5 border-b border-border/60 bg-muted/20">
                <div className="flex items-center justify-between">
                  <Badge className="bg-emerald-soft text-primary border-primary/30 text-xs font-bold">
                    {typeof selectedRide.matchScore === "number"
                      ? `${selectedRide.matchScore}% Route Match`
                      : selectedRide.matchLabel || "Ride details"}
                  </Badge>
                  <div className="flex items-center gap-1.5">
                    <Badge className="bg-emerald-500 text-white font-bold text-xs">
                      Free Campus Ride · ₹0
                    </Badge>
                    <span className="text-xs font-normal text-muted-foreground">
                      ({requestSeats} seat{requestSeats > 1 ? "s" : ""})
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="font-bold text-sm text-foreground">
                    {selectedRide.source.address} → {selectedRide.destination.address}
                  </div>
                  <div className="text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" /> Departure:{" "}
                    {campusDateTime(selectedRide.departureTime)} IST
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {/* Driver & Vehicle */}
                <div className="flex items-center justify-between rounded-2xl bg-secondary/30 p-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white uppercase">
                      {selectedRide.driverId.fullName
                        ? selectedRide.driverId.fullName.slice(0, 2)
                        : "DR"}
                    </div>
                    <div>
                      <div className="font-bold flex items-center gap-1">
                        {selectedRide.driverId.fullName}
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      </div>
                      <div className="text-muted-foreground">
                        {selectedRide.vehicleId?.company} {selectedRide.vehicleId?.model}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-semibold text-emerald-600">Verified Campus Driver</div>
                    <div className="text-[10px] text-muted-foreground">
                      {selectedRide.remainingSeats} seats available
                    </div>
                  </div>
                </div>

                {/* Intermediate stops if any */}
                {selectedRide.intermediateStops?.length > 0 && (
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-foreground">Corridor Stops:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedRide.intermediateStops.map((stop: any, idx: number) => (
                        <span key={idx} className="bg-secondary px-2 py-0.5 rounded-lg text-[11px]">
                          {stop.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Seat Selector Stepper */}
                {!requestSuccess && (
                  <div className="flex items-center justify-between border-t border-border/60 pt-3">
                    <span className="text-xs font-bold text-foreground">Number of Seats:</span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 min-h-[40px] min-w-[40px] p-0 rounded-full font-bold text-base"
                        aria-label="Decrease seat count"
                        disabled={requestSeats <= 1}
                        onClick={() => setRequestSeats((s) => Math.max(1, s - 1))}
                      >
                        -
                      </Button>
                      <span className="font-mono font-bold text-sm w-6 text-center">
                        {requestSeats}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 min-h-[40px] min-w-[40px] p-0 rounded-full font-bold text-base"
                        aria-label="Increase seat count"
                        disabled={requestSeats >= Math.min(8, selectedRide.remainingSeats)}
                        onClick={() => setRequestSeats((s) => s + 1)}
                      >
                        +
                      </Button>
                    </div>
                  </div>
                )}

                {requestError && (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{requestError}</span>
                  </div>
                )}

                {/* Success State */}
                {requestSuccess && (
                  <div className="rounded-2xl border border-primary/30 bg-emerald-soft/50 p-4 text-center space-y-2.5">
                    <CheckCircle2 className="h-8 w-8 mx-auto text-primary" />
                    <div className="font-bold text-sm text-foreground">Request Sent to Driver!</div>
                    <p className="text-xs text-muted-foreground">
                      Seats are reserved once the driver accepts. You can track this ride's live
                      status anytime.
                    </p>
                    <div className="pt-2 flex flex-col gap-2">
                      <Link to="/student/track/$id" params={{ id: selectedRide._id }}>
                        <Button className="w-full rounded-2xl bg-brand-gradient text-brand-foreground font-semibold">
                          Open Live Ride Screen
                        </Button>
                      </Link>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedRide(null)}
                        className="rounded-2xl text-xs"
                      >
                        Done
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Bottom Request CTA */}
              {!requestSuccess && (
                <div className="p-4 border-t border-border/60 bg-card flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setSelectedRide(null)}
                    disabled={requestBusy}
                    className="flex-1 rounded-2xl h-11 text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleRequestRide}
                    disabled={requestBusy || selectedRide.remainingSeats < 1}
                    className="flex-2 rounded-2xl h-11 bg-brand-gradient text-brand-foreground font-bold text-xs shadow-glow"
                  >
                    {requestBusy
                      ? "Submitting…"
                      : `Request Free Ride (${requestSeats} Seat${requestSeats > 1 ? "s" : ""})`}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
