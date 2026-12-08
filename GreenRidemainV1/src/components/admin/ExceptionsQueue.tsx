/**
 * M5 reviewer "exceptions" queue: everyone waiting for a human decision, in one list (campus access,
 * ID manual review, driver manual review, re-upload required). Campus access is decided here: a
 * reviewer confirms a campus with a written reason (audited, and the person is shown it) or rejects
 * the request. The other kinds link to the page where that decision is made.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Building2,
  CheckCircle2,
  FileWarning,
  IdCard,
  Loader2,
  MapPin,
  RefreshCw,
  UserCog,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { apiRequest, ApiRequestError } from "@/lib/ride-api";
import { useCampusConfig, type CampusConfig } from "@/lib/campus";
import { can } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

/** The server refuses a shorter reason (400 REASON_REQUIRED). */
export const AFFILIATION_REASON_MIN = 10;

type Kind = "affiliation_pending" | "id_review" | "driver_review" | "reupload_required";

const KINDS: Array<{ kind: Kind; label: string; icon: typeof Building2 }> = [
  { kind: "affiliation_pending", label: "Campus access", icon: Building2 },
  { kind: "id_review", label: "ID manual review", icon: IdCard },
  { kind: "driver_review", label: "Driver manual review", icon: UserCog },
  { kind: "reupload_required", label: "Re-upload required", icon: FileWarning },
];

interface ExceptionItem {
  kind: Kind;
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: string;
  since: string;
  detail: {
    status?: "unassigned" | "pending" | "verified";
    permittedCampusIds?: string[];
    instituteCode?: string | null;
    requested?: {
      campusId: string | null;
      campusName: string | null;
      gateId: string | null;
      gateName: string | null;
      via: string | null;
      at: string | null;
    } | null;
    rosterLinked?: boolean;
    rosterInstituteCode?: string | null;
    what?: string;
    verificationStatus?: string;
    reason?: string;
  };
}

interface ExceptionsResponse {
  counts: Record<Kind, number>;
  items: ExceptionItem[];
  total: number;
}

const VIA_LABEL: Record<string, string> = {
  template: "saving their regular commute",
  ride: "publishing a ride",
  resume: "resuming a paused routine",
};

const ROLE_LABEL: Record<string, string> = { Driver: "Driver", User: "Student", Admin: "Admin" };

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

const campusName = (cfg: CampusConfig | null, id: string) =>
  cfg?.campuses.find((c) => c.id === id)?.name ?? id;

