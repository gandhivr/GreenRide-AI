/**
 * M6 (6h): the driver's one-tap "Go online" card on the dashboard. It uses the saved regular commute
 * (home area, gate, vehicle, seats) from GET /commute/live, so the driver only picks the direction.
 * Hidden while LIVE_COMMUTE_ENABLED is off. Offers themselves appear in the sheet that
 * DriverLiveProvider shows on every driver page.
 */
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Radio, Minus, Plus, MapPin, Clock, Power, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { LiveDirection } from "@/lib/api/live";
import { ApiRequestError } from "@/lib/ride-api";
import { endReasonText, ineligibleText } from "@/lib/live/format";
import { useDriverLive } from "./driver-live-context";

const istTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

/** Before 1 pm IST the usual trip is to campus, after it from campus (only when the server has no suggestion). */
function defaultDirection(suggested: LiveDirection | null | undefined): LiveDirection {
  if (suggested) return suggested;
  const ist = new Date(Date.now() + 330 * 60_000);
  return ist.getUTCHours() < 13 ? "to_campus" : "from_campus";
}

type Pending =
  | { kind: "confirm"; rideId: string; departureTime: string; booked: number; message: string }
  | {
      kind: "choose";
      candidates: { rideId: string; departureTime: string; bookedPassengers: number }[];
    }
  | { kind: "offline"; booked: number };

