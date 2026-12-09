import { useEffect, useRef, useState } from "react";
import { Loader2, Siren } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { apiRequest } from "@/lib/ride-api";
import { SOS_ENABLED } from "@/lib/features";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";

type RideDetail = {
  ride: {
    id: string;
    status: string;
    departureTime: string;
    seats: { booked: number; available: number };
    route: { from: string; to: string };
    location: { lat: number; lng: number; precision: "exact" | "coarse" } | null;
    gpsAgeSec: number | null;
  };
  driver: { id: string; name: string };
  vehicle: { type?: string; model?: string; company?: string; color?: string } | null;
  passengers: Array<{
    name: string;
    bookingStatus: string;
    seats: number;
    boardedAt: string | null;
  }>;
  sos: Array<{
    id: string;
    by: string;
    status: string;
    type?: string;
    message?: string;
    createdAt: string;
  }>;
  timeline: Array<{ event: string; at: string; label: string }>;
};

const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString() : "—");
const pretty = (s: string) => s.replace(/_/g, " ");

export function RideDetailSheet({
  rideId,
  onClose,
}: {
  rideId: string | null;
  onClose: () => void;
}) {
  const member = useMember();
  const [detail, setDetail] = useState<RideDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const seq = useRef(0);

  const load = async (id: string) => {
    const mySeq = ++seq.current;
    setLoading(true);
    setError("");
    setForbidden(false);
    setDetail(null);
    try {
      const res = await apiRequest<RideDetail>(`/admin/rides/${encodeURIComponent(id)}`);
      if (mySeq === seq.current) setDetail(res);
    } catch (e) {
      if (mySeq !== seq.current) return;
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Unable to load ride");
    } finally {
      if (mySeq === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (rideId) void load(rideId);
    else seq.current++;
    return () => {
      seq.current++;
    };
  }, [rideId]);

  return (
    <Sheet open={!!rideId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Ride details</SheetTitle>
          <SheetDescription>
            {detail
              ? `${detail.ride.route.from} → ${detail.ride.route.to}`
              : "Passengers, timeline and safety alerts"}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 p-4">
          {forbidden ? (
            <ForbiddenState role={member?.effectiveAdminRole} />
          ) : loading ? (
            <div className="flex items-center justify-center p-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" /> Loading ride...
            </div>
          ) : error ? (
            <div role="alert" className="space-y-3 text-center text-sm">
              <p className="text-destructive">{error}</p>
              <Button size="sm" variant="outline" onClick={() => rideId && void load(rideId)}>
                Retry
              </Button>
            </div>
          ) : detail ? (
            <>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Driver</div>
                  <div className="font-semibold">{detail.driver.name}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Status</div>
                  <Badge variant="outline" className="capitalize">
                    {pretty(detail.ride.status)}
                  </Badge>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Vehicle</div>
                  <div className="font-semibold">
                    {[detail.vehicle?.company, detail.vehicle?.model].filter(Boolean).join(" ") ||
                      "—"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Departure</div>
                  <div className="font-semibold">{fmt(detail.ride.departureTime)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Location precision</div>
                  <div className="font-semibold">
                    {detail.ride.location
                      ? detail.ride.location.precision === "exact"
                        ? "Exact"
                        : "Approximate (~110 m)"
                      : "No GPS"}
                  </div>
                </div>
              </div>

              {/* SOS is switched off by college decision (9 Dec 2026, lib/features.ts). */}
              {SOS_ENABLED && (
                <section aria-label="Safety alerts" className="space-y-2">
                  <h3 className="text-sm font-bold">SOS alerts</h3>
                  {detail.sos.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No SOS raised on this ride.</p>
                  ) : (
                    detail.sos.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-sm"
                      >
                        <Siren className="mt-0.5 h-4 w-4 text-rose-500" />
                        <div>
                          <div className="font-semibold capitalize">
                            {s.by} · {pretty(s.status)}
                          </div>
                          <div className="text-xs text-muted-foreground">{fmt(s.createdAt)}</div>
                          {s.message && <div className="mt-1">{s.message}</div>}
                        </div>
                      </div>
                    ))
                  )}
                </section>
              )}

              <section aria-label="Passengers" className="space-y-2">
                <h3 className="text-sm font-bold">Passengers ({detail.passengers.length})</h3>
                {detail.passengers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No bookings yet.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {detail.passengers.map((p, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 p-3 text-sm">
                        <div>
                          <div className="font-semibold">{p.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {p.seats} seat(s) ·{" "}
                            {p.boardedAt ? `boarded ${fmt(p.boardedAt)}` : "not boarded"}
                          </div>
                        </div>
                        <Badge variant="outline" className="capitalize">
                          {pretty(p.bookingStatus)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-label="Timeline" className="space-y-2">
                <h3 className="text-sm font-bold">Timeline</h3>
                <ol className="space-y-2 border-l border-border pl-4">
                  {detail.timeline.map((t, i) => (
                    <li key={i} className="text-sm">
                      <div className="font-semibold">{t.label}</div>
                      <div className="text-xs text-muted-foreground">{fmt(t.at)}</div>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
