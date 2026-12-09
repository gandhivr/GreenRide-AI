/**
 * M6 (6h, 6g): the driver's live session, on every driver page. Mounted once in RoleLayout, it owns the
 * state from GET /commute/live, the heartbeat (every 20 s), the GPS watch while online, the offer queue
 * and the offer sheet, so an offer reaches the driver wherever they are in the app. A reload or a
 * reconnect re-reads the server state (nothing is kept only in the browser).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { liveApi, type DriverLiveState, type OfferView } from "@/lib/api/live";
import { acquireLiveSocket, releaseLiveSocket } from "@/lib/live/live-socket";
import { upsertOffer, closeOffer, type QueuedOffer } from "@/lib/live/offers";
import { ApiRequestError } from "@/lib/ride-api";
import { fixTime } from "@/lib/live/pickup";
import {
  DriverLiveContext as Ctx,
  type DriverLive,
  type GoOnlineOptions,
} from "./driver-live-context";
import { LiveOfferSheet } from "./LiveOfferSheet";

const toQueued = (o: OfferView): QueuedOffer => ({ ...o, receivedAtMs: Date.now() }) as QueuedOffer;

type Fix = { lat: number; lng: number; accuracy: number; timestamp: number };

/** A stationary phone's watch does not fire again, so the heartbeat asks for a fresh fix when the last is old. */
function currentFix(): Promise<Fix | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: fixTime(pos.timestamp, Date.now(), 15_000),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 8_000 },
    );
  });
}

const withdrawText: Record<string, string> = {
  taken: "Taken by another driver",
  cancelled: "Cancelled by the passenger",
  expired: "Time's up",
  seat_full: "Your seats are full",
  driver_offline: "You went offline",
};