export function GoOnlineCard() {
  const live = useDriverLive();
  const state = live?.state ?? null;
  const prepared = state?.prepared ?? null;
  const [direction, setDirection] = useState<LiveDirection>("to_campus");
  const [seats, setSeats] = useState(1);
  const [departInMin, setDepartInMin] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Reset the choices only when the saved commute changes, not on every refresh.
  const suggested = prepared?.suggestedDirection;
  const seatsDefault = prepared?.seatsDefault;
  useEffect(() => {
    if (seatsDefault === undefined) return;
    setDirection(defaultDirection(suggested));
    setSeats(seatsDefault);
  }, [suggested, seatsDefault]);

  if (!live || !state?.enabled) return null;
  const session = state.session?.status === "online" ? state.session : null;

  const run = async (extra: { rideId?: string; confirmReuse?: string } = {}) => {
    setError(null);
    setNotice(null);
    setPending(null);
    try {
      await live.goOnline({
        direction,
        seats,
        departInMin: direction === "from_campus" ? departInMin : undefined,
        ...extra,
      });
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === "CONFIRM_REUSE_REQUIRED" && e.details) {
        setPending({
          kind: "confirm",
          rideId: String(e.details.rideId),
          departureTime: String(e.details.departureTime),
          booked: Number(e.details.bookedPassengers ?? 0),
          message: e.message,
        });
        return;
      }
      if (
        e instanceof ApiRequestError &&
        e.code === "CANDIDATE_CHOICE_REQUIRED" &&
        Array.isArray(e.details?.candidates)
      ) {
        setPending({
          kind: "choose",
          candidates: e.details.candidates as {
            rideId: string;
            departureTime: string;
            bookedPassengers: number;
          }[],
        });
        return;
      }
      setError(e instanceof Error ? e.message : "Could not go online");
    }
  };

  const offline = async () => {
    setPending(null);
    setError(null);
    try {
      const r = await live.goOffline();
      setNotice(
        r?.cancelled
          ? "You are offline. Your unbooked live ride was removed."
          : "You are offline. Booked passengers keep their ride.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not go offline");
    }
  };

  const gateLabel = prepared?.gate.label ?? "campus";
  const booked = state.ride?.bookedSeats ?? 0;

  return (
    <section
      aria-labelledby="go-online-title"
      className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
      data-testid="go-online-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="go-online-title" className="inline-flex items-center gap-2 text-base font-bold">
          <Radio className="h-4 w-4 text-primary" aria-hidden="true" /> Live commute
        </h2>
        {session ? (
          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Online</Badge>
        ) : (
          <Badge variant="outline">Offline</Badge>
        )}
      </div>

      {session ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm font-semibold">
            {session.direction === "to_campus"
              ? `To ${session.destination.label}`
              : `From ${session.origin.label}`}
            {" · "}
            {session.seatsFree} of {session.seatsOffered} seats free
          </p>
          <p
            role="status"
            aria-live="polite"
            className={
              session.eligible
                ? "text-sm text-emerald-700 dark:text-emerald-400"
                : "text-sm text-amber-700 dark:text-amber-400"
            }
          >
            {session.eligible ? "Receiving ride offers" : ineligibleText(session.ineligibleReason)}
          </p>
          {live.geoError && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              {live.geoError}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            <Clock className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            Online until {istTime(session.expiresAt)}
            {session.direction === "from_campus" && session.phase === "waiting_at_origin"
              ? ` · leaving ${istTime(session.departAt)}`
              : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            {booked > 0 && (
              <Button asChild size="sm" className="rounded-xl">
                <Link to="/driver/today">Open today's ride ({booked} booked)</Link>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl"
              disabled={live.busy}
              onClick={() => void live.refresh().then(() => undefined)}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl"
              disabled={live.busy}
              onClick={() =>
                booked > 0 ? setPending({ kind: "offline", booked }) : void offline()
              }
            >
              <Power className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Go offline
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {state.lastSession?.endReason && (
            <p className="text-xs text-muted-foreground">
              {endReasonText(state.lastSession.endReason)}.
            </p>
          )}
          {state.blockers.length > 0 && (
            <ul className="space-y-1 text-sm text-amber-700 dark:text-amber-400">
              {state.blockers.map((b) => (
                <li key={b.code}>{b.message}</li>
              ))}
            </ul>
          )}
          {prepared ? (
            <>
              <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 gap-2">
                {(["to_campus", "from_campus"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={direction === d}
                    onClick={() => setDirection(d)}
                    className={`rounded-2xl border px-3 py-2 text-left text-sm transition ${
                      direction === d
                        ? "border-primary bg-primary/10 font-semibold"
                        : "border-border/60"
                    }`}
                  >
                    <MapPin className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                    {d === "to_campus"
                      ? `${prepared.homeArea.label} → ${gateLabel}`
                      : `${gateLabel} → ${prepared.homeArea.label}`}
                  </button>
                ))}
              </div>
              {direction === "from_campus" && (
                <div role="radiogroup" aria-label="Leaving" className="flex flex-wrap gap-2">
                  {prepared.departInMinOptions.map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={departInMin === m}
                      onClick={() => setDepartInMin(m)}
                      className={`rounded-full border px-3 py-1 text-xs ${departInMin === m ? "border-primary bg-primary/10 font-semibold" : "border-border/60"}`}
                    >
                      {m === 0 ? "Leaving now" : `In ${m} min`}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-3">
                <span className="text-sm" id="live-seats-label">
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
                  aria-labelledby="live-seats-label"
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
                  disabled={seats >= prepared.seatsMax}
                  onClick={() => setSeats((n) => Math.min(prepared.seatsMax, n + 1))}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
                <span className="text-xs text-muted-foreground">{prepared.vehicle.label}</span>
              </div>
              <Button
                className="w-full rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow"
                disabled={live.busy || state.blockers.some((b) => b.code === "AFFILIATION_PENDING")}
                onClick={() => void run()}
              >
                <Radio className="mr-2 h-4 w-4" aria-hidden="true" />
                {direction === "to_campus"
                  ? `Go online · to ${gateLabel}`
                  : `Go online · from ${gateLabel}`}
              </Button>
              <p className="text-xs text-muted-foreground">
                Offers arrive only while GreenRide is open on this device. Your exact home is never
                shown to riders.
              </p>
            </>
          ) : (
            state.blockers.length === 0 && (
              <p className="text-sm text-muted-foreground">Loading your saved commute…</p>
            )
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {notice}
        </p>
      )}

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          {pending?.kind === "confirm" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Go online for your booked ride?</AlertDialogTitle>
                <AlertDialogDescription>
                  {pending.booked} passenger(s) are booked for your ride at{" "}
                  {istTime(pending.departureTime)}. Going online now keeps their booking and its
                  time; new riders can join it.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Not now</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => void run({ rideId: pending.rideId, confirmReuse: pending.rideId })}
                >
                  Go online for it
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
          {pending?.kind === "choose" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Which ride are you driving?</AlertDialogTitle>
                <AlertDialogDescription>
                  You have more than one ride on this route. Choose one.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="grid gap-2">
                {pending.candidates.map((c) => (
                  <Button
                    key={c.rideId}
                    variant="outline"
                    className="justify-start rounded-xl"
                    onClick={() => void run({ rideId: c.rideId, confirmReuse: c.rideId })}
                  >
                    {istTime(c.departureTime)} · {c.bookedPassengers} booked
                  </Button>
                ))}
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
              </AlertDialogFooter>
            </>
          )}
          {pending?.kind === "offline" && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Go offline?</AlertDialogTitle>
                <AlertDialogDescription>
                  You stop getting new offers. Your {pending.booked} booked passenger(s) keep their
                  ride: open today's ride to pick them up.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Stay online</AlertDialogCancel>
                <AlertDialogAction onClick={() => void offline()}>Go offline</AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
