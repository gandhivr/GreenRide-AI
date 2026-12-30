import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, ShieldOff, XCircle } from "lucide-react";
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
import { can } from "@/lib/admin-permissions";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { DocumentViewer, type DriverDocument } from "@/components/admin/DocumentViewer";

export type DriverDetail = {
  driverProfile: Record<string, any>;
  user: Record<string, any>;
  vehicles: Record<string, any>[];
  documents: DriverDocument[];
  history: Array<{
    _id: string;
    action: string;
    reason?: string;
    createdAt: string;
    adminId?: { fullName?: string } | string | null;
  }>;
};

type ReviewAction = "approve" | "reject" | "request_correction";
type Pending = { kind: "reject" | "request_correction" | "revoke" } | null;

const dash = (v: unknown) => (v === undefined || v === null || v === "" ? "—" : String(v));
const fmtDate = (v?: string) => (v ? new Date(v).toLocaleDateString() : "—");

function Field({ label, value, mono }: { label: string; value: unknown; mono?: boolean }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={mono ? "font-mono text-sm font-semibold" : "text-sm font-semibold"}>
        {dash(value)}
      </div>
    </div>
  );
}

export function statusLabel(profile: Record<string, any>): string {
  if (profile.revokedAt && profile.verificationStatus !== "VERIFIED") return "REVOKED";
  return String(profile.verificationStatus || "").replace(/_/g, " ");
}

const PENDING_COPY = {
  reject: {
    title: "Reject driver",
    confirm: "Reject driver",
    description:
      "The driver is told why and cannot send documents again unless you request a correction.",
    destructive: true,
  },
  request_correction: {
    title: "Request correction",
    confirm: "Send request",
    description: "The driver is asked to fix their details and resubmit.",
    destructive: false,
  },
  revoke: {
    title: "Revoke driver eligibility",
    confirm: "Revoke eligibility",
    description: "Upcoming unbooked rides by this driver are cancelled.",
    destructive: true,
  },
} as const;

