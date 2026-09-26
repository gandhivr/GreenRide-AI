import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rideRequest, type DriverRide, type RideVehicle, type RideLocation } from "@/lib/ride-api";

import { LOCATION_PRESETS, findMatchingPreset, getBrowserLocation } from "@/lib/location-presets";
import { MapPin, Navigation, ChevronDown, ChevronUp } from "lucide-react";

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
  const [form, setForm] = useState({
    source: ride?.source.address || "",
    destination: ride?.destination.address || "",
    sourceLng: String(ride?.source.location.coordinates[0] ?? ""),
    sourceLat: String(ride?.source.location.coordinates[1] ?? ""),
    destinationLng: String(ride?.destination.location.coordinates[0] ?? ""),
    destinationLat: String(ride?.destination.location.coordinates[1] ?? ""),
    departure: ride ? localTime(ride.departureTime) : "",
    seats: String(ride?.availableSeats || 1),
    vehicle: ride?.vehicleId?._id || "",
    price: String(ride?.pricePerSeat || 0),
    luggage: ride?.allowLuggage ?? true,
    helmet: ride?.helmetAvailable ?? false,
  });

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

    // Auto-fill coordinates from presets if user typed location names without coordinates
    let sLng = form.sourceLng;
    let sLat = form.sourceLat;
    let dLng = form.destinationLng;
    let dLat = form.destinationLat;

    if (!sLng || !sLat) {
      const matchS = findMatchingPreset(form.source);
      if (!matchS) return "Select a pickup preset, use GPS, or enter coordinates.";
      sLng = String(matchS.lng);
      sLat = String(matchS.lat);
    }
    if (!dLng || !dLat) {
      const matchD = findMatchingPreset(form.destination);
      if (!matchD) return "Select a destination preset, use GPS, or enter coordinates.";
      dLng = String(matchD.lng);
      dLat = String(matchD.lat);
    }

    if (
      [sLng, sLat, dLng, dLat].some(
        (v) => !v.trim() || !Number.isFinite(Number(v)),
      )
    )
      return "Enter valid pickup and destination coordinates.";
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
    if (!review) {
      setReview(true);
      return;
    }

    let sLng = form.sourceLng;
    let sLat = form.sourceLat;
    let dLng = form.destinationLng;
    let dLat = form.destinationLat;

    if (!sLng || !sLat) {
      const matchS = findMatchingPreset(form.source);
      if (!matchS) return;
      sLng = String(matchS.lng);
      sLat = String(matchS.lat);
    }
    if (!dLng || !dLat) {
      const matchD = findMatchingPreset(form.destination);
      if (!matchD) return;
      dLng = String(matchD.lng);
      dLat = String(matchD.lat);
    }

    setBusy(true);
    setError("");
    const location = (address: string, lng: string, lat: string): RideLocation => ({
      address: address.trim(),
      location: { type: "Point", coordinates: [Number(lng), Number(lat)] },
    });
    try {
      await rideRequest(ride ? `/${ride._id}` : "", ride ? "PATCH" : "POST", {
        source: location(form.source, sLng, sLat),
        destination: location(form.destination, dLng, dLat),
        ...(!inferStops ? { intermediateStops: stops.map((stop,index) => ({...stop, stopOrder:index+1})) } : {}),
        departureTime: new Date(form.departure).toISOString(),
        vehicleId: form.vehicle,
        availableSeats: Number(form.seats),
        pricePerSeat: Number(form.price),
        allowLuggage: form.luggage,
        helmetAvailable: form.helmet,
      });
      setSuccess(true);
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save ride.");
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
  ) => (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <Input
        required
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
          <h2 className="font-semibold text-base">Route Information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium flex items-center gap-1.5 text-foreground">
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
                  setReview(false);
                  setError("");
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
                <label className="text-sm font-medium flex items-center gap-1.5 text-foreground">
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
                  setReview(false);
                  setError("");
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
                {field("Pickup longitude", "sourceLng", "number", -180, 180)}
                {field("Pickup latitude", "sourceLat", "number", -90, 90)}
                {field("Destination longitude", "destinationLng", "number", -180, 180)}
                {field("Destination latitude", "destinationLat", "number", -90, 90)}
              </div>
            </div>
          )}

          <section className="space-y-3">
            <h2 className="font-semibold">Intermediate stops</h2>
            {!ride && <label className="flex gap-2 text-sm"><input type="checkbox" checked={inferStops} onChange={e => {setInferStops(e.target.checked);setReview(false);}} />Suggest campus stops along the straight-line corridor</label>}
            {inferStops ? <p className="text-sm text-muted-foreground">Suggestions use campus presets, not road routing. Review the published stops before accepting passengers.</p> : <>
              <select aria-label="Add intermediate stop" value="" className="w-full rounded-md border bg-background p-2" onChange={e => {
                const preset = LOCATION_PRESETS.find(p=>p.id===e.target.value);
                if(preset && stops.length<20) setStops([...stops,{name:preset.name.replace("📍 ",""),location:{type:"Point",coordinates:[preset.lng,preset.lat]},stopOrder:stops.length+1}]);
                setReview(false);
              }}><option value="">Add a campus stop in travel order</option>{LOCATION_PRESETS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
              {stops.map((stop,index)=><div key={index} className="flex justify-between gap-2"><span>{index+1}. {stop.name}</span><Button type="button" variant="outline" onClick={()=>{setStops(stops.filter((_,i)=>i!==index));setReview(false);}}>Remove stop {index+1}</Button></div>)}
              {!stops.length && <p className="text-sm text-muted-foreground">Direct ride with no intermediate stops.</p>}
            </>}
          </section>
          <h2 className="font-semibold text-base">Schedule and ride details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("Departure date and time", "departure", "datetime-local")}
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
            {field("Price per seat (₹)", "price", "number", 0)}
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
          {review && (
            <div role="status" className="rounded-2xl bg-secondary p-4">
              <h2 className="font-semibold">Review your ride</h2>
              <p>
                {form.source} → {form.destination}
              </p>
              <p>
                {new Date(form.departure).toLocaleString()} · {form.seats} seats · ₹{form.price}
                /seat
              </p>
              <p>
                {selected?.company} {selected?.model}
              </p>
            </div>
          )}
          <div className="flex gap-3">
            <Button type="submit" disabled={busy}>
              {busy
                ? "Saving…"
                : review
                  ? ride
                    ? "Confirm changes"
                    : "Confirm & publish"
                  : "Review ride"}
            </Button>
            {onClose && (
              <Button type="button" variant="outline" onClick={onClose}>
                Close editor
              </Button>
            )}
          </div>
        </fieldset>
      )}
    </form>
  );
}
