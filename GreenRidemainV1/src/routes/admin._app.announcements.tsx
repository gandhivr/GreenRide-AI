import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Archive, Send } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { apiRequest, ApiRequestError } from "@/lib/ride-api";
import { can } from "@/lib/admin-permissions";

export const Route = createFileRoute("/admin/_app/announcements")({
  component: AnnouncementsPage,
});

type Audience = "ALL" | "STUDENTS" | "DRIVERS";

interface AdminAnnouncement {
  _id: string;
  title: string;
  body: string;
  targetAudience: Audience;
  status: string;
  publishedAt?: string;
  expiresAt?: string;
  archivedAt?: string;
  deliveredCount?: number;
  fanoutStatus?: "pending" | "done" | "failed";
  capped?: boolean;
}

const AUDIENCE_LABEL: Record<Audience, string> = {
  ALL: "Everyone",
  STUDENTS: "Students",
  DRIVERS: "Drivers",
};

function statusOf(a: AdminAnnouncement): "archived" | "expired" | "live" {
  if (a.archivedAt || a.status === "ARCHIVED") return "archived";
  if (a.expiresAt && new Date(a.expiresAt).getTime() <= Date.now()) return "expired";
  return "live";
}

const STATUS_STYLE: Record<string, string> = {
  live: "bg-emerald-soft text-primary hover:bg-emerald-soft",
  expired: "bg-amber-500/15 text-amber-600 hover:bg-amber-500/15",
  archived: "bg-secondary text-muted-foreground hover:bg-secondary",
};

const FANOUT_LABEL: Record<string, string> = {
  pending: "Delivering…",
  done: "Delivered",
  failed: "Delivery failed",
};

