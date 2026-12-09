import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Radio, Siren } from "lucide-react";
import { SectionPage } from "@/components/role/SectionPage";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { LiveRidesMap, type LiveRideRow } from "@/components/admin/LiveRidesMap";
import { RideDetailSheet } from "@/components/admin/RideDetailSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest } from "@/lib/ride-api";
import { SOS_ENABLED } from "@/lib/features";
import { can } from "@/lib/admin-permissions";

export const Route = createFileRoute("/admin/_app/rides")({
  component: AdminLiveRidesPage,
});

const POLL_MS = 10_000;
const STALE_AFTER_SEC = 120;
const LIVE_STATUSES = ["active", "ongoing", "driver_en_route", "driver_arrived"];
type Filter = "all" | "live" | "upcoming";

const isLive = (s: string) => LIVE_STATUSES.includes(s);
const pretty = (s: string) => s.replace(/_/g, " ");

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={`capitalize ${isLive(status) ? "border-emerald-500/40 text-emerald-600" : ""}`}
    >
      {pretty(status)}
    </Badge>
  );
}

/** Human-friendly age: "just now" / "N min ago" / "N h ago" / "N d ago". */
function formatAge(sec: number): string {
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`;
  return `${Math.floor(sec / 86400)} d ago`;
}

function GpsBadge({ ageSec }: { ageSec: number | null }) {
  if (ageSec === null) return <Badge variant="secondary">No GPS</Badge>;
  if (ageSec > STALE_AFTER_SEC)
    return (
      <Badge className="bg-amber-500/15 text-amber-600 hover:bg-amber-500/15">
        Stale · {formatAge(ageSec)}
      </Badge>
    );
  return (
    <Badge className="bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/15">
      Live · {formatAge(ageSec)}
    </Badge>
  );
}

function SosBadge({ sos }: { sos: LiveRideRow["sos"] }) {
  // SOS is switched off by college decision (9 Dec 2026, lib/features.ts): no badge from old records.
  if (!SOS_ENABLED || !sos.active) return null;
  return (
    <Badge variant="destructive" className="gap-1">
      <Siren className="h-3 w-3" /> SOS{sos.count > 1 ? ` ×${sos.count}` : ""}
    </Badge>
  );
}

export function AdminLiveRidesPage() {
  const member = useMember();
  const allowed = can(member?.effectiveAdminRole, "rides.monitor");
  const [rides, setRides] = useState<LiveRideRow[] | null>(null);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    try {
      const res = await apiRequest<{ rides: LiveRideRow[] }>("/admin/rides/live");
      if (seq !== requestSeq.current) return; // stale response
      setRides(res.rides);
      setError("");
    } catch (e) {
      if (seq !== requestSeq.current) return;
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Unable to load live rides");
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      requestSeq.current++; // drop any in-flight response
    };
  }, [allowed, load]);

  const visible = useMemo(() => {
    const all = rides ?? [];
    if (filter === "live") return all.filter((r) => isLive(r.status));
    if (filter === "upcoming") return all.filter((r) => !isLive(r.status));
    return all;
  }, [rides, filter]);

  if (forbidden || (member && !allowed)) {
    return <ForbiddenState role={member?.effectiveAdminRole} />;
  }

  const open = (id: string) => setSelectedId(id);
  const time = (v: string) =>
    new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <SectionPage
      title="Live rides"
      subtitle="Rides in progress and departing today. Refreshes every 10 seconds."
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="live">Live</TabsTrigger>
              <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
            </TabsList>
          </Tabs>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Radio className="h-3 w-3 text-emerald-500" /> {visible.length} rides
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-destructive/30 p-3 text-sm"
          >
            <span className="text-destructive">{error}</span>
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        )}

        {rides === null && !error ? (
          <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" /> Loading rides...
          </div>
        ) : rides !== null ? (
          <>
            <LiveRidesMap rides={visible} selectedId={selectedId} onSelect={open} />

            {visible.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-border/60 p-12 text-center text-sm text-muted-foreground">
                No rides to show right now.
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Driver</TableHead>
                        <TableHead>Route</TableHead>
                        <TableHead>Departs</TableHead>
                        <TableHead>Pax</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>GPS</TableHead>
                        <TableHead>Alerts</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visible.map((r) => (
                        <TableRow
                          key={r.id}
                          tabIndex={0}
                          role="button"
                          aria-label={`Open ride of ${r.driver.name}`}
                          className="cursor-pointer"
                          onClick={() => open(r.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              open(r.id);
                            }
                          }}
                        >
                          <TableCell className="font-semibold">{r.driver.name}</TableCell>
                          <TableCell className="max-w-xs truncate">
                            {r.route.from} → {r.route.to}
                          </TableCell>
                          <TableCell>{time(r.departureTime)}</TableCell>
                          <TableCell>{r.passengerCount}</TableCell>
                          <TableCell>
                            <StatusBadge status={r.status} />
                          </TableCell>
                          <TableCell>
                            <GpsBadge ageSec={r.gpsAgeSec} />
                          </TableCell>
                          <TableCell>
                            <SosBadge sos={r.sos} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="space-y-3 md:hidden">
                  {visible.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => open(r.id)}
                      className="w-full rounded-2xl border border-border bg-card p-4 text-left shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{r.driver.name}</span>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {r.route.from} → {r.route.to}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span>{time(r.departureTime)}</span>
                        <span>· {r.passengerCount} pax</span>
                        <GpsBadge ageSec={r.gpsAgeSec} />
                        <SosBadge sos={r.sos} />
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        ) : null}
      </div>

      <RideDetailSheet rideId={selectedId} onClose={() => setSelectedId(null)} />
    </SectionPage>
  );
}
