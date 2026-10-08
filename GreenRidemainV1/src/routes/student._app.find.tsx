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
} from "@/lib/ride-api";
import { LOCATION_PRESETS, findMatchingPreset, getBrowserLocation } from "@/lib/location-presets";
import { LocationSearchInput } from "@/components/location/LocationSearchInput";
import { RoadRoutePreview } from "@/components/ride/RoadRoutePreview";
import {
  MapPin, Navigation, ChevronDown, ChevronUp, Search, Car, Clock,
  ShieldCheck, ArrowRight, Star, Users, CheckCircle2, AlertTriangle, X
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
    const matchS = findMatchingPreset(s);
    const matchD = findMatchingPreset(d);
    return {
      source: s,
      destination: d,
      sourceLng: matchS ? String(matchS.lng) : "",
      sourceLat: matchS ? String(matchS.lat) : "",
      destinationLng: matchD ? String(matchD.lng) : "",
      destinationLat: matchD ? String(matchD.lat) : "",
      departureDate: new Date().toISOString().slice(0, 10),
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
          { timeout: 5000 }
        );
      }
    }
  }, []);

  useEffect(() => {
    if (searchParams?.source || searchParams?.destination) {
      const s = searchParams.source || "";
      const d = searchParams.destination || "";
      const matchS = findMatchingPreset(s);
      const matchD = findMatchingPreset(d);
      setForm((prev) => ({
        ...prev,
        source: s || prev.source,
        destination: d || prev.destination,
        sourceLng: matchS ? String(matchS.lng) : prev.sourceLng,
        sourceLat: matchS ? String(matchS.lat) : prev.sourceLat,
        destinationLng: matchD ? String(matchD.lng) : prev.destinationLng,
        destinationLat: matchD ? String(matchD.lat) : prev.destinationLat,
      }));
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

  async function search(query: Record<string, string>, page = 1) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const data = await rideRequest<RideSearchResult>(
        `?${new URLSearchParams({ ...query, page: String(page), limit: "10" })}`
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
      const matchedSource = findMatchingPreset(form.source);
      if (!matchedSource) {
        setError("Please pick a pickup location from the suggestions list.");
        return;
      }
      sLng = String(matchedSource.lng);
      sLat = String(matchedSource.lat);
      setForm((prev) => ({ ...prev, sourceLng: sLng, sourceLat: sLat }));
    }
    if (!dLng || !dLat) {
      const matchedDest = findMatchingPreset(form.destination);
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
      source: form.source || "LJ Campus",
      destination: form.destination || "Iscon Cross Roads",
      sourceLng: sLng,
      sourceLat: sLat,
      destinationLng: dLng,
      destinationLat: dLat,
      departureDate: form.departureDate || new Date().toISOString().slice(0, 10),
      availableSeats: form.availableSeats,
      pickupRadius: form.pickupRadius,
      destinationRadius: form.destinationRadius,
    };
    if (form.time) {
      query.preferredTime = new Date(
        `${form.departureDate || new Date().toISOString().slice(0, 10)}T${form.time}:00+05:30`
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
      });
      setRequestSuccess(true);
      toast.success("Ride request submitted!", {
        description: `Waiting for ${selectedRide.driverId.fullName} to confirm.`,
      });
    } catch (e: any) {
      setRequestError(e?.message || "Unable to submit ride request.");
      toast.error("Request Failed", { description: e?.message });
    } finally {
      setRequestBusy(false);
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
          <Badge variant="outline" className="border-primary/30 text-primary bg-emerald-soft text-xs font-semibold">
            Real Match Score
          </Badge>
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

      {/* Real Road Route Map Preview (when pickup & destination are selected) */}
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
                Try widening your pickup distance, adjusting your departure time, or check back soon as campus drivers post new schedules.
              </p>
            </div>
          )}

          {result.suggestions && result.suggestions.length > 0 && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-3">
              <h3 className="text-xs font-bold text-primary uppercase tracking-wider">
                Corridor Suggestions to find rides:
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {result.suggestions.map((s, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl border bg-card p-3 text-xs">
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
                  <div className="text-sm font-extrabold text-foreground">
                    ₹{ride.pricePerSeat}<span className="text-xs font-normal text-muted-foreground">/seat</span>
                  </div>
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
                      {ride.driverId.fullName ? ride.driverId.fullName.slice(0, 2).toUpperCase() : "DR"}
                    </div>
                    <div>
                      <div className="font-semibold">{ride.driverId.fullName}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {ride.vehicleId?.company} {ride.vehicleId?.model}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-semibold text-primary">{ride.remainingSeats} seats left</div>
                    <div className="text-[10px] text-muted-foreground">
                      {campusDateTime(ride.departureTime)} IST
                    </div>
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
                    {selectedRide.matchScore}% Route Match
                  </Badge>
                  <div className="text-lg font-black text-foreground">
                    ₹{selectedRide.pricePerSeat * requestSeats}
                    <span className="text-xs font-normal text-muted-foreground"> ({requestSeats} seat{requestSeats > 1 ? "s" : ""})</span>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="font-bold text-sm text-foreground">
                    {selectedRide.source.address} → {selectedRide.destination.address}
                  </div>
                  <div className="text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" /> Departure: {campusDateTime(selectedRide.departureTime)} IST
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {/* Driver & Vehicle */}
                <div className="flex items-center justify-between rounded-2xl bg-secondary/30 p-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white uppercase">
                      {selectedRide.driverId.fullName ? selectedRide.driverId.fullName.slice(0, 2) : "DR"}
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
                    <div className="text-[10px] text-muted-foreground">{selectedRide.remainingSeats} seats available</div>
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
                      <span className="font-mono font-bold text-sm w-6 text-center">{requestSeats}</span>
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
                      Seats are reserved once the driver accepts. You can track this ride's live status anytime.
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
                    {requestBusy ? "Submitting…" : `Request Ride (₹${selectedRide.pricePerSeat * requestSeats})`}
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