export function ExceptionsQueue({
  role,
  onOpenIdReview,
}: {
  role?: string | null;
  /** Switches the page to the tab where ID submissions are decided. */
  onOpenIdReview?: () => void;
}) {
  const { config } = useCampusConfig();
  const [kind, setKind] = useState<Kind>("affiliation_pending");
  const [data, setData] = useState<ExceptionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState("");
  const [assigning, setAssigning] = useState<ExceptionItem | null>(null);
  const [rejecting, setRejecting] = useState<ExceptionItem | null>(null);
  const canAssign = can(role, "affiliation.assign");
  // Only the latest request may fill the list (switching kinds quickly must not show older rows).
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const next = await apiRequest<ExceptionsResponse>(`/admin/exceptions?kind=${kind}&limit=50`);
      if (ticket !== latest.current) return;
      setData(next);
      setForbidden(false);
    } catch (e) {
      if (ticket !== latest.current) return;
      if (e instanceof ApiRequestError && e.status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Unable to load the exceptions queue");
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void load();
  }, [load]);

  const done = (message: string) => {
    setAssigning(null);
    setRejecting(null);
    setNotice(message);
    void load();
  };

  if (forbidden) return <ForbiddenState role={role} title="You can't see the exceptions queue" />;

  return (
    <div className="space-y-4" data-testid="exceptions-queue">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Exception kind">
        {KINDS.map(({ kind: k, label, icon: Icon }) => (
          <Button
            key={k}
            size="sm"
            variant={kind === k ? "default" : "outline"}
            aria-pressed={kind === k}
            data-testid={`exceptions-kind-${k}`}
            onClick={() => {
              setNotice("");
              setKind(k);
            }}
            className="rounded-xl text-xs"
          >
            <Icon className="mr-1.5 h-3.5 w-3.5" /> {label} ({data?.counts?.[k] ?? "…"})
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Reload the queue"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </Button>
      </div>

      {notice && (
        <p
          role="status"
          data-testid="exceptions-notice"
          className="rounded-2xl border border-primary/30 bg-emerald-soft p-3 text-xs font-medium text-foreground"
        >
          <CheckCircle2 className="mr-1 inline h-4 w-4 text-primary" /> {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
        {loading && !data ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" /> Loading…
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-primary/40" />
            Nobody is waiting here.
          </div>
        ) : (
          data.items.map((item) => (
            <div
              key={item.id}
              data-testid="exception-row"
              data-kind={item.kind}
              data-user-id={item.userId}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 p-4 last:border-0"
            >
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-bold text-foreground">{item.fullName}</div>
                <div className="text-xs text-muted-foreground">
                  {item.email} · {ROLE_LABEL[item.role] ?? item.role}
                </div>
                <ItemSummary item={item} config={config} />
                {item.since && (
                  <div className="text-[11px] text-muted-foreground">
                    Waiting since {when(item.since)}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {item.kind === "affiliation_pending" &&
                  (canAssign ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-destructive/30 text-destructive hover:bg-destructive/10"
                        onClick={() => setRejecting(item)}
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" />
                        {item.detail.status === "verified" ? "Reject request" : "Reject"}
                      </Button>
                      <Button
                        size="sm"
                        className="bg-brand-gradient text-brand-foreground shadow-sm"
                        onClick={() => setAssigning(item)}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Assign campus
                      </Button>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      A Verification Reviewer decides this.
                    </span>
                  ))}
                {item.kind === "id_review" && (
                  <Button size="sm" variant="outline" onClick={onOpenIdReview}>
                    <IdCard className="mr-1 h-3.5 w-3.5" /> Review in Manual Review
                  </Button>
                )}
                {item.detail.what === "driver_documents" && (
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/admin/drivers">
                      <UserCog className="mr-1 h-3.5 w-3.5" /> Open driver reviews
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {assigning && (
        <AssignDialog
          item={assigning}
          config={config}
          onClose={() => setAssigning(null)}
          onDone={done}
        />
      )}
      {rejecting && (
        <RejectDialog item={rejecting} onClose={() => setRejecting(null)} onDone={done} />
      )}
    </div>
  );
}

function ItemSummary({ item, config }: { item: ExceptionItem; config: CampusConfig | null }) {
  const d = item.detail;
  if (item.kind === "affiliation_pending") {
    const req = d.requested;
    const confirmed = d.status === "verified" ? (d.permittedCampusIds ?? []) : [];
    return (
      <div className="space-y-1 text-xs">
        {req?.gateName ? (
          <div className="flex items-center gap-1 text-foreground">
            <MapPin className="h-3.5 w-3.5 text-primary" />
            Asked for <span className="font-semibold">{req.gateName}</span>
            {req.campusName ? ` (${req.campusName})` : ""}
            {req.via && VIA_LABEL[req.via] ? ` while ${VIA_LABEL[req.via]}` : ""}.
          </div>
        ) : (
          <div className="text-foreground">Campus not confirmed yet.</div>
        )}
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline" className="text-[10px]">
            {d.status === "verified"
              ? `Confirmed: ${confirmed.map((id) => campusName(config, id)).join(", ")}`
              : d.status === "pending"
                ? "Waiting for a reviewer"
                : "Not confirmed"}
          </Badge>
          {d.rosterLinked && (
            <Badge variant="outline" className="border-primary/30 text-[10px] text-primary">
              Roster record linked
              {d.rosterInstituteCode ? ` · ${d.rosterInstituteCode}` : " · no institute on record"}
            </Badge>
          )}
        </div>
      </div>
    );
  }
  if (item.kind === "reupload_required") {
    return (
      <div className="text-xs text-foreground">
        {d.what === "student_id"
          ? "Waiting for a new student ID upload."
          : "Waiting for new driver documents."}
        {d.reason ? <span className="text-muted-foreground"> Reason given: {d.reason}</span> : null}
      </div>
    );
  }
  if (item.kind === "driver_review") {
    return <div className="text-xs text-foreground">Driver documents need a manual decision.</div>;
  }
  return <div className="text-xs text-foreground">Student ID needs a manual decision.</div>;
}

function AssignDialog({
  item,
  config,
  onClose,
  onDone,
}: {
  item: ExceptionItem;
  config: CampusConfig | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const campuses = config?.campuses ?? [];
  const kept = item.detail.status === "verified" ? (item.detail.permittedCampusIds ?? []) : [];
  const [chosenCampus, setCampusId] = useState(item.detail.requested?.campusId ?? kept[0] ?? "");
  // The campus list may arrive after the dialog opened: fall back to its first campus.
  const campusId = chosenCampus || campuses[0]?.id || "";
  const campusIds = Array.from(new Set([...kept, campusId].filter(Boolean)));
  // Only an institute that covers every campus being confirmed can be named (the server checks too).
  const institutes = (config?.institutes ?? []).filter((i) =>
    campusIds.every((id) => i.campusIds.includes(id)),
  );
  const [instituteCode, setInstituteCode] = useState(
    item.detail.rosterInstituteCode ?? item.detail.instituteCode ?? "",
  );
  const institute = institutes.some((i) => i.code === instituteCode) ? instituteCode : "";
  const previousInstitute = item.detail.instituteCode ?? null;
  const losesInstitute = Boolean(
    previousInstitute && !institutes.some((i) => i.code === previousInstitute),
  );
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const tooShort = reason.trim().length < AFFILIATION_REASON_MIN;

  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      await apiRequest(`/admin/users/${item.userId}/affiliation`, "PUT", {
        campusIds,
        ...(institute ? { instituteCode: institute } : {}),
        reason: reason.trim(),
      });
      onDone(`Campus access confirmed for ${item.fullName}. They have been told.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not confirm campus access");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirm campus access</DialogTitle>
          <DialogDescription>
            {item.fullName} will be able to use the gates of the campus you confirm. Your reason is
            recorded in the audit log and shown to them.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <Label htmlFor="assign-campus">Campus</Label>
            <select
              id="assign-campus"
              value={campusId}
              onChange={(e) => setCampusId(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
            >
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {kept.length > 0 && (
              <p className="text-muted-foreground">
                They keep: {kept.map((id) => campusName(config, id)).join(", ")}.
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="assign-institute">Institute (optional)</Label>
            <select
              id="assign-institute"
              value={institute}
              onChange={(e) => setInstituteCode(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
            >
              <option value="">Not recorded</option>
              {institutes.map((i) => (
                <option key={i.code} value={i.code}>
                  {i.name} ({i.code})
                </option>
              ))}
            </select>
            {losesInstitute && (
              <p role="note" className="text-amber-700 dark:text-amber-300">
                Their institute ({previousInstitute}) does not include this campus, so it will no
                longer be recorded, and from now on your decision (not the roster) sets their
                campus.
              </p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="assign-reason">Reason</Label>
            <Textarea
              id="assign-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              placeholder="For example: checked their LJ timetable and fee receipt in person"
            />
            <p className={cn("text-muted-foreground", tooShort && reason && "text-destructive")}>
              At least {AFFILIATION_REASON_MIN} characters.
            </p>
          </div>
          {err && (
            <p role="alert" className="text-destructive">
              {err}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={busy || tooShort || !campusId}
            className="bg-brand-gradient text-brand-foreground"
          >
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Confirm campus
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({
  item,
  onClose,
  onDone,
}: {
  item: ExceptionItem;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  // A confirmed person asking for another campus keeps what they have: only the request is rejected.
  const requestOnly = item.detail.status === "verified";
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const tooShort = reason.trim().length < AFFILIATION_REASON_MIN;

  const submit = async () => {
    setBusy(true);
    setErr("");
    try {
      await apiRequest(`/admin/users/${item.userId}/affiliation`, "DELETE", {
        reason: reason.trim(),
        ...(requestOnly ? { scope: "request" } : {}),
      });
      onDone(
        requestOnly
          ? `The request from ${item.fullName} was rejected. Their confirmed campus is unchanged.`
          : `Campus access for ${item.fullName} was not confirmed. They have been told why.`,
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not reject the request");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {requestOnly ? "Reject this request" : "Don't confirm campus access"}
          </DialogTitle>
          <DialogDescription>
            {item.fullName} will see this reason.
            {requestOnly ? " Their confirmed campus stays as it is." : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1 text-xs">
          <Label htmlFor="reject-reason">Reason</Label>
          <Textarea
            id="reject-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
          />
          <p className="text-muted-foreground">At least {AFFILIATION_REASON_MIN} characters.</p>
          {err && (
            <p role="alert" className="text-destructive">
              {err}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => void submit()} disabled={busy || tooShort}>
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            {requestOnly ? "Reject request" : "Don't confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
