/**
 * M6 (6h): the passenger's "Ride now" card. One request (pickup, campus gate or meeting point, seats);
 * the server asks up to 3 suitable drivers at a time and the first to accept books the ride. Counts show
 * how many drivers can take the route and how many are being asked now, never who or where they are.
 * Hidden while LIVE_COMMUTE_ENABLED is off.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Zap, Crosshair, Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmergencyCallButton } from "@/components/safety/EmergencyCallButton";
import {
  liveApi,
  newClientRequestId,
  type LiveDirection,
  type PreviewCounts,
  type RequestView,
  type TripInput,
} from "@/lib/api/live";
import { useCampusConfig } from "@/lib/campus";
import { bookingFinished, previewLine, requestHeadline, searchingLine } from "@/lib/live/format";
import { secondsLeft } from "@/lib/live/countdown";
import { fixTime, gpsPickup } from "@/lib/live/pickup";
import { acquireLiveSocket, releaseLiveSocket } from "@/lib/live/live-socket";
import { ApiRequestError } from "@/lib/ride-api";

type Place = { lat: number; lng: number; label: string; refId?: string; gateId?: string };

export function RideNowCard() {
  const { config } = useCampusConfig();
  const [enabled, setEnabled] = useState(false);
  const [request, setRequest] = useState<RequestView | null>(null);
  const [receivedAtMs, setReceivedAtMs] = useState(Date.now());
  const [direction, setDirection] = useState<LiveDirection>(() =>
    new Date(Date.now() + 330 * 60_000).getUTCHours() < 13 ? "to_campus" : "from_campus",
  );
  const [home, setHome] = useState<Place | null>(null); // the non-campus end
  const [gateId, setGateId] = useState<string>("");
  const [seats, setSeats] = useState(1);
  const [preview, setPreview] = useState<PreviewCounts | null>(null);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const clientId = useRef<string | null>(null);

  const gates = useMemo(() => (config?.campuses ?? []).flatMap((c) => c.gates), [config]);
  const meetingPoints = config?.meetingPoints ?? [];
  useEffect(() => {
    if (!gateId && gates[0]) setGateId(gates[0].id);
  }, [gates, gateId]);

  const load = useCallback(async () => {
    try {
      const r = await liveApi.current();
      setEnabled(r.enabled);
      setRequest(r.request);
      setReceivedAtMs(Date.now());
    } catch {
      // not signed in yet: the card stays hidden
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Live updates: the socket first, a 5 s poll while searching as the fallback, and a resync on reconnect.
  useEffect(() => {
    if (!enabled) return;
    const s = acquireLiveSocket();
    const onUpdate = (r: RequestView) => {
      setRequest((cur) => (!cur || cur.id === r.id ? r : cur));
      setReceivedAtMs(Date.now());
      if (r.status === "accepted") void load(); // fetch the booking summary
    };
    let connectedOnce = false;
    const onConnect = () => {
      if (connectedOnce) void load();
      connectedOnce = true;
    };
    s.on("live_request_updated", onUpdate);
    s.on("connect", onConnect);
    return () => {
      s.off("live_request_updated", onUpdate);
      s.off("connect", onConnect);
      releaseLiveSocket();
    };
  }, [enabled, load]);

  const searching = request?.status === "searching";
  useEffect(() => {
    if (!searching) return;
    const poll = window.setInterval(() => void load(), 5000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [searching, load]);

  const gate = gates.find((g) => g.id === gateId) ?? null;
  const trip: TripInput | null = useMemo(() => {
    if (!home || !gate) return null;
    const gatePlace = { lat: gate.lat, lng: gate.lng, label: gate.name, gateId: gate.id };
    return direction === "to_campus"
      ? { pickup: home, destination: { gateId: gate.id }, seats }
      : {
          pickup: gatePlace,
          destination: { lat: home.lat, lng: home.lng, label: home.label },
          seats,
        };
  }, [home, gate, direction, seats]);

  // Debounced counts while the rider is choosing (12 a minute at most on the server).
  const reqStatus = request?.status;
  const finished = request ? bookingFinished(request) : false;
  const busyRequest = reqStatus === "searching" || (reqStatus === "accepted" && !finished);
  useEffect(() => {
    if (!enabled || !trip || busyRequest) {
      setPreview(null);
      return;
    }
    let alive = true;
    const t = window.setTimeout(() => {
      liveApi
        .preview(trip)
        .then((p) => {
          if (!alive) return;
          setPreview(p);
          setPreviewNote(null);
        })
        .catch((e: unknown) => {
          if (!alive) return;
          setPreview(null);
          setPreviewNote(
            e instanceof ApiRequestError && e.status === 429
              ? "Counts paused for a minute. You can still request a ride."
              : null,
          );
        });
    }, 600);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [enabled, trip, busyRequest]);

  if (!enabled) return null;

  const pickMyLocation = () => {
    setGpsNote(null);
    if (!navigator.geolocation) {
      setGpsNote("Location is not available on this device. Choose a meeting point instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const g = gpsPickup(
          {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestamp: fixTime(pos.timestamp, Date.now(), 30_000),
          },
          Date.now(),
        );
        if (g.ok) setHome({ ...g.point, label: "My current location" });
        else
          setGpsNote(
            g.reason === "inaccurate"
              ? `Your location is only accurate to ${g.accuracyM} m. Choose a meeting point instead.`
              : "Your location is not available right now. Choose a meeting point instead.",
          );
      },
      () => setGpsNote("Location is blocked for GreenRide. Choose a meeting point instead."),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
    );
  };

  const submit = async () => {
    if (!trip) return;
    setBusy(true);
    setError(null);
    clientId.current ??= newClientRequestId();
    try {
      const r = await liveApi.request({ ...trip, clientRequestId: clientId.current });
      clientId.current = null;
      setRequest(r.request);
      setReceivedAtMs(Date.now());
    } catch (e) {
      // A network failure keeps the same id, so a retry cannot create a second request.
      if (e instanceof ApiRequestError) clientId.current = null;
      setError(e instanceof Error ? e.message : "Could not request a ride");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!request) return;
    setBusy(true);
    try {
      const r = await liveApi.cancel(request.id);
      setRequest(r.request);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not cancel");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const left =
    request && searching
      ? secondsLeft({
          expiresAt: request.expiresAt,
          serverNow: request.serverNow,
          receivedAtMs,
          nowMs: now,
        })
      : 0;
  const showForm = !busyRequest;

  return (
    <section
      aria-labelledby="ride-now-title"
      className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
      data-testid="ride-now-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="ride-now-title" className="inline-flex items-center gap-2 text-base font-bold">
          <Zap className="h-4 w-4 text-primary" aria-hidden="true" /> Ride now
        </h2>
        <Badge variant="outline" className="text-[10px]">
          Live
        </Badge>
      </div>

      {request && (
        <div className="mt-3 space-y-2" data-testid="live-request-status">
          <p role="status" aria-live="polite" className="text-sm font-semibold">
            {requestHeadline(request)}
          </p>
          {request.status === "searching" && (
            <>
              <p className="text-xs text-muted-foreground">{searchingLine(request)}</p>
              <p className="text-xs text-muted-foreground">
                {request.pickup.label} → {request.destination.label} · {request.seats} seat(s) ·{" "}
                {left}s left
              </p>
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl"
                disabled={busy}
                onClick={() => void cancel()}
              >
                <X className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Cancel request
              </Button>
            </>
          )}
          {request.status === "accepted" && request.booking && !finished && (
            <>
              <p className="text-sm">
                {request.booking.driverFirstName} · {request.booking.vehicleLabel} ·{" "}
                {request.booking.seats} seat(s)
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="rounded-xl">
                  <Link to="/student/track/$id" params={{ id: request.booking.rideId }}>
                    Track your ride
                  </Link>
                </Button>
                <EmergencyCallButton className="h-9" />
              </div>
            </>
          )}
          {(request.status === "no_match" || request.status === "expired") &&
            request.fallbackSearch && (
              <Button asChild size="sm" variant="outline" className="rounded-xl">
                <Link
                  to="/student/find"
                  search={{ source: request.pickup.label, destination: request.destination.label }}
                >
                  Find a scheduled ride instead
                </Link>
              </Button>
            )}
        </div>
      )}

      {showForm && (
        <div className="mt-3 space-y-3">
          <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 gap-2">
            {(["to_campus", "from_campus"] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={direction === d}
                onClick={() => setDirection(d)}
                className={`rounded-2xl border px-3 py-2 text-sm ${direction === d ? "border-primary bg-primary/10 font-semibold" : "border-border/60"}`}
              >
                {d === "to_campus" ? "To campus" : "From campus"}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">
              {direction === "to_campus" ? "Pick me up at" : "Drop me at"}
            </span>
            <div className="flex flex-wrap gap-2">
              {direction === "to_campus" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-xl"
                  onClick={pickMyLocation}
                >
                  <Crosshair className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Use my location
                </Button>
              )}
              <select
                aria-label="Meeting point"
                className="h-9 rounded-xl border border-border/60 bg-background px-2 text-sm"
                value={home?.refId ?? ""}
                onChange={(e) => {
                  const mp = meetingPoints.find((m) => m.id === e.target.value);
                  setHome(mp ? { lat: mp.lat, lng: mp.lng, label: mp.name, refId: mp.id } : null);
                }}
              >
                <option value="">Choose a meeting point…</option>
                {meetingPoints.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            {home && <p className="text-xs">Selected: {home.label}</p>}
            {gpsNote && <p className="text-xs text-amber-700 dark:text-amber-400">{gpsNote}</p>}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">
              {direction === "to_campus" ? "Campus gate" : "Leaving from"}
            </span>
            <div role="radiogroup" aria-label="Campus gate" className="flex flex-wrap gap-2">
              {gates.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="radio"
                  aria-checked={gateId === g.id}
                  onClick={() => setGateId(g.id)}
                  className={`rounded-full border px-3 py-1 text-xs ${gateId === g.id ? "border-primary bg-primary/10 font-semibold" : "border-border/60"}`}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm" id="ride-now-seats">
              Seats
            </span>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 rounded-xl"
              aria-label="One seat fewer"
              disabled={seats <= 1}
              onClick={() => setSeats((n) => Math.max(1, n - 1))}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span
              aria-labelledby="ride-now-seats"
              aria-live="polite"
              className="w-6 text-center font-bold"
            >
              {seats}
            </span>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8 rounded-xl"
              aria-label="One seat more"
              disabled={seats >= 4}
              onClick={() => setSeats((n) => Math.min(4, n + 1))}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>

          {preview && (
            <p
              className="text-xs text-muted-foreground"
              aria-live="polite"
              data-testid="live-preview"
            >
              {previewLine(preview)}
            </p>
          )}
          {previewNote && <p className="text-xs text-muted-foreground">{previewNote}</p>}

          <Button
            className="w-full rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow"
            disabled={!trip || busy}
            onClick={() => void submit()}
          >
            <Zap className="mr-2 h-4 w-4" aria-hidden="true" />{" "}
            {request ? "Request again" : "Request ride now"}
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