export function DriverDetailSheet({
  userId,
  onClose,
  onChanged,
}: {
  userId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const member = useMember();
  const adminRole = member?.effectiveAdminRole;
  const [detail, setDetail] = useState<DriverDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  // Only the newest request may update state; the currently displayed id is tracked for actions.
  const loadSeq = useRef(0);
  const currentId = useRef<string | null>(userId);
  currentId.current = userId;

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    if (!userId) return;
    setLoading(true);
    setError("");
    setForbidden(false);
    try {
      const res = await apiRequest<DriverDetail>(`/admin/drivers/${userId}`);
      if (seq !== loadSeq.current) return;
      setDetail(res);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setDetail(null);
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Unable to load driver");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setDetail(null);
    setPending(null);
    setActionError("");
    void load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    const startedFor = userId;
    setBusy(true);
    setActionError("");
    try {
      await fn();
      setPending(null);
      onChanged();
      if (currentId.current === startedFor) await load();
    } catch (e) {
      if (currentId.current === startedFor) {
        setActionError(e instanceof Error ? e.message : "Action failed");
        // 409: the driver is not as shown any more. Close the dialog and show the new state first.
        if ((e as { status?: number }).status === 409) {
          setPending(null);
          onChanged();
          await load();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  // Actions only ever target the driver currently displayed (never a stale detail).
  const displayed = detail && String(detail.user?._id) === userId ? detail : null;

  const review = (action: ReviewAction, reason?: string) =>
    displayed &&
    run(() =>
      apiRequest("/driver/verification/admin/review", "POST", {
        driverProfileId: displayed.driverProfile._id,
        action,
        // The version on screen: the server refuses a decision about documents nobody saw.
        seenAt: displayed.driverProfile.updatedAt,
        ...(reason ? { reason } : {}),
      }),
    );

  const revoke = (reason: string) =>
    run(() => apiRequest(`/admin/drivers/${userId}/revoke`, "POST", { reason }));

  const profile = detail?.driverProfile;
  const status: string = profile?.verificationStatus ?? "";
  const revoked = !!profile?.revokedAt && status !== "VERIFIED";
  const inReview = !revoked && (status === "MANUAL_REVIEW" || status === "UNDER_REVIEW");
  const canReview = can(adminRole, "drivers.review");
  const canRevoke = can(adminRole, "drivers.revoke");
  const canView = can(adminRole, "documents.view");
  const reinstatable = revoked || status === "REJECTED";
  const vehicle = detail?.vehicles?.[0];

  return (
    <Sheet open={!!userId} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{detail?.user?.fullName || "Driver"}</SheetTitle>
          <SheetDescription>{detail?.user?.email || "Driver details"}</SheetDescription>
        </SheetHeader>

        {loading && !detail ? (
          <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading driver...
          </div>
        ) : forbidden ? (
          <ForbiddenState role={adminRole} />
        ) : error ? (
          <div role="alert" className="space-y-3 p-4 text-sm">
            <p className="text-destructive">{error}</p>
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : detail && profile ? (
          <div className="space-y-5 px-4 pb-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{statusLabel(profile)}</Badge>
              {profile.rejectionReason && (revoked || status !== "VERIFIED") ? (
                <span className="text-xs text-muted-foreground">
                  Reason: {profile.rejectionReason}
                </span>
              ) : null}
            </div>

            {profile.mismatchReasons?.length ? (
              <div className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-4 w-4" /> Flags
                </div>
                <ul className="list-disc pl-5">
                  {profile.mismatchReasons.map((m: string, i: number) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <section className="grid grid-cols-2 gap-3 rounded-xl border border-border/60 p-3">
              <Field label="Name on student ID" value={profile.studentName} />
              <Field label="Student ID" value={profile.studentId} mono />
              <Field label="Name in the LJ record" value={profile.studentMasterMatchedName} />
              <Field label="College" value={profile.college} />
              <Field label="Course" value={profile.course} />
              <Field label="Licence number" value={profile.drivingLicenseNumber} mono />
              <Field
                label="Licence valid until"
                value={fmtDate(profile.validUntil || profile.licenseExpiry)}
              />
              <Field label="Name on licence" value={profile.licenseName} />
              <Field
                label="Verification score"
                value={profile.verificationScore ? `${profile.verificationScore} / 100` : undefined}
              />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold">Vehicles</h3>
              {detail.vehicles.length === 0 ? (
                <p className="text-sm text-muted-foreground">No vehicle registered.</p>
              ) : (
                detail.vehicles.map((v) => (
                  <div
                    key={v._id}
                    className="grid grid-cols-2 gap-3 rounded-xl border border-border/60 p-3"
                  >
                    <Field label="Registration" value={v.registrationNumber} mono />
                    <Field label="Vehicle" value={[v.company, v.model].filter(Boolean).join(" ")} />
                    <Field label="RC owner" value={v.ownerName} />
                    <Field label="Review status" value={v.verificationStatus} />
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold">Documents</h3>
              {canView ? (
                <DocumentViewer documents={detail.documents} subjectId={String(userId)} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Only System and Verification admins can view documents.
                </p>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold">History</h3>
              {detail.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No admin actions recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {detail.history.map((h) => (
                    <li key={h._id} className="rounded-lg border border-border/60 p-2.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold">
                          {h.action.replace(/_/g, " ").toLowerCase()}
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(h.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {typeof h.adminId === "object" && h.adminId?.fullName ? (
                        <div className="text-muted-foreground">by {h.adminId.fullName}</div>
                      ) : null}
                      {h.reason ? <div className="mt-1">{h.reason}</div> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {actionError && !pending ? (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              {canReview && (inReview || (status === "REJECTED" && !revoked)) ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setPending({ kind: "request_correction" })}
                >
                  Request correction
                </Button>
              ) : null}
              {canReview && inReview ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    className="text-destructive"
                    onClick={() => setPending({ kind: "reject" })}
                  >
                    <XCircle className="mr-1 h-4 w-4" /> Reject
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => void review("approve")}>
                    {busy ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="mr-1 h-4 w-4" />
                    )}
                    Approve driver
                  </Button>
                </>
              ) : null}
              {canReview && reinstatable ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void review("approve")}
                  title={vehicle && revoked ? "The vehicle is reviewed separately" : undefined}
                >
                  <RotateCcw className="mr-1 h-4 w-4" /> Reinstate driver
                </Button>
              ) : null}
              {canRevoke && status === "VERIFIED" && !revoked ? (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => setPending({ kind: "revoke" })}
                >
                  <ShieldOff className="mr-1 h-4 w-4" /> Revoke eligibility
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        <ReasonDialog
          open={!!pending}
          title={pending ? PENDING_COPY[pending.kind].title : ""}
          description={pending ? PENDING_COPY[pending.kind].description : undefined}
          confirmLabel={pending ? PENDING_COPY[pending.kind].confirm : ""}
          destructive={pending ? PENDING_COPY[pending.kind].destructive : false}
          busy={busy}
          error={actionError}
          onCancel={() => {
            setPending(null);
            setActionError("");
          }}
          placeholder="Explain what is wrong so the driver and other admins can see why."
          onConfirm={(reason) => {
            if (!pending) return;
            if (pending.kind === "revoke") void revoke(reason);
            else void review(pending.kind, reason);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
