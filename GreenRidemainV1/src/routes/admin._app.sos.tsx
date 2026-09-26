import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  MapPin,
  CheckCircle2,
  User,
  Car,
  Clock,
  Shield,
  RefreshCw,
  Eye,
  Phone,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  getActiveSOSIncidents,
  acknowledgeSOSIncident,
  resolveSOSIncident,
  SOSIncident,
} from "@/lib/api/sos";

export const Route = createFileRoute("/admin/_app/sos")({
  component: AdminSOSPage,
});

function AdminSOSPage() {
  const [incidents, setIncidents] = useState<SOSIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [actionInProgress, setActionInProgress] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchIncidents = async () => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getActiveSOSIncidents(page, 20);
      setIncidents(data.incidents || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.totalCount || 0);
    } catch (err: any) {
      toast.error("Failed to load active SOS incidents", {
        description: err.message || "Please check your network and admin session.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
  }, [page]);

  const handleAcknowledge = async (id: string) => {
    setActionInProgress(true);
    try {
      const updated = await acknowledgeSOSIncident(id);
      setIncidents((prev) =>
        prev.map((inc) => (inc._id === id ? { ...inc, emergencyStatus: updated.emergencyStatus, acknowledgedAt: updated.acknowledgedAt } : inc))
      );
      toast.success("Incident Acknowledged", {
        description: `Security team dispatch noted for incident #${id.slice(-6).toUpperCase()}.`,
      });
    } catch (err: any) {
      toast.error("Acknowledgement failed", { description: err.message });
    } finally {
      setActionInProgress(false);
    }
  };

  const handleResolve = async (id: string) => {
    if (!resolutionNotes.trim()) {
      toast.error("Resolution notes required", {
        description: "Please specify actions taken before closing this emergency.",
      });
      return;
    }

    setActionInProgress(true);
    try {
      await resolveSOSIncident(id, resolutionNotes.trim(), "resolved");
      // Remove resolved incident from active list
      setIncidents((prev) => prev.filter((inc) => inc._id !== id));
      setTotalCount((c) => Math.max(0, c - 1));
      setResolvingId(null);
      setResolutionNotes("");
      toast.success("Emergency Incident Resolved", {
        description: `Incident #${id.slice(-6).toUpperCase()} closed and audit record preserved.`,
      });
    } catch (err: any) {
      toast.error("Resolution failed", { description: err.message });
    } finally {
      setActionInProgress(false);
    }
  };

  return (
    <SectionPage
      title="SOS Reports & Incident Queue"
      subtitle="Active campus emergency alerts requiring immediate security coordination."
      action={
        <div className="flex items-center gap-2">
          <Badge className="bg-destructive/10 text-destructive border-destructive/20 gap-1.5 px-3 py-1">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive/70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" />
            </span>
            {totalCount} Active {totalCount === 1 ? "Incident" : "Incidents"}
          </Badge>
          <Button size="sm" variant="outline" onClick={fetchIncidents} disabled={loading} className="gap-1 rounded-xl">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      }
    >
      {/* Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-destructive/30 bg-destructive/5 p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-destructive">Active Emergencies</div>
          <div className="mt-1 text-3xl font-black text-destructive">{totalCount}</div>
          <div className="text-xs text-muted-foreground">Action required immediately</div>
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Security Channel</div>
          <div className="mt-1 text-3xl font-black text-primary">24 / 7</div>
          <div className="text-xs text-muted-foreground">Direct Campus Dispatch Active</div>
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Audit Retention</div>
          <div className="mt-1 text-3xl font-black text-foreground">100%</div>
          <div className="text-xs text-muted-foreground">Immutable historical record</div>
        </div>
      </div>

      {/* Incident List */}
      <div className="space-y-4">
        {loading && incidents.length === 0 ? (
          <div className="rounded-3xl border border-border/60 bg-card p-12 text-center text-muted-foreground">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
            Loading active emergency alerts…
          </div>
        ) : incidents.length === 0 ? (
          <div className="rounded-3xl border border-border/60 bg-card p-12 text-center text-muted-foreground">
            <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2 opacity-80" />
            <h4 className="text-base font-semibold text-foreground">All Clear</h4>
            <p className="text-xs mt-1">No active emergency SOS incidents on campus currently.</p>
          </div>
        ) : (
          incidents.map((incident, idx) => (
            <motion.div
              key={incident._id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * idx }}
              className={`rounded-3xl border p-5 shadow-elegant ${
                incident.emergencyStatus === "triggered"
                  ? "border-destructive/40 bg-destructive/5"
                  : "border-border/60 bg-card"
              }`}
            >
              <div className="flex flex-wrap items-start gap-4">
                <div
                  className={`grid h-12 w-12 place-items-center rounded-2xl ${
                    incident.emergencyStatus === "triggered"
                      ? "bg-destructive text-white animate-pulse"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  <AlertTriangle className="h-6 w-6" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-bold text-foreground">
                      {incident.userId?.fullName || "Campus Student"}
                    </span>
                    <Badge variant="outline" className="text-xs font-mono uppercase">
                      {incident.actorRole}
                    </Badge>
                    <Badge className="bg-destructive text-white uppercase text-[10px] tracking-wider">
                      {incident.emergencyType.replace("_", " ")}
                    </Badge>
                    <span className="text-xs text-muted-foreground ml-auto">
                      Incident #{incident._id.slice(-6).toUpperCase()}
                    </span>
                  </div>

                  {/* Message (Sanitized text rendering) */}
                  <p className="text-sm font-medium mt-1 text-foreground bg-background/50 p-2.5 rounded-xl border border-border/40">
                    "{incident.emergencyMessage}"
                  </p>

                  <div className="mt-3 grid gap-2 rounded-2xl bg-background/60 p-3 text-xs sm:grid-cols-3">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div className="font-semibold">{incident.userId?.fullName}</div>
                        <div className="text-muted-foreground">{incident.userId?.phone || "No phone"}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div className="font-semibold truncate">
                          {incident.rideId?.source?.address} &rarr; {incident.rideId?.destination?.address}
                        </div>
                        <div className="text-muted-foreground">
                          Driver: {incident.rideId?.driverId?.fullName || "Assigned Driver"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-primary" />
                      <div>
                        <div className="font-semibold">
                          {incident.currentLocation
                            ? `GPS: ${incident.currentLocation.location.coordinates[1].toFixed(4)}°, ${incident.currentLocation.location.coordinates[0].toFixed(4)}°`
                            : "Route Coordinate"}
                        </div>
                        <div className="text-muted-foreground text-[11px]">
                          {incident.accuracyMeters ? `Accurate to ±${Math.round(incident.accuracyMeters)}m` : "No GPS snapshot provided"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Reported {new Date(incident.createdAt).toLocaleTimeString()}
                    </span>
                    {incident.acknowledgedAt && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Acknowledged at {new Date(incident.acknowledgedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col items-end gap-2 w-full sm:w-auto">
                  <div className="flex gap-2 w-full sm:w-auto">
                    {incident.userId?.phone && (
                      <a href={`tel:${incident.userId.phone}`}>
                        <Button size="sm" variant="outline" className="rounded-xl">
                          <Phone className="mr-1 h-3 w-3" /> Call
                        </Button>
                      </a>
                    )}

                    {incident.emergencyStatus === "triggered" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={actionInProgress}
                        onClick={() => handleAcknowledge(incident._id)}
                        className="rounded-xl"
                      >
                        <Shield className="mr-1 h-3 w-3" /> Acknowledge
                      </Button>
                    )}

                    <Button
                      size="sm"
                      disabled={actionInProgress}
                      onClick={() => setResolvingId(resolvingId === incident._id ? null : incident._id)}
                      className="bg-brand-gradient text-brand-foreground rounded-xl"
                    >
                      <CheckCircle2 className="mr-1 h-3 w-3" /> Resolve
                    </Button>
                  </div>

                  {/* Inline Resolution Form */}
                  <AnimatePresence>
                    {resolvingId === incident._id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="w-full mt-3 p-3.5 bg-background rounded-2xl border border-border space-y-2 text-xs"
                      >
                        <label className="font-semibold block text-foreground">Resolution Summary / Action Notes:</label>
                        <textarea
                          rows={2}
                          placeholder="Document security dispatch, phone call, or safe arrival confirmation…"
                          value={resolutionNotes}
                          onChange={(e) => setResolutionNotes(e.target.value)}
                          className="w-full rounded-xl border border-border p-2 bg-secondary/30 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="ghost" onClick={() => setResolvingId(null)}>
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            disabled={actionInProgress}
                            onClick={() => handleResolve(incident._id)}
                            className="bg-primary text-primary-foreground"
                          >
                            Confirm Resolution
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </SectionPage>
  );
}
