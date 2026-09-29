import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { rideRequest, campusDateTime, type RideSearchResult, type SearchSuggestion } from "@/lib/ride-api";
import { LOCATION_PRESETS, findMatchingPreset, getBrowserLocation } from "@/lib/location-presets";
import { MapPin, Navigation, ChevronDown, ChevronUp } from "lucide-react";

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
  const [showAdvanced, setShowAdvanced] = useState(false);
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
      departureDate: "",
      time: "",
      availableSeats: "1",
      pickupRadius: "2000",
      destinationRadius: "2000",
      luggage: false,
      helmet: false,
    };
  });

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

  const [result, setResult] = useState<RideSearchResult | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [submitted, setSubmitted] = useState<Record<string, string> | null>(null);

  const applyPreset = (type: "source" | "destination", presetId: string) => {
    const p = LOCATION_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    if (type === "source") {
      setForm((f) => ({
        ...f,
        source: p.name.replace("📍 ", ""),
        sourceLng: String(p.lng),
        sourceLat: String(p.lat),
      }));
    } else {
      setForm((f) => ({
        ...f,
        destination: p.name.replace("📍 ", ""),
        destinationLng: String(p.lng),
        destinationLat: String(p.lat),
      }));
    }
  };

  const handleUseGps = async (type: "source" | "destination") => {
    setGpsLoading(true);
    setError("");
    try {
      const pos = await getBrowserLocation();
      if (type === "source") {
        setForm((f) => ({
          ...f,
          source: pos.name || "Gota / Vasant Nagar Township",
          sourceLng: String(pos.lng),
          sourceLat: String(pos.lat),
        }));
      } else {
        setForm((f) => ({
          ...f,
          destination: pos.name || "Gota / Vasant Nagar Township",
          destinationLng: String(pos.lng),
          destinationLat: String(pos.lat),
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to get current location");
    } finally {
      setGpsLoading(false);
    }
  };

  async function search(query: Record<string, string>, page = 1) {
    setBusy(true);
    setError("");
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
    if ("departureDate" in suggestion.criteriaOverride && suggestion.criteriaOverride.departureDate === undefined) {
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

    // Auto-fill from preset matching if user typed location names without coordinates
    if (!sLng || !sLat) {
      const matchedSource = findMatchingPreset(form.source);
      if (!matchedSource) { setError("Select a pickup preset, use GPS, or enter coordinates."); return; }
      sLng = String(matchedSource.lng);
      sLat = String(matchedSource.lat);
    }
    if (!dLng || !dLat) {
      const matchedDest = findMatchingPreset(form.destination);
      if (!matchedDest) { setError("Select a destination preset, use GPS, or enter coordinates."); return; }
      dLng = String(matchedDest.lng);
      dLat = String(matchedDest.lat);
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
    if (form.time)
      query.preferredTime = new Date(`${form.departureDate || new Date().toISOString().slice(0, 10)}T${form.time}:00+05:30`).toISOString();
    if (form.luggage) query.allowLuggage = "true";
    if (form.helmet) query.helmetAvailable = "true";
    void search(query);
  }

  const field = (
    label: string,
    key: keyof typeof form,
    type = "text",
    min?: number,
    max?: number,
    required = true,
  ) => (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <Input
        type={type}
        required={required}
        min={min}
        max={max}
        step={type === "number" ? (key === "availableSeats" ? "1" : "any") : undefined}
        value={String(form[key])}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
    </label>
  );

  return (
    <SectionPage
      title="Find a ride"
      subtitle="Search campus rides by route, time, and seats. Times are in India Standard Time."
    >
      <form onSubmit={submit} className="mb-6 rounded-3xl border bg-card p-6 shadow-subtle">
        <fieldset disabled={busy} className="space-y-5">
          {/* Preset Location Pickers */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold flex items-center gap-1.5 text-foreground">
                  <MapPin className="h-4 w-4 text-primary" /> Pickup Location
                </label>
                <button
                  type="button"
                  onClick={() => handleUseGps("source")}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  <Navigation className="h-3 w-3" /> {gpsLoading ? "Locating..." : "Use My GPS"}
                </button>
              </div>
              <Input
                type="text"
                required
                placeholder="e.g. LJ Campus Gate 1"
                value={form.source}
                onChange={(e) => {
                  const val = e.target.value;
                  const match = findMatchingPreset(val);
                  setForm((f) => ({
                    ...f,
                    source: val,
                    sourceLng: match ? String(match.lng) : "",
                    sourceLat: match ? String(match.lat) : "",
                  }));
                }}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {LOCATION_PRESETS.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset("source", p.id)}
                    className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium hover:border-primary hover:bg-emerald-soft transition-colors"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold flex items-center gap-1.5 text-foreground">
                  <MapPin className="h-4 w-4 text-emerald-600" /> Destination
                </label>
                <button
                  type="button"
                  onClick={() => handleUseGps("destination")}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                >
                  <Navigation className="h-3 w-3" /> {gpsLoading ? "Locating..." : "Use My GPS"}
                </button>
              </div>
              <Input
                type="text"
                required
                placeholder="e.g. Iscon Cross Roads"
                value={form.destination}
                onChange={(e) => {
                  const val = e.target.value;
                  const match = findMatchingPreset(val);
                  setForm((f) => ({
                    ...f,
                    destination: val,
                    destinationLng: match ? String(match.lng) : "",
                    destinationLat: match ? String(match.lat) : "",
                  }));
                }}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {LOCATION_PRESETS.slice(2, 6).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset("destination", p.id)}
                    className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium hover:border-primary hover:bg-emerald-soft transition-colors"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 pt-2">
            {field("Date", "departureDate", "date")}
            {field("Preferred time (optional)", "time", "time", undefined, undefined, false)}
            {field("Seats needed", "availableSeats", "number", 1, 8)}
          </div>

          {/* Toggle for Advanced Coordinates */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showAdvanced ? "Hide Advanced Coordinates & Search Radii" : "⚙️ Advanced Coordinates & Search Radii (Optional)"}
            </button>
          </div>

          {showAdvanced && (
            <div className="rounded-2xl border border-border bg-muted/30 p-4 space-y-4">
              <p className="text-xs font-medium text-muted-foreground">
                Coordinates are auto-filled when picking campus locations above. You can fine-tune exact map pins below if needed.
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {field("Pickup longitude", "sourceLng", "number", -180, 180, false)}
                {field("Pickup latitude", "sourceLat", "number", -90, 90, false)}
                {field("Destination longitude", "destinationLng", "number", -180, 180, false)}
                {field("Destination latitude", "destinationLat", "number", -90, 90, false)}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {field("Maximum pickup distance (m)", "pickupRadius", "number", 100, 10000, false)}
                {field("Maximum destination distance (m)", "destinationRadius", "number", 100, 10000, false)}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.luggage}
                onChange={(e) => setForm((f) => ({ ...f, luggage: e.target.checked }))}
                className="rounded border-border"
              />{" "}
              Prefer luggage space
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.helmet}
                onChange={(e) => setForm((f) => ({ ...f, helmet: e.target.checked }))}
                className="rounded border-border"
              />{" "}
              Prefer a helmet
            </label>
          </div>
          <Button disabled={busy} type="submit">
            {busy ? "Searching…" : "Search rides"}
          </Button>
        </fieldset>
      </form>
      {error && (
        <p role="alert" className="mb-4 text-destructive">
          {error}
        </p>
      )}
      {busy && <p role="status">Finding compatible rides…</p>}
      {result && (
        <>
          <p role="status" className="mb-4">
            {result.total
              ? `${result.total} suitable rides found`
              : "No suitable rides found for this route. Try increasing your pickup distance or adjusting your departure time."}
          </p>
          {result.total === 0 && result.suggestions && result.suggestions.length > 0 && (
            <div className="mb-6 space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <h3 className="text-sm font-semibold text-primary">Suggestions to find available rides:</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.suggestions.map((s, idx) => (
                  <div key={idx} className="flex flex-col justify-between rounded-xl border bg-card p-3 shadow-xs">
                    <div>
                      <h4 className="text-xs font-bold text-foreground">{s.title}</h4>
                      <p className="mt-1 text-xs text-muted-foreground">{s.description}</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground"
                      onClick={() => applySuggestion(s)}
                    >
                      Apply Suggestion
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {result.rides.map((ride) => (
              <article key={ride._id} className="space-y-3 rounded-3xl border bg-card p-6">
                <Badge>
                  {ride.matchScore}% · {ride.matchLabel}
                </Badge>
                <h2 className="text-lg font-semibold">
                  {ride.source.address} → {ride.destination.address}
                </h2>
                <p>
                  {ride.driverId.fullName} · {ride.vehicleId?.company} {ride.vehicleId?.model}
                </p>
                <p>{campusDateTime(ride.departureTime)} IST</p>
                <p>
                  {ride.remainingSeats} seats remaining · ₹{ride.pricePerSeat}/seat
                </p>
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                  {ride.matchReasons?.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                <Link
                  to="/student/ride/$id"
                  params={{ id: ride._id }}
                  className="inline-block font-medium text-primary underline"
                >
                  View ride
                </Link>
              </article>
            ))}
          </div>
          {result.pages > 1 && (
            <nav aria-label="Search pages" className="mt-6 flex items-center gap-4">
              <Button
                variant="outline"
                disabled={busy || result.page <= 1}
                onClick={() => submitted && void search(submitted, result.page - 1)}
              >
                Previous
              </Button>
              <span>
                Page {result.page} of {result.pages}
              </span>
              <Button
                variant="outline"
                disabled={busy || result.page >= result.pages}
                onClick={() => submitted && void search(submitted, result.page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </SectionPage>
  );
}
