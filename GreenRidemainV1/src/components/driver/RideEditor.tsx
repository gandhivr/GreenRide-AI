import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { rideRequest, ApiRequestError, type DriverRide, type RideVehicle, type RideLocation } from "@/lib/ride-api";
import { useCampusConfig, gateIdAt, campusErrorText } from "@/lib/campus";

import { LOCATION_PRESETS, findMatchingPreset, getBrowserLocation } from "@/lib/location-presets";
import { AHMEDABAD_LOCATIONS } from "@/lib/ahmedabad-locations";
import { LocationSearchInput } from "@/components/location/LocationSearchInput";
import { RoadRoutePreview } from "@/components/ride/RoadRoutePreview";
import { MapPin, Navigation, ChevronDown, ChevronUp, Zap, Clock, Sparkles, ArrowRight, Leaf } from "lucide-react";

export function RideEditor({
  ride,
  onSaved,
  onClose,
}: {
  ride?: DriverRide;
  onSaved?: () => void;
  onClose?: () => void;
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  // M5: gates come from the server's campus list (the chips update once it loads).
  const { config: campusConfig } = useCampusConfig();
  const [vehicles, setVehicles] = useState<RideVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [success, setSuccess] = useState(false);
  const [stops, setStops] = useState(ride?.intermediateStops || []);
  const [inferStops, setInferStops] = useState(!ride);
  const localTime = (value: string) => {
    const d = new Date(value);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const getDefaultDeparture = () => {
    const d = new Date(Date.now() + 30 * 60000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const [form, setForm] = useState({
    source: ride?.source.address || "",
    destination: ride?.destination.address || "",
    sourceLng: String(ride?.source.location.coordinates[0] ?? ""),
    sourceLat: String(ride?.source.location.coordinates[1] ?? ""),
    destinationLng: String(ride?.destination.location.coordinates[0] ?? ""),
    destinationLat: String(ride?.destination.location.coordinates[1] ?? ""),
    departure: ride ? localTime(ride.departureTime) : getDefaultDeparture(),
    seats: String(ride?.availableSeats || 1),
    vehicle: ride?.vehicleId?._id || "",
    price: "0",
    luggage: ride?.allowLuggage ?? true,
    helmet: ride?.helmetAvailable ?? false,
  });

  const applyRoutePreset = (presetSourceId: string, presetDestId: string, defaultPrice = 10) => {
    const matchS = LOCATION_PRESETS.find((p) => p.id === presetSourceId);
    const matchD = LOCATION_PRESETS.find((p) => p.id === presetDestId);
    if (!matchS || !matchD) return;

    setForm((f) => ({
      ...f,
      source: `${matchS.name.replace("📍 ", "")}, Ahmedabad`,
      sourceLng: String(matchS.lng),
      sourceLat: String(matchS.lat),
      destination: `${matchD.name.replace("📍 ", "")}, Ahmedabad`,
      destinationLng: String(matchD.lng),
      destinationLat: String(matchD.lat),
      price: String(defaultPrice),
    }));
    setReview(false);
    setError("");
  };

  const setQuickDepartureMins = (mins: number) => {
    const d = new Date(Date.now() + mins * 60000);
    const formatted = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setForm((f) => ({ ...f, departure: formatted }));
    setError("");
  };

  const setTomorrowMorning = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 30, 0, 0);
    const formatted = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setForm((f) => ({ ...f, departure: formatted }));
    setError("");
  };

  const applyPreset = (type: "source" | "destination", presetId: string) => {
    setReview(false);
    setError("");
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
    setReview(false);
    setGpsLoading(true);
    setError("");
    try {
      const pos = await getBrowserLocation();
      if (type === "source") {
        setForm((f) => ({
          ...f,
          source: pos.name,
          sourceLng: String(pos.lng),
          sourceLat: String(pos.lat),
        }));
      } else {
        setForm((f) => ({
          ...f,
          destination: pos.name,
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

  useEffect(() => {
    let live = true;
    rideRequest<{ vehicles: RideVehicle[] }>("/vehicles")
      .then((data) => {
        if (live) {
          setVehicles(data.vehicles);
          setForm((f) => ({ ...f, vehicle: f.vehicle || data.vehicles[0]?._id || "" }));
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  const selected = vehicles.find((v) => v._id === form.vehicle);
  const change = (key: keyof typeof form, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
    setReview(false);
    setError("");
  };

  function validate() {
    if (!form.source.trim() || !form.destination.trim()) return "Enter pickup and destination.";
    if (!form.departure || new Date(form.departure).getTime() <= Date.now())
      return "Departure time must be in the future.";
    if (!selected) return "Choose an approved vehicle.";
    if (
      !Number.isInteger(Number(form.seats)) ||
      Number(form.seats) < 1 ||
      Number(form.seats) > selected.seatCapacity
    )
      return "Seats must be within vehicle capacity.";

    // Auto-fill coordinates from presets or Ahmedabad dataset if user typed location names
    let sLng = form.sourceLng;
    let sLat = form.sourceLat;
    let dLng = form.destinationLng;
    let dLat = form.destinationLat;

    if (!sLng || !sLat) {
      const matchS = findMatchingPreset(form.source);
      if (!matchS) return "Please select a pickup location from suggestions so we can get coordinates.";
      sLng = String(matchS.lng);
      sLat = String(matchS.lat);
      setForm((prev) => ({ ...prev, sourceLng: sLng, sourceLat: sLat }));
    }
    if (!dLng || !dLat) {
      const matchD = findMatchingPreset(form.destination);
      if (!matchD) return "Please select a destination from suggestions so we can get coordinates.";
      dLng = String(matchD.lng);
      dLat = String(matchD.lat);
      setForm((prev) => ({ ...prev, destinationLng: dLng, destinationLat: dLat }));
    }

    if (
      [sLng, sLat, dLng, dLat].some(
        (v) => !v.trim() || !Number.isFinite(Number(v)),
      )
    )
      return "Please select valid pickup and destination coordinates.";
    if (
      Math.abs(Number(sLng)) > 180 ||
      Math.abs(Number(dLng)) > 180 ||
      Math.abs(Number(sLat)) > 90 ||
      Math.abs(Number(dLat)) > 90
    )
      return "Coordinates are outside the valid range.";
    if (
      Number(sLng) === Number(dLng) &&
      Number(sLat) === Number(dLat)
    )
      return "Pickup and destination must be different.";
    return "";
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = validate();
    if (message) {
      setError(message);
      return;
    }

    let sLng = form.sourceLng;
    let sLat = form.sourceLat;
    let dLng = form.destinationLng;
    let dLat = form.destinationLat;

    if (!sLng || !sLat) {
      const matchS = findMatchingPreset(form.source);
      if (!matchS) {
        setError("Please select a pickup location from suggestions so we can get coordinates.");
        return;
      }
      sLng = String(matchS.lng);
      sLat = String(matchS.lat);
    }
    if (!dLng || !dLat) {
      const matchD = findMatchingPreset(form.destination);
      if (!matchD) {
        setError("Please select a destination from suggestions so we can get coordinates.");
        return;
      }
      dLng = String(matchD.lng);
      dLat = String(matchD.lat);
    }

    setBusy(true);
    setError("");
    const location = (address: string, lng: string, lat: string): RideLocation => {
      const gateId = gateIdAt(campusConfig, Number(lat), Number(lng));
      return {
        address: address.trim(),
        location: { type: "Point", coordinates: [Number(lng), Number(lat)] },
        ...(gateId ? { gateId } : {}),
      };
    };
    try {
      await rideRequest(ride ? `/${ride._id}` : "", ride ? "PATCH" : "POST", {
        source: location(form.source, sLng, sLat),
        destination: location(form.destination, dLng, dLat),
        ...(!inferStops ? { intermediateStops: stops.map((stop,index) => ({...stop, stopOrder:index+1})) } : {}),
        departureTime: new Date(form.departure).toISOString(),
        vehicleId: form.vehicle,
        availableSeats: Number(form.seats),
        pricePerSeat: 0,
        allowLuggage: form.luggage,
        helmetAvailable: form.helmet,
      });
      setSuccess(true);
      onSaved?.();
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === "AFFILIATION_PENDING") {
        // M5: nothing was published; the request waits in the reviewer queue.
        setError(`${e.message} Nothing was published yet - try again once a reviewer confirms your campus.`);
      } else {
        setError(e instanceof ApiRequestError ? campusErrorText(e.code, e.message) : e instanceof Error ? e.message : "Unable to save ride.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status">Loading your approved vehicles…</p>;
  if (success)
    return (
      <div role="status" className="rounded-2xl border p-6">
        <p>{ride ? "Ride updated." : "Your ride has been published."}</p>
        <Link to="/driver/manage" className="text-primary underline">
          Manage my rides
        </Link>
      </div>
    );
  const field = (
    label: string,
    key: keyof typeof form,
    type = "text",
    min?: number,
    max?: number,
    isRequired = true,
  ) => (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <Input
        required={isRequired}
        type={type}
        value={String(form[key])}
        onChange={(e) => change(key, e.target.value)}
        min={min}
        max={max}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-6 rounded-3xl border bg-card p-6 shadow-subtle">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!vehicles.length ? (
        <p>
          You need to complete driver and vehicle verification before offering a ride.{" "}
          <Link to="/driver/review" className="underline">
            View verification
          </Link>
        </p>
      ) : (
        <fieldset disabled={busy} className="space-y-6">
          {/* 1-Click Campus Route Templates (Pre-fills pickup, dropoff & zero-cost campus route) */}
          <div className="rounded-2xl border border-primary/20 bg-emerald-soft/40 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-primary flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 fill-primary text-primary" />
                1-Click Campus Route Presets
              </span>
              <span className="text-[10px] text-muted-foreground font-medium">Auto-fills campus corridor (Free)</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                key="route-iscon"
                type="button"
                onClick={() => applyRoutePreset("lj-main-gate", "iscon", 0)}
                className="text-xs px-3 py-1.5 rounded-xl border border-border/80 bg-card hover:border-primary hover:bg-emerald-soft text-foreground hover:text-primary font-semibold transition-all shadow-xs active:scale-95 flex items-center gap-1.5"
              >
                <span>Main Gate</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
                <span>Iscon (Free)</span>
              </button>
              <button
                key="route-pakwan"
                type="button"
                onClick={() => applyRoutePreset("lj-sanand-gate", "pakwan", 0)}
                className="text-xs px-3 py-1.5 rounded-xl border border-border/80 bg-card hover:border-primary hover:bg-emerald-soft text-foreground hover:text-primary font-semibold transition-all shadow-xs active:scale-95 flex items-center gap-1.5"
              >
                <span>Sanand Gate</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
                <span>Pakwan (Free)</span>
              </button>
              <button
                key="route-shivranjani"
                type="button"
                onClick={() => applyRoutePreset("lj-main-gate", "shivranjani", 0)}
                className="text-xs px-3 py-1.5 rounded-xl border border-border/80 bg-card hover:border-primary hover:bg-emerald-soft text-foreground hover:text-primary font-semibold transition-all shadow-xs active:scale-95 flex items-center gap-1.5"
              >
                <span>Main Gate</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
                <span>Shivranjani (Free)</span>
              </button>
              <button
                key="route-prahlad"
                type="button"
                onClick={() => applyRoutePreset("prahlad-nagar", "lj-main-gate", 0)}
                className="text-xs px-3 py-1.5 rounded-xl border border-border/80 bg-card hover:border-primary hover:bg-emerald-soft text-foreground hover:text-primary font-semibold transition-all shadow-xs active:scale-95 flex items-center gap-1.5"
              >
                <span>Prahlad Nagar</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
                <span>Main Gate (Free)</span>
              </button>
            </div>
          </div>

          <h2 className="font-semibold text-base">Route Information</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            <LocationSearchInput
              label="Pickup Location"
              placeholder="Search pickup in Ahmedabad (e.g. LJ Campus, Bapunagar)..."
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
                setReview(false);
                setError("");
              }}
              onClear={() => {
                setForm((f) => ({ ...f, source: "", sourceLat: "", sourceLng: "" }));
                setReview(false);
              }}
              presetIds={["lj-main-gate", "lj-sanand-gate", "iscon", "pakwan"]}
              enableGpsButton={true}
              required
              disabled={busy}
              accentColor="primary"
            />

            <LocationSearchInput
              label="Destination"
              placeholder="Search destination in Ahmedabad (e.g. Bapunagar, Maninagar)..."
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
                setReview(false);
                setError("");
              }}
              onClear={() => {
                setForm((f) => ({ ...f, destination: "", destinationLat: "", destinationLng: "" }));
                setReview(false);
              }}
              presetIds={["iscon", "pakwan", "shivranjani", "prahlad-nagar"]}
              enableGpsButton={true}
              required
              disabled={busy}
              accentColor="emerald"
            />
          </div>

          {/* Road Route Preview (Geoapify Real Route & Distance/ETA) */}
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

          {/* Toggle for Advanced Coordinates */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showAdvanced ? "Hide Advanced Map Coordinates" : "⚙️ Advanced Map Pin Coordinates (Optional)"}
            </button>
          </div>

          {showAdvanced && (
            <div className="rounded-2xl border border-border bg-muted/30 p-4 space-y-4">
              <p className="text-xs font-medium text-muted-foreground">
                Coordinates are auto-filled when selecting location presets above. You can fine-tune exact pins below if needed.
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {field("Pickup longitude", "sourceLng", "number", -180, 180, false)}
                {field("Pickup latitude", "sourceLat", "number", -90, 90, false)}
                {field("Destination longitude", "destinationLng", "number", -180, 180, false)}
                {field("Destination latitude", "destinationLat", "number", -90, 90, false)}
              </div>
            </div>
          )}

          <section className="space-y-3">
            <h2 className="font-semibold">Intermediate stops</h2>
            {!ride && <label className="flex gap-2 text-sm"><input type="checkbox" checked={inferStops} onChange={e => {setInferStops(e.target.checked);setReview(false);}} />Suggest campus stops along the straight-line corridor</label>}
            {inferStops ? <p className="text-sm text-muted-foreground">Suggestions use campus presets, not road routing. Review the published stops before accepting passengers.</p> : <>
              <select aria-label="Add intermediate stop" value="" className="w-full rounded-md border bg-background p-2" onChange={e => {
                const preset = LOCATION_PRESETS.find(p=>p.id===e.target.value) || AHMEDABAD_LOCATIONS.find(p=>p.id===e.target.value);
                if(preset && stops.length<20) {
                  const lng = "lng" in preset ? preset.lng : preset.longitude;
                  const lat = "lat" in preset ? preset.lat : preset.latitude;
                  setStops([...stops,{name:preset.name.replace("📍 ",""),location:{type:"Point",coordinates:[lng,lat]},stopOrder:stops.length+1}]);
                }
                setReview(false);
              }}><option value="">Add an intermediate stop in travel order</option>
                <optgroup label="Campus Presets">
                  {LOCATION_PRESETS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                </optgroup>
                <optgroup label="Ahmedabad Landmarks">
                  {AHMEDABAD_LOCATIONS.filter(l=>!l.isCampusPreset).slice(0, 30).map(l=><option key={l.id} value={l.id}>{l.name} ({l.area})</option>)}
                </optgroup>
              </select>
              {stops.map((stop,index)=><div key={index} className="flex justify-between gap-2"><span>{index+1}. {stop.name}</span><Button type="button" variant="outline" onClick={()=>{setStops(stops.filter((_,i)=>i!==index));setReview(false);}}>Remove stop {index+1}</Button></div>)}
              {!stops.length && <p className="text-sm text-muted-foreground">Direct ride with no intermediate stops.</p>}
            </>}
          </section>
          <h2 className="font-semibold text-base">Schedule and ride details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              {field("Departure date and time", "departure", "datetime-local")}
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                <span className="text-[10px] font-semibold text-muted-foreground uppercase">Quick:</span>
                <button type="button" onClick={() => setQuickDepartureMins(15)} className="text-[11px] px-2 py-0.5 rounded-lg border bg-secondary/40 hover:bg-primary/10 hover:text-primary transition-colors">+15m</button>
                <button type="button" onClick={() => setQuickDepartureMins(30)} className="text-[11px] px-2 py-0.5 rounded-lg border bg-secondary/40 hover:bg-primary/10 hover:text-primary transition-colors">+30m</button>
                <button type="button" onClick={() => setQuickDepartureMins(60)} className="text-[11px] px-2 py-0.5 rounded-lg border bg-secondary/40 hover:bg-primary/10 hover:text-primary transition-colors">+1h</button>
                <button type="button" onClick={setTomorrowMorning} className="text-[11px] px-2 py-0.5 rounded-lg border bg-secondary/40 hover:bg-primary/10 hover:text-primary transition-colors">Tomorrow 8:30 AM</button>
              </div>
            </div>
            <label className="grid gap-2 text-sm">
              Vehicle
              <select
                className="h-10 rounded-md border bg-background px-3"
                value={form.vehicle}
                onChange={(e) => change("vehicle", e.target.value)}
              >
                {vehicles.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.company} {v.model} · {v.seatCapacity} seats
                  </option>
                ))}
              </select>
            </label>
            {field("Seats offered", "seats", "number", 1, selected?.seatCapacity)}
            <div className="flex flex-col justify-end">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                <span className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <Leaf className="h-3.5 w-3.5" /> Free Campus Carpool (₹0)
                </span>
                <p className="text-[11px] text-muted-foreground mt-0.5">GreenRide operates strictly on zero-cost carpooling.</p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-6">
            <label>
              <input
                type="checkbox"
                checked={form.luggage}
                onChange={(e) => change("luggage", e.target.checked)}
              />{" "}
              Luggage allowed
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.helmet}
                onChange={(e) => change("helmet", e.target.checked)}
              />{" "}
              Helmet available
            </label>
          </div>
          {/* Live Route Summary Card */}
          {form.source && form.destination && (
            <div role="status" className="rounded-2xl border border-primary/20 bg-emerald-soft/30 p-3.5 text-xs space-y-1">
              <div className="font-bold text-foreground flex items-center justify-between">
                <span>{form.source} → {form.destination}</span>
                <Badge className="bg-emerald-500 text-white font-bold text-[11px]">Free Campus Carpool</Badge>
              </div>
              <div className="text-muted-foreground">
                {form.departure ? new Date(form.departure).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Scheduled"} · {form.seats} seat(s) · {selected?.company} {selected?.model}
              </div>
            </div>
          )}
          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={busy}
              className="rounded-2xl bg-brand-gradient text-brand-foreground font-bold px-6 py-2 shadow-glow hover:opacity-95 active:scale-95 transition-all"
            >
              {busy ? "Publishing…" : ride ? "Save Changes" : "Publish Ride (1-Click)"}
            </Button>
            {onClose && (
              <Button type="button" variant="outline" onClick={onClose} className="rounded-2xl">
                Close editor
              </Button>
            )}
          </div>
        </fieldset>
      )}
    </form>
  );
}
