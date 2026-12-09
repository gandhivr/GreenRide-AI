/**
 * M6 (6h, R8): a ride offer for the driver. Pickup area, drop area, +km/+min, seats, a countdown on
 * the server's clock, Decline / Accept. No passenger name, id or exact point before acceptance. Built on
 * the Radix alert dialog (role="alertdialog", focus trapped). The countdown is announced at the start
 * and once at 10 s. Accept is disabled after the first tap; a retry is safe (the server replays it).
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MapPin, Flag, Users, Clock } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { secondsLeft, shouldAnnounce, type Announcement } from "@/lib/live/countdown";
import { offerSummary } from "@/lib/live/format";
import { useDriverLive } from "./driver-live-context";

export function LiveOfferSheet() {
  const live = useDriverLive();
  const navigate = useNavigate();
  const offer = live?.offers[0] ?? null;
  const more = Math.max(0, (live?.offers.length ?? 0) - 1);
  const closedText = offer ? live?.closing[offer.offerId] : undefined;
  const [now, setNow] = useState(() => Date.now());
  const [accepting, setAccepting] = useState(false);
  const [spoken, setSpoken] = useState("");
  const announced = useRef<{ id: string; last: Announcement }>({ id: "", last: null });

  useEffect(() => {
    if (!offer) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [offer]);

  const offerId = offer?.offerId;
  useEffect(() => {
    setAccepting(false);
    if (offerId && typeof document !== "undefined") {
      const base = document.title.replace(/^\(Ride offer\) /, "");
      document.title = `(Ride offer) ${base}`;
      return () => {
        document.title = document.title.replace(/^\(Ride offer\) /, "");
      };
    }
  }, [offerId]);

  const left = offer
    ? secondsLeft({
        expiresAt: offer.expiresAt,
        serverNow: offer.serverNow,
        receivedAtMs: offer.receivedAtMs,
        nowMs: now,
      })
    : 0;

  useEffect(() => {
    if (!offer) return;
    if (announced.current.id !== offer.offerId)
      announced.current = { id: offer.offerId, last: null };
    const next = shouldAnnounce(left, announced.current.last);
    if (next) {
      announced.current.last = next;
      setSpoken(
        next === "start" ? `New ride offer. ${left} seconds to answer.` : "10 seconds left.",
      );
    }
  }, [offer, left]);

  if (!live || !offer) return null;
  const timeUp = left <= 0 && !closedText;
  const disabled = Boolean(closedText) || timeUp || accepting;

  const onAccept = async () => {
    setAccepting(true);
    const r = await live.accept(offer);
    if (r) void navigate({ to: "/driver/today" });
    else setAccepting(false);
  };

  return (
    <AlertDialog open>
      <AlertDialogContent className="max-w-md rounded-3xl" data-testid="live-offer-sheet">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center justify-between gap-3">
            <span>Ride request on your route</span>
            <span
              className={`inline-flex min-w-14 items-center justify-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold tabular-nums ${left <= 10 ? "bg-destructive/15 text-destructive" : "bg-primary/10 text-primary"}`}
              aria-hidden="true"
            >
              <Clock className="h-3.5 w-3.5" /> {left}s
            </span>
          </AlertDialogTitle>
          <AlertDialogDescription className="sr-only">{offerSummary(offer)}</AlertDialogDescription>
        </AlertDialogHeader>
        <span className="sr-only" aria-live="assertive">
          {spoken}
        </span>
        <ul className="space-y-2.5 text-sm">
          <li className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              <span className="font-semibold">Pickup:</span> {offer.pickupArea.label}
              {typeof offer.pickupArea.offRouteKm === "number" && (
                <span className="text-muted-foreground">
                  {" "}
                  · {offer.pickupArea.offRouteKm} km off your route
                </span>
              )}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <Flag className="mt-0.5 h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              <span className="font-semibold">Drop:</span> {offer.dropArea.label}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <Users className="mt-0.5 h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              {offer.seats} seat{offer.seats === 1 ? "" : "s"} · +{offer.extraKm} km · +
              {offer.extraMin} min
              {typeof offer.pickupEtaMin === "number"
                ? ` · pickup in ~${offer.pickupEtaMin} min`
                : ""}
            </span>
          </li>
        </ul>
        <p className="text-xs text-muted-foreground">
          The passenger's name and exact pickup are shared once you accept. Round {offer.round}.
          {more > 0 ? ` ${more} more waiting.` : ""}
        </p>
        {(closedText || timeUp) && (
          <p role="alert" className="rounded-xl bg-muted px-3 py-2 text-sm font-semibold">
            {closedText ?? "Time's up"}
          </p>
        )}
        <AlertDialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            className="min-h-11 flex-1"
            disabled={accepting}
            onClick={() => void live.decline(offer)}
          >
            {closedText || timeUp ? "Close" : "Decline"}
          </Button>
          <Button className="min-h-11 flex-1" disabled={disabled} onClick={() => void onAccept()}>
            {accepting ? "Booking…" : "Accept"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
