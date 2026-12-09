import { createFileRoute, redirect } from "@tanstack/react-router";
import { SOS_ENABLED } from "@/lib/features";
import { useEffect, useRef, useState } from "react";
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
  MessageSquare,
  Lock,
  X,
  ShieldCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  getActiveSOSIncidents,
  acknowledgeSOSIncident,
  resolveSOSIncident,
  SOSIncident,
} from "@/lib/api/sos";
import { apiRequest, ApiRequestError, API_BASE_URL } from "@/lib/ride-api";
import { io } from "socket.io-client";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { useMember } from "@/components/role/RoleLayout";
import { isOwnSentMessage } from "@/lib/admin-sos-chat";

export const Route = createFileRoute("/admin/_app/sos")({
  // SOS is switched off by college decision (9 Dec 2026, lib/features.ts): an old link lands on the dashboard.
  beforeLoad: () => {
    if (!SOS_ENABLED) throw redirect({ to: "/admin/dashboard" });
  },
  component: AdminSOSPage,
});

function AdminSOSPage() {
  const member = useMember();
  const [forbidden, setForbidden] = useState(false);
  const [incidents, setIncidents] = useState<SOSIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [actionInProgress, setActionInProgress] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Emergency in-ride chat audit state
  const [viewingChatRideId, setViewingChatRideId] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatWritable, setChatWritable] = useState(false);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  // The ride whose chat the drawer shows now. Late results for another ride are ignored (review #19).
  const chatRideRef = useRef<string | null>(null);

  /** Safety Operators may write while the incident is open (the server decides; System Admins read only). */
  const sendReply = async () => {
    const rideId = viewingChatRideId;
    const text = reply.trim();
    const token = localStorage.getItem("accessToken");
    const senderId = member?._id || member?.id;
    if (!rideId || !text || !token || !senderId) return;
    setSending(true);
    const socket = io(API_BASE_URL.replace(/\/api\/?$/, ""), {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: false,
    });
    const done = () => {
      setSending(false);
      socket.disconnect();
    };
    socket.once("connect", () => socket.emit("join_room", { rideId }));
    socket.once("joined_room", () => socket.emit("send_message", { rideId, message: text }));
    // The room carries everyone's messages: only our own message confirms delivery.
    socket.on("new_message", (m: any) => {
      if (!isOwnSentMessage(m, { rideId, senderId, text })) return;
      if (chatRideRef.current === rideId) {
        setChatMessages((prev) => (prev.some((x) => x._id === m._id) ? prev : [...prev, m]));
        setReply("");
      }
      done();
    });
    socket.once("chat_error", (e: { message?: string }) => {
      toast.error(e?.message || "Message not sent");
      done();
    });
    socket.once("connect_error", () => {
      toast.error("Could not connect. Message not sent.");
      done();
    });
  };

  /** Each ride starts with an empty, read-only drawer and no draft until the server says otherwise. */
  const resetChat = (rideId: string | null) => {
    chatRideRef.current = rideId;
    setViewingChatRideId(rideId);
    setChatMessages([]);
    setChatError(null);
    setChatWritable(false);
    setReply("");
  };
  const closeChatLog = () => resetChat(null);

  const openChatLog = async (rideId: string) => {
    resetChat(rideId);
    setChatLoading(true);
    try {
      const data = await apiRequest<{ messages: any[]; isReadOnly?: boolean }>(
        `/rides/${rideId}/messages`,
      );
      if (chatRideRef.current !== rideId) return;
      setChatMessages(data?.messages || []);
      setChatWritable(data?.isReadOnly === false);
    } catch (err: any) {
      if (chatRideRef.current !== rideId) return;
      setChatError(err.message || "Failed to load chat history");
    } finally {
      if (chatRideRef.current === rideId) setChatLoading(false);
    }
  };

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
      if (err instanceof ApiRequestError && err.status === 403) {
        setForbidden(true);
        return;
      }
      toast.error("Failed to load active SOS incidents", {
        description: err.message || "Please check your network and admin session.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const onAlert = () => void fetchIncidents();
    window.addEventListener("greenride:sos_alert", onAlert);
    return () => window.removeEventListener("greenride:sos_alert", onAlert);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchIncidents();
  }, [page]);

  const handleAcknowledge = async (id: string) => {
    setActionInProgress(true);
    try {
      const updated = await acknowledgeSOSIncident(id);
      setIncidents((prev) =>
        prev.map((inc) =>
          inc._id === id
            ? {
                ...inc,
                emergencyStatus: updated.emergencyStatus,
                acknowledgedAt: updated.acknowledgedAt,
              }
            : inc,
        ),
      );
      toast.success("Incident Acknowledged", {
        description: `Incident #${id.slice(-6).toUpperCase()}: the person who raised it now sees it was acknowledged.`,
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

  if (forbidden) return <ForbiddenState role={member?.effectiveAdminRole} />;

  return (
    <SectionPage
      title="SOS Reports & Incident Queue"
      subtitle="Open SOS alerts from students and drivers. Acknowledge each one, then resolve or mark it a false alarm."
      action={
        <div className="flex items-center gap-2">
          <Badge className="bg-destructive/10 text-destructive border-destructive/20 gap-1.5 px-3 py-1">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive/70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-destructive" />
            </span>
            {totalCount} Active {totalCount === 1 ? "Incident" : "Incidents"}
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchIncidents}
            disabled={loading}
            className="gap-1 rounded-xl"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      }
    >
      {/* Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-destructive/30 bg-destructive/5 p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-destructive">
            Active Emergencies
          </div>
          <div className="mt-1 text-3xl font-black text-destructive">{totalCount}</div>
          <div className="text-xs text-muted-foreground">Action required immediately</div>
        </div>
        <div className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-5 sm:col-span-2">
          <div className="text-xs font-semibold uppercase tracking-widest text-amber-700 dark:text-amber-300">
            Coverage
          </div>
          <div className="mt-1 text-sm font-semibold text-foreground">
            Not a 24/7 service. Alerts reach Safety Operators and System Admins in this app; there
            is no link to campus security or emergency services. Call 112 for emergencies.
          </div>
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
                        <div className="text-muted-foreground">
                          {incident.userId?.phone || "No phone"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-muted-foreground" />
                      {incident.rideId ? (
                        <div>
                          <div className="font-semibold truncate">
                            {incident.rideId.source?.address} &rarr;{" "}
                            {incident.rideId.destination?.address}
                          </div>
                          <div className="text-muted-foreground">
                            Driver: {incident.rideId.driverId?.fullName || "Assigned Driver"}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold">Not on a ride</div>
                          <div className="text-muted-foreground">
                            Standalone SOS ({incident.actorRole})
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2" data-testid="sos-delivery">
                      <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                      <div className="text-muted-foreground">
                        Alerted {incident.delivery?.staffNotified?.count ?? 0} staff in app ·{" "}
                        {incident.delivery?.liveDelivered?.count ?? 0} had it open · email{" "}
                        {incident.delivery?.email?.status === "accepted"
                          ? "accepted by provider"
                          : incident.delivery?.email?.status === "simulated"
                            ? "simulated (not sent)"
                            : incident.delivery?.email?.status === "failed"
                              ? `failed (retrying, attempt ${incident.delivery?.email?.attempts ?? 1})`
                              : incident.delivery?.email?.status === "sending"
                                ? "sending"
                                : incident.delivery?.email?.status === "gave_up"
                                  ? "could not be sent"
                                  : incident.delivery?.email?.status === "stopped"
                                    ? "stopped (staff responded)"
                                    : "not set up"}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-primary" />
                      <div>
                        <div className="font-semibold">
                          {incident.currentLocation ? (
                            <a
                              href={`https://maps.google.com/?q=${incident.currentLocation.location.coordinates[1]},${incident.currentLocation.location.coordinates[0]}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline underline-offset-2 hover:text-primary"
                            >
                              GPS: {incident.currentLocation.location.coordinates[1].toFixed(4)}°,{" "}
                              {incident.currentLocation.location.coordinates[0].toFixed(4)}°
                            </a>
                          ) : (
                            "No GPS location"
                          )}
                        </div>
                        <div className="text-muted-foreground text-[11px]">
                          {!incident.currentLocation
                            ? "Ask the person where they are"
                            : incident.accuracyMeters
                              ? `Accurate to ±${Math.round(incident.accuracyMeters)} m`
                              : "Accuracy not reported by the phone"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Reported{" "}
                      {new Date(incident.createdAt).toLocaleTimeString()}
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

                    {incident.rideId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const rId =
                            typeof incident.rideId === "string"
                              ? incident.rideId
                              : (incident.rideId as any)._id;
                          if (rId) openChatLog(rId);
                        }}
                        className="rounded-xl border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                      >
                        <MessageSquare className="mr-1 h-3.5 w-3.5" /> View Chat Log
                      </Button>
                    )}

                    <Button
                      size="sm"
                      disabled={actionInProgress}
                      onClick={() =>
                        setResolvingId(resolvingId === incident._id ? null : incident._id)
                      }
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
                        <label className="font-semibold block text-foreground">
                          Resolution Summary / Action Notes:
                        </label>
                        <textarea
                          rows={2}
                          placeholder="What did you do? e.g. phoned the student and confirmed they are safe, or told them to call 112"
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

      {/* Emergency In-Ride Chat Audit Modal */}
      <AnimatePresence>
        {viewingChatRideId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-3xl border border-border/80 bg-card p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground">
                      In-Ride Emergency Chat Audit
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Authorized emergency inspection for Ride #
                      {viewingChatRideId.slice(-6).toUpperCase()}
                    </p>
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="rounded-full h-8 w-8"
                  onClick={closeChatLog}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Break-glass access enabled: Chat transcripts are unsealed strictly for safety
                  investigation of this emergency incident.
                </span>
              </div>

              <div className="max-h-80 overflow-y-auto space-y-2 p-2 rounded-2xl bg-secondary/20 border border-border/40">
                {chatLoading ? (
                  <div className="p-8 text-center text-xs text-muted-foreground animate-pulse">
                    Decrypting and loading ride messages…
                  </div>
                ) : chatError ? (
                  <div className="p-6 text-center text-xs text-destructive">{chatError}</div>
                ) : chatMessages.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    No messages were recorded in this ride prior to the emergency.
                  </div>
                ) : (
                  chatMessages.map((m) => (
                    <div
                      key={m._id}
                      className="p-3 rounded-xl bg-background border border-border/40 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-foreground">
                          {m.sender?.fullName || "User"}{" "}
                          <Badge variant="outline" className="text-[9px] uppercase ml-1">
                            {m.sender?.role || "Passenger"}
                          </Badge>
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-foreground font-medium">{m.message}</p>
                    </div>
                  ))
                )}
              </div>

              {chatWritable ? (
                <div className="flex gap-2 pt-2">
                  <input
                    aria-label="Reply to the people on this ride"
                    className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                    placeholder="Write to the people on this ride (they see your name)"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                  />
                  <Button
                    size="sm"
                    disabled={sending || !reply.trim()}
                    onClick={() => void sendReply()}
                  >
                    {sending ? "Sending..." : "Send"}
                  </Button>
                </div>
              ) : chatLoading || chatError ? null : (
                <p className="pt-2 text-[11px] text-muted-foreground">Read only for your role.</p>
              )}
              <div className="flex justify-end pt-2">
                <Button variant="secondary" size="sm" className="rounded-xl" onClick={closeChatLog}>
                  Close Audit View
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </SectionPage>
  );
}
