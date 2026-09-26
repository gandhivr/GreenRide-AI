import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { getDriverRides, apiRequest, type DriverRide } from "@/lib/ride-api";
import { updateDriverLocation, getRideTracking } from "@/lib/api/tracking";
import { triggerRideSOS } from "@/lib/api/sos";
import { GeoMap, type GeoPoint } from "@/components/map/GeoMap";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { PassengerManifest } from "./PassengerManifest";

export function LiveDriverToday() {
  const [rides, setRides] = useState<DriverRide[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [point, setPoint] = useState<GeoPoint | undefined>();
  const [passengerPoints, setPassengerPoints] = useState<GeoPoint[]>([]);

  const watcher = useRef<number | null>(null);
  const last = useRef(0);
  const sending = useRef(false);
  const generation = useRef(0);

  const ride = rides.find((r) => r._id === selected);

  function stop() {
    generation.current++;
    if (watcher.current !== null) {
      navigator.geolocation.clearWatch(watcher.current);
      watcher.current = null;
    }
    setSharing(false);
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const rows = await getDriverRides();
      const active = rows.filter((r) =>
        ["upcoming", "scheduled", "active", "ongoing"].includes(r.rideStatus),
      );
      setRides(active);
      setSelected((id) => (active.some((r) => r._id === id) ? id : active[0]?._id || ""));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load rides");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      generation.current++;
      if (watcher.current !== null) navigator.geolocation.clearWatch(watcher.current);
    };
  }, []);

  // Poll tracking and load passenger pickup locations whenever selected ride changes
  useEffect(() => {
    stop();
    setPoint(undefined);
    setPassengerPoints([]);

    if (!selected) return;

    let live = true;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    async function pollTracking() {
      if (!selected) return;
      try {
        const tracking = await getRideTracking(selected);
        if (!live) return;
        if (tracking.trackingActive && tracking.location) {
          setPoint({
            lat: tracking.location.latitude,
            lng: tracking.location.longitude,
            label: tracking.isStale ? "Last reported position (stale)" : "Live active position",
          });
          setMessage(`Driver tracking active (${tracking.isStale ? "Stale" : "Live"}). Last updated ${tracking.secondsSinceUpdate ?? 0}s ago.`);
        }
      } catch {
        // Silently handle tracking poll errors
      }

      if (live) {
        pollTimer = setTimeout(() => void pollTracking(), 4000);
      }
    }

    async function loadPassengers() {
      if (!selected) return;
      try {
        const res = await apiRequest<{ bookings: any[] }>(`/rides/${selected}/bookings`);
        if (!live) return;
        const pts: GeoPoint[] = (res.bookings || [])
          .filter((b) => b.bookingStatus === "confirmed" || b.bookingStatus === "ongoing")
          .map((b, idx) => {
            const name = b.passengerId?.fullName || `Passenger ${idx + 1}`;
            // If booking specifies custom pickup location, use it; fallback to ride source coordinates
            const lat = b.pickupLocation?.coordinates?.[1] ?? ride?.source.location.coordinates[1] ?? 23.0373;
            const lng = b.pickupLocation?.coordinates?.[0] ?? ride?.source.location.coordinates[0] ?? 72.5074;
            return { lat, lng, label: `${name} (${b.OTPVerified ? "Boarded" : "Pickup"})` };
          });
        setPassengerPoints(pts);
      } catch {
        // Silently handle booking load errors
      }
    }

    void pollTracking();
    void loadPassengers();

    return () => {
      live = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [selected, ride?.source.location.coordinates]);

  function share() {
    if (!ride) return;
    setError("");
    if (!navigator.geolocation) {
      setError("Geolocation is unavailable in this browser.");
      return;
    }
    stop();
    last.current = 0;
    const activeGeneration = generation.current;
    setSharing(true);
    watcher.current = navigator.geolocation.watchPosition(
      async (p) => {
        if (
          activeGeneration !== generation.current ||
          sending.current ||
          Date.now() - last.current < 4000
        )
          return;
        sending.current = true;
        last.current = Date.now();
        try {
          await updateDriverLocation(ride._id, {
            latitude: p.coords.latitude,
            longitude: p.coords.longitude,
            accuracyMeters: p.coords.accuracy,
            clientTimestamp: p.timestamp,
          });
          if (activeGeneration === generation.current) {
            setPoint({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Live GPS Stream" });
            setMessage("Location shared live at " + new Date().toLocaleTimeString());
          }
        } catch (e) {
          if (activeGeneration === generation.current) {
            setError(e instanceof Error ? e.message : "Unable to share location");
            stop();
          }
        } finally {
          sending.current = false;
        }
      },
      (e) => {
        setError(e.message || "Location permission denied");
        stop();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 },
    );
  }

  async function sos() {
    if (!ride || busy) return;
    setBusy(true);
    setError("");
    try {
      await triggerRideSOS(ride._id, {
        emergencyType: "other",
        message: "Driver requested assistance through the ride screen.",
      });
      setMessage("SOS incident recorded. Contact emergency services directly if urgent.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to record SOS");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionPage
      title="Today's rides"
      subtitle="Your published and active rides, passengers and location sharing."
    >
      <div className="space-y-5">
        <Button disabled={loading || sharing} onClick={() => void load()}>
          Refresh rides
        </Button>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {message && <p role="status" className="text-sm font-medium text-emerald-600 dark:text-emerald-400">{message}</p>}
        {loading ? (
          <p>Loading rides…</p>
        ) : !rides.length ? (
          <p>
            No published or active rides.{" "}
            <Link to="/driver/offer" className="underline">
              Offer a ride
            </Link>
          </p>
        ) : (
          <>
            <label className="block">
              Ride
              <select
                aria-label="Select ride"
                className="block max-w-full rounded border bg-background p-3"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                {rides.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.source.address} → {r.destination.address} · {r.rideStatus}
                  </option>
                ))}
              </select>
            </label>
            {ride && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    {new Date(ride.departureTime).toLocaleString()} · {ride.bookedSeats} booked ·{" "}
                    {ride.availableSeats - ride.bookedSeats} remaining
                  </span>
                  {passengerPoints.length > 0 && (
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      👤 {passengerPoints.length} Passenger(s) Marked on Map
                    </span>
                  )}
                </div>
                <GeoMap
                  source={{
                    lat: ride.source.location.coordinates[1],
                    lng: ride.source.location.coordinates[0],
                    label: ride.source.address,
                  }}
                  destination={{
                    lat: ride.destination.location.coordinates[1],
                    lng: ride.destination.location.coordinates[0],
                    label: ride.destination.address,
                  }}
                  driverLocation={point}
                  passengerLocations={passengerPoints}
                />
                <div className="flex flex-wrap gap-3">
                  <Button onClick={sharing ? stop : share}>
                    {sharing ? "Stop sharing location" : "Share live location"}
                  </Button>
                  <Button variant="destructive" disabled={busy} onClick={() => void sos()}>
                    Request SOS assistance
                  </Button>
                  <Link to="/driver/manage" className="underline">
                    Start, complete or cancel ride
                  </Link>
                  <Link to="/driver/messages" className="underline">
                    Open ride chat
                  </Link>
                </div>
                <PassengerManifest rideId={ride._id} />
              </>
            )}
          </>
        )}
      </div>
    </SectionPage>
  );
}