export function DriverLiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DriverLiveState | null>(null);
  const [offers, setOffers] = useState<QueuedOffer[]>([]);
  const [closing, setClosing] = useState<Record<string, string>>({});
  const [geoError, setGeoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fix = useRef<Fix | null>(null);
  const sentFirstFix = useRef(false);
  /** Offers the driver already answered (or that failed): a poll or resync never shows them again. */
  const handled = useRef(new Set<string>());
  const closingRef = useRef(closing);
  closingRef.current = closing;

  const refresh = useCallback(async () => {
    try {
      const s = await liveApi.driverState();
      setState(s);
      setOffers((q) => {
        let next = q.filter(
          (o) => closingRef.current[o.offerId] || s.openOffers.some((x) => x.offerId === o.offerId),
        );
        for (const o of s.openOffers) {
          if (handled.current.has(o.offerId)) continue;
          next = upsertOffer(next, next.find((x) => x.offerId === o.offerId) ?? toQueued(o));
        }
        return next;
      });
    } catch {
      // Not signed in as a driver yet, or offline: the card simply stays hidden.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  /** Keep a closed offer on screen for 2 s with the reason, then drop it. */
  const showClosing = useCallback((offerId: string, text: string) => {
    setClosing((c) => ({ ...c, [offerId]: text }));
    window.setTimeout(() => {
      setOffers((q) => closeOffer(q, offerId));
      setClosing((c) => {
        const rest = { ...c };
        delete rest[offerId];
        return rest;
      });
    }, 2000);
  }, []);

  const enabled = Boolean(state?.enabled);
  useEffect(() => {
    if (!enabled) return;
    const s = acquireLiveSocket();
    const onOffer = (o: OfferView) => {
      if (handled.current.has(o.offerId)) return;
      setOffers((q) => upsertOffer(q, toQueued(o)));
      try {
        navigator.vibrate?.(200);
      } catch {
        // no vibration support
      }
    };
    const onWithdrawn = (p: { offerId: string; reason: string }) =>
      showClosing(p.offerId, withdrawText[p.reason] ?? "No longer available");
    const onClosed = (p: { offerId: string }) => setOffers((q) => closeOffer(q, p.offerId));
    const onChange = () => void refresh();
    let connectedOnce = false;
    const onConnect = () => {
      if (connectedOnce) void refresh(); // resync after a reconnect
      connectedOnce = true;
    };
    s.on("live_offer", onOffer);
    s.on("live_offer_withdrawn", onWithdrawn);
    s.on("live_offer_closed", onClosed);
    s.on("commute_session_updated", onChange);
    s.on("commute_session_ended", onChange);
    s.on("connect", onConnect);
    return () => {
      s.off("live_offer", onOffer);
      s.off("live_offer_withdrawn", onWithdrawn);
      s.off("live_offer_closed", onClosed);
      s.off("commute_session_updated", onChange);
      s.off("commute_session_ended", onChange);
      s.off("connect", onConnect);
      releaseLiveSocket();
    };
  }, [enabled, refresh, showClosing]);

  const sessionId = state?.session?.status === "online" ? state.session.id : null;
  const heartbeatSec = state?.session?.heartbeatSec ?? 20;

  const beat = useCallback(async () => {
    let f = fix.current;
    if (!f || Date.now() - f.timestamp > 30_000) {
      const again = await currentFix();
      if (again) {
        fix.current = again;
        f = again;
      }
    }
    const fresh = f && Date.now() - f.timestamp < 60_000 ? f : null;
    try {
      const r = await liveApi.heartbeat(
        fresh
          ? {
              lat: fresh.lat,
              lng: fresh.lng,
              accuracyM: Math.round(fresh.accuracy),
              capturedAt: new Date(fresh.timestamp).toISOString(),
            }
          : undefined,
      );
      if (r.session.status !== "online") await refresh();
      else setState((prev) => (prev ? { ...prev, session: r.session } : prev));
    } catch (e) {
      if (e instanceof ApiRequestError && (e.code === "NOT_ONLINE" || e.status === 404))
        await refresh();
    }
  }, [refresh]);

  // GPS while online (a from-campus driver waiting at the gate is fine without it).
  useEffect(() => {
    if (!sessionId || typeof navigator === "undefined" || !navigator.geolocation) return;
    sentFirstFix.current = false;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        fix.current = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: fixTime(pos.timestamp, Date.now(), 10_000),
        };
        setGeoError(null);
        if (!sentFirstFix.current) {
          sentFirstFix.current = true;
          void beat();
        }
      },
      (err) =>
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? "Location is blocked for GreenRide."
            : "Your location is not available right now.",
        ),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [sessionId, beat]);

  useEffect(() => {
    if (!sessionId) return;
    void beat();
    const t = window.setInterval(() => void beat(), heartbeatSec * 1000);
    return () => window.clearInterval(t);
  }, [sessionId, heartbeatSec, beat]);

  // Offers also arrive by polling every 10 s while online, in case the socket is down.
  useEffect(() => {
    if (!sessionId) return;
    const t = window.setInterval(() => {
      liveApi
        .offers()
        .then(({ offers: open }) =>
          setOffers((q) => {
            let next = q.filter(
              (x) => closingRef.current[x.offerId] || open.some((o) => o.offerId === x.offerId),
            );
            for (const o of open) {
              if (handled.current.has(o.offerId)) continue;
              next = upsertOffer(next, next.find((x) => x.offerId === o.offerId) ?? toQueued(o));
            }
            return next;
          }),
        )
        .catch(() => undefined);
    }, 10_000);
    return () => window.clearInterval(t);
  }, [sessionId]);

  const goOnline = useCallback(
    async (o: GoOnlineOptions) => {
      setBusy(true);
      try {
        await liveApi.goOnline(o);
        await refresh();
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const goOffline = useCallback(async () => {
    setBusy(true);
    try {
      const r = await liveApi.goOffline();
      setOffers([]);
      await refresh();
      return { cancelled: r.ride.cancelled };
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  const accept = useCallback(
    async (offer: QueuedOffer) => {
      handled.current.add(offer.offerId);
      try {
        const r = await liveApi.accept(offer.requestId, offer.offerId);
        setOffers((q) => closeOffer(q, offer.offerId));
        void refresh();
        return r.booking ? { rideId: r.booking.rideId } : null;
      } catch (e) {
        const code = e instanceof ApiRequestError ? e.code : undefined;
        const text =
          code === "OFFER_TAKEN"
            ? withdrawText.taken
            : code === "OFFER_EXPIRED"
              ? withdrawText.expired
              : code === "REQUEST_CLOSED"
                ? withdrawText.cancelled
                : e instanceof Error
                  ? e.message
                  : "Could not accept this ride";
        showClosing(offer.offerId, text);
        // Refused for a reason on the driver's side (location, seats, campus): pass the request on at once
        // instead of letting it wait out the 40 s. A closed offer simply answers with an error here.
        if (e instanceof ApiRequestError)
          void liveApi.decline(offer.requestId, offer.offerId).catch(() => undefined);
        return null;
      }
    },
    [refresh, showClosing],
  );

  const decline = useCallback(async (offer: QueuedOffer) => {
    handled.current.add(offer.offerId);
    setOffers((q) => closeOffer(q, offer.offerId));
    try {
      await liveApi.decline(offer.requestId, offer.offerId);
    } catch {
      // already closed on the server: nothing to do
    }
  }, []);

  const value = useMemo<DriverLive>(
    () => ({
      state,
      offers,
      closing,
      geoError,
      busy,
      refresh,
      goOnline,
      goOffline,
      accept,
      decline,
    }),
    [state, offers, closing, geoError, busy, refresh, goOnline, goOffline, accept, decline],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {enabled && <LiveOfferSheet />}
    </Ctx.Provider>
  );
}