function AnnouncementsPage() {
  const member = useMember();
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<Audience>("ALL");
  const [expiry, setExpiry] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toArchive, setToArchive] = useState<AdminAnnouncement | null>(null);

  const canManage = can(member?.effectiveAdminRole, "announcements.manage");

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ announcements: AdminAnnouncement[] }>("/admin/announcements");
      setAnnouncements(res?.announcements ?? []);
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 403) {
        setForbidden(true);
        return;
      }
      toast.error(e instanceof Error ? e.message : "Unable to load announcements");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Refresh while any delivery is still in progress so counts settle.
  const hasPending = announcements.some((a) => a.fanoutStatus === "pending");
  useEffect(() => {
    if (!hasPending) return;
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
  }, [hasPending, load]);

  if (forbidden || (member && !canManage)) {
    return <ForbiddenState role={member?.effectiveAdminRole} />;
  }

  const validate = (): string | null => {
    const t = title.trim();
    const b = message.trim();
    if (t.length < 3 || t.length > 200) return "Title must be 3-200 characters";
    if (b.length < 5 || b.length > 2000) return "Message must be 5-2000 characters";
    if (expiry && new Date(`${expiry}T23:59:59`).getTime() <= Date.now()) {
      return "Expiry date must be in the future";
    }
    return null;
  };

  const handlePublish = async () => {
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest("/admin/announcements", "POST", {
        title: title.trim(),
        body: message.trim(),
        audience,
        ...(expiry ? { expiresAt: new Date(`${expiry}T23:59:59`).toISOString() } : {}),
      });
      toast.success("Announcement published", {
        description: `Delivering to ${AUDIENCE_LABEL[audience].toLowerCase()} now.`,
      });
      setTitle("");
      setMessage("");
      setExpiry("");
      setAudience("ALL");
      await load();
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 403) {
        setForbidden(true);
        return;
      }
      toast.error(e instanceof Error ? e.message : "Could not publish announcement");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmArchive = async () => {
    const target = toArchive;
    setToArchive(null);
    if (!target) return;
    try {
      await apiRequest(`/admin/announcements/${target._id}`, "DELETE");
      toast.success("Announcement archived", {
        description: "Copies already delivered stay in users' notifications.",
      });
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not archive announcement");
    }
  };

  const liveCount = announcements.filter((a) => statusOf(a) === "live").length;
  const minDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  return (
    <SectionPage
      title="Announcements"
      subtitle="Send campus messages to students and drivers' notifications."
      action={
        <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">
          {liveCount} live
        </Badge>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
        >
          <div className="text-sm font-semibold">New announcement</div>
          <div className="text-xs text-muted-foreground">
            Delivered to each recipient's notifications (and instantly if they are online).
          </div>
          <div className="mt-4 space-y-4">
            <div>
              <Label
                htmlFor="ann-title"
                className="text-xs uppercase tracking-wider text-muted-foreground"
              >
                Title
              </Label>
              <Input
                id="ann-title"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5"
                placeholder="e.g. Campus EV Shuttle Route Extension"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  Audience
                </Label>
                <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
                  <SelectTrigger className="mt-1.5" aria-label="Audience">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(AUDIENCE_LABEL) as Audience[]).map((k) => (
                      <SelectItem key={k} value={k}>
                        {AUDIENCE_LABEL[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label
                  htmlFor="ann-expiry"
                  className="text-xs uppercase tracking-wider text-muted-foreground"
                >
                  Expires (optional)
                </Label>
                <Input
                  id="ann-expiry"
                  type="date"
                  min={minDate}
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  className="mt-1.5"
                />
              </div>
            </div>
            <div>
              <Label
                htmlFor="ann-body"
                className="text-xs uppercase tracking-wider text-muted-foreground"
              >
                Message
              </Label>
              <Textarea
                id="ann-body"
                value={message}
                maxLength={2000}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1.5 min-h-32"
                placeholder="Write a clear, actionable message…"
              />
              <div className="mt-1 text-right text-[11px] text-muted-foreground">
                {message.length}/2000
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                onClick={handlePublish}
                disabled={submitting}
                className="bg-brand-gradient text-brand-foreground shadow-glow"
              >
                <Send className="mr-1 h-4 w-4" /> {submitting ? "Publishing…" : "Publish"}
              </Button>
            </div>
          </div>
        </motion.div>

        <div className="space-y-3">
          {loading ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Loading announcements…
            </div>
          ) : announcements.length === 0 ? (
            <div className="rounded-3xl border border-border/60 bg-card p-8 text-center text-sm text-muted-foreground">
              No announcements yet.
            </div>
          ) : (
            announcements.map((a) => {
              const status = statusOf(a);
              return (
                <div
                  key={a._id}
                  className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold break-words">{a.title}</div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground break-words">
                        {a.body}
                      </p>
                    </div>
                    <Badge className={STATUS_STYLE[status]}>{status}</Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="text-[11px] text-muted-foreground">
                      {AUDIENCE_LABEL[a.targetAudience] ?? a.targetAudience} ·{" "}
                      {(a.deliveredCount ?? 0).toLocaleString()} delivered ·{" "}
                      {FANOUT_LABEL[a.fanoutStatus ?? "done"]}
                      {a.capped ? " · Delivery capped at 20,000 recipients" : ""}
                      {a.expiresAt
                        ? ` · expires ${new Date(a.expiresAt).toLocaleDateString()}`
                        : ""}
                      {a.publishedAt ? ` · ${new Date(a.publishedAt).toLocaleDateString()}` : ""}
                    </div>
                    {status !== "archived" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-destructive hover:bg-destructive/10"
                        onClick={() => setToArchive(a)}
                      >
                        <Archive className="mr-1 h-3.5 w-3.5" /> Archive
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <AlertDialog open={!!toArchive} onOpenChange={(open) => !open && setToArchive(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this announcement?</AlertDialogTitle>
            <AlertDialogDescription>
              "{toArchive?.title}" will stop appearing for users. Copies already delivered to
              notifications are not removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmArchive}>Archive</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SectionPage>
  );
}
