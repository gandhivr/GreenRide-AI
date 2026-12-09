import { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, Loader2, PencilLine, ShieldOff, UserCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { apiRequest } from "@/lib/ride-api";
import { SOS_ENABLED } from "@/lib/features";
import { adminRoleLabel, can, canCorrectUserName } from "@/lib/admin-permissions";
import { nameEditFor, sosSectionState, type NameEdit } from "@/lib/admin-user-detail";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { DocumentViewer, type DriverDocument } from "@/components/admin/DocumentViewer";

type AuditEntry = {
  _id: string;
  action: string;
  reason?: string;
  createdAt: string;
  adminId?: { fullName?: string } | string | null;
};

export type UserDetail = {
  user: Record<string, any>;
  effectiveAdminRole: string | null;
  driverProfile: Record<string, any> | null;
  vehicles: Record<string, any>[];
  documents: DriverDocument[];
  stats: { bookings: number; ridesOffered: number; sos: number };
  recentBookings: Array<{
    _id: string;
    bookingStatus: string;
    seatsBooked?: number;
    createdAt: string;
  }>;
  recentRidesOffered: Array<{
    _id: string;
    rideStatus: string;
    departureTime: string;
    source?: { address?: string };
    destination?: { address?: string };
    /** Set for roles that may not see ride addresses (review #15). */
    addressesHidden?: boolean;
  }>;
  recentSos: Array<{
    _id: string;
    emergencyType?: string;
    emergencyMessage?: string;
    emergencyStatus: string;
    createdAt: string;
  }>;
  auditTrail: AuditEntry[];
};

type Pending = { kind: "suspend" | "reactivate" | "mfaReset"; reason?: string } | null;

const COPY = {
  suspend: {
    title: "Suspend account",
    description: "The user is signed out immediately and cannot use GreenRide until reactivated.",
    confirm: "Suspend",
    destructive: true,
    verb: "suspended",
  },
  reactivate: {
    title: "Reactivate account",
    description: "The user regains access and must sign in again.",
    confirm: "Reactivate",
    destructive: false,
    verb: "reactivated",
  },
  mfaReset: {
    title: "Reset two-factor",
    description:
      "Use this when an administrator lost their authenticator. They are signed out everywhere and must set up two-factor again at their next sign-in.",
    confirm: "Reset two-factor",
    destructive: true,
    verb: "two-factor reset",
  },
} as const;
const ACTION_PATH = {
  suspend: "suspend",
  reactivate: "reactivate",
  mfaReset: "mfa/reset",
} as const;

const dash = (v: unknown) => (v === undefined || v === null || v === "" ? "—" : String(v));
const fmtDate = (v?: string) => (v ? new Date(v).toLocaleDateString() : "—");
const fmtDateTime = (v?: string) => (v ? new Date(v).toLocaleString() : "—");
const words = (v: string) => v.replace(/_/g, " ");

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold">{dash(value)}</div>
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function UserDetailSheet({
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
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [nameEdit, setNameEdit] = useState<NameEdit | null>(null);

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
      const res = await apiRequest<UserDetail>(`/admin/users/${userId}`);
      if (seq !== loadSeq.current) return;
      setDetail(res);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setDetail(null);
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Unable to load user");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setDetail(null);
    setPending(null);
    setNameEdit(null);
    void load();
  }, [load]);

  // Actions only ever target the user currently displayed (never a stale detail).
  const user = detail && String(detail.user?._id) === userId ? detail.user : undefined;
  const isSelf = !!user && [member?._id, member?.id].includes(user._id);
  const targetIsAdmin = user?.role === "Admin";
  const mayActOnTarget = !isSelf && (!targetIsAdmin || adminRole === "system_admin");
  const active = user?.accountStatus === "active";
  const canSuspend = can(adminRole, "users.suspend") && mayActOnTarget && active;
  const canReactivate = can(adminRole, "users.reactivate") && mayActOnTarget && !!user && !active;
  const canViewDocs = can(adminRole, "documents.view");
  const canResetMfa =
    can(adminRole, "users.mfaReset") && !isSelf && targetIsAdmin && !!user?.mfaEnabled;
  const canCorrectName = !!user && canCorrectUserName(adminRole, { isSelf, targetRole: user.role });
  // The editor only ever belongs to the user it was opened for (review #19).
  const activeNameEdit = nameEditFor(nameEdit, userId);
  // Other roles get the SOS count but no entries: never "No SOS alerts" when there are some (#15).
  const sosState = detail
    ? sosSectionState({ count: detail.stats.sos, entries: detail.recentSos.length })
    : "none";

  const submitNameCorrection = async () => {
    if (!activeNameEdit) return;
    const { userId: targetId, name, reason } = activeNameEdit;
    setBusy(true);
    try {
      await apiRequest(`/admin/users/${targetId}/name`, "PATCH", { fullName: name, reason });
      toast.success("Name corrected (recorded in the audit log)");
      onChanged();
      if (currentId.current === targetId) {
        setNameEdit(null);
        await load();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not correct the name");
    } finally {
      setBusy(false);
    }
  };

  const execute = async () => {
    if (!pending?.reason || !userId) return;
    const { kind, reason } = pending;
    const targetId = userId; // the id displayed when the action started
    setBusy(true);
    try {
      await apiRequest(`/admin/users/${targetId}/${ACTION_PATH[kind]}`, "POST", { reason });
      toast.success(kind === "mfaReset" ? "Two-factor reset" : `Account ${COPY[kind].verb}`);
      setPending(null);
      onChanged();
      if (currentId.current === targetId) await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action failed");
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={!!userId} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{user?.fullName || "User"}</SheetTitle>
          <SheetDescription>{user?.email || "User details"}</SheetDescription>
        </SheetHeader>

        {loading && !detail ? (
          <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading user...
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
        ) : detail && user ? (
          <div className="space-y-5 px-4 pb-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{user.role}</Badge>
              <Badge variant={active ? "secondary" : "destructive"}>{user.accountStatus}</Badge>
              <Badge variant="outline">{user.isVerified ? "Email verified" : "Unverified"}</Badge>
              {detail.effectiveAdminRole ? (
                <Badge variant="outline">{adminRoleLabel(detail.effectiveAdminRole)}</Badge>
              ) : null}
            </div>

            <section className="grid grid-cols-2 gap-3 rounded-xl border border-border/60 p-3">
              <Field label="Joined" value={fmtDate(user.createdAt)} />
              <Field label="Phone" value={user.phone} />
              <Field label="University" value={user.universityName} />
              <Field label="Enrollment no." value={user.enrollmentNumber} />
              <Field label="Approval" value={user.approvalStatus} />
              <Field label="Two-factor" value={user.mfaEnabled ? "Enabled" : "Off"} />
            </section>

            <section
              className={`grid ${SOS_ENABLED ? "grid-cols-3" : "grid-cols-2"} gap-3 text-center`}
            >
              {(
                [
                  ["Bookings", detail.stats.bookings],
                  ["Rides offered", detail.stats.ridesOffered],
                  // SOS is switched off by college decision (9 Dec 2026, lib/features.ts).
                  ...(SOS_ENABLED ? ([["SOS alerts", detail.stats.sos]] as const) : []),
                ] as const
              ).map(([label, n]) => (
                <div key={label} className="rounded-xl border border-border/60 p-3">
                  <div className="text-lg font-bold">{n}</div>
                  <div className="text-xs text-muted-foreground">{label}</div>
                </div>
              ))}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold">Recent bookings</h3>
              {detail.recentBookings.length === 0 ? (
                <Empty>No bookings.</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {detail.recentBookings.map((b) => (
                    <li
                      key={b._id}
                      className="flex justify-between rounded-lg border border-border/60 p-2.5 text-xs"
                    >
                      <span className="font-semibold">{words(b.bookingStatus)}</span>
                      <span className="text-muted-foreground">{fmtDateTime(b.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold">Recent rides offered</h3>
              {detail.recentRidesOffered.length === 0 ? (
                <Empty>No rides offered.</Empty>
              ) : (
                <ul className="space-y-1.5">
                  {detail.recentRidesOffered.map((r) => (
                    <li key={r._id} className="rounded-lg border border-border/60 p-2.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold">
                          {r.addressesHidden
                            ? "Route hidden (Safety Operators and System Admins only)"
                            : `${dash(r.source?.address)} to ${dash(r.destination?.address)}`}
                        </span>
                        <span>{words(r.rideStatus)}</span>
                      </div>
                      <div className="text-muted-foreground">{fmtDateTime(r.departureTime)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {SOS_ENABLED && (
              <section className="space-y-2">
                <h3 className="text-sm font-bold">Recent SOS alerts</h3>
                {sosState === "hidden" ? (
                  <Empty>
                    SOS alerts are hidden for your role. Only Safety Operators and System Admins can
                    see them.
                  </Empty>
                ) : sosState === "none" ? (
                  <Empty>No SOS alerts.</Empty>
                ) : (
                  <ul className="space-y-1.5">
                    {detail.recentSos.map((s) => (
                      <li key={s._id} className="rounded-lg border border-border/60 p-2.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold">{dash(s.emergencyType)}</span>
                          <span>{words(s.emergencyStatus)}</span>
                        </div>
                        <div>{s.emergencyMessage}</div>
                        <div className="text-muted-foreground">{fmtDateTime(s.createdAt)}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {detail.documents.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-sm font-bold">Documents</h3>
                {canViewDocs ? (
                  <DocumentViewer documents={detail.documents} subjectId={String(userId)} />
                ) : (
                  <Empty>Only System and Verification admins can view documents.</Empty>
                )}
              </section>
            ) : null}

            <section className="space-y-2">
              <h3 className="text-sm font-bold">Audit trail</h3>
              {detail.auditTrail.length === 0 ? (
                <Empty>No admin actions recorded.</Empty>
              ) : (
                <ul className="space-y-2">
                  {detail.auditTrail.map((h) => (
                    <li key={h._id} className="rounded-lg border border-border/60 p-2.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold">{words(h.action).toLowerCase()}</span>
                        <span className="text-muted-foreground">{fmtDateTime(h.createdAt)}</span>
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

            {canCorrectName ? (
              <section className="space-y-2 border-t pt-4">
                {activeNameEdit ? (
                  <div className="space-y-2" aria-label="Correct the account name">
                    <Input
                      aria-label="Corrected full name"
                      value={activeNameEdit.name}
                      onChange={(e) => setNameEdit({ ...activeNameEdit, name: e.target.value })}
                    />
                    <Textarea
                      aria-label="Reason for the correction"
                      placeholder="Why is the name being corrected? (recorded in the audit log)"
                      value={activeNameEdit.reason}
                      onChange={(e) => setNameEdit({ ...activeNameEdit, reason: e.target.value })}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setNameEdit(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={
                          busy ||
                          activeNameEdit.name.trim().length < 2 ||
                          activeNameEdit.reason.trim().length < 5
                        }
                        onClick={() => void submitNameCorrection()}
                      >
                        Save corrected name
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setNameEdit({
                        userId: String(user._id),
                        name: user.fullName || "",
                        reason: "",
                      })
                    }
                  >
                    <PencilLine className="mr-1 h-4 w-4" /> Correct name
                  </Button>
                )}
              </section>
            ) : null}

            {canSuspend || canReactivate || canResetMfa ? (
              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                {canResetMfa ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setPending({ kind: "mfaReset" })}
                  >
                    <KeyRound className="mr-1 h-4 w-4" /> Reset two-factor
                  </Button>
                ) : null}
                {canSuspend ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => setPending({ kind: "suspend" })}
                  >
                    <ShieldOff className="mr-1 h-4 w-4" /> Suspend account
                  </Button>
                ) : null}
                {canReactivate ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => setPending({ kind: "reactivate" })}
                  >
                    <UserCheck className="mr-1 h-4 w-4" /> Reactivate account
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <ReasonDialog
          open={!!pending && !pending.reason}
          title={pending ? COPY[pending.kind].title : ""}
          description={pending ? COPY[pending.kind].description : undefined}
          placeholder="Explain why this account action is needed. It is recorded in the audit log."
          confirmLabel="Continue"
          destructive={pending ? COPY[pending.kind].destructive : false}
          onCancel={() => setPending(null)}
          onConfirm={(reason) => setPending((p) => (p ? { ...p, reason } : p))}
        />

        <AlertDialog
          open={!!pending?.reason}
          onOpenChange={(open) => {
            if (!open && !busy) setPending(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {pending ? `${COPY[pending.kind].title}: ${user?.fullName ?? "this user"}?` : ""}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pending ? COPY[pending.kind].description : ""} Reason: {pending?.reason}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                onClick={(e) => {
                  e.preventDefault();
                  void execute();
                }}
              >
                {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {pending ? COPY[pending.kind].confirm : ""}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
