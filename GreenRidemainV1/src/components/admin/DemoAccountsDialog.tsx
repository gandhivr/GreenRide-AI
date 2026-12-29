import { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiRequest } from "@/lib/ride-api";

type Account = { id: string; email: string; fullName: string; role?: string; reason: string };
type Preview = {
  collegeDomains: string[];
  collegeAccounts: number;
  remove: Account[];
  keep: Account[];
  alsoDeleted: { label: string; count: number }[];
};

const people = (n: number) => `${n} ${n === 1 ? "account" : "accounts"}`;

function AccountList({ accounts }: { accounts: Account[] }) {
  return (
    <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
      {accounts.map((a) => (
        <li key={a.id} className="px-3 py-2 text-xs">
          <div className="break-all font-semibold">{a.email}</div>
          <div className="text-muted-foreground">
            {[a.fullName, a.role, a.reason].filter(Boolean).join(" · ")}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Removes demo and test accounts, so that only people with a college email address remain. The admin
 * sees the full list first; the server removes only accounts from that list.
 */
export function DemoAccountsDialog({
  open,
  onClose,
  onRemoved,
}: {
  open: boolean;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPreview(null);
    setError("");
    setChecked(false);
    try {
      setPreview(await apiRequest<Preview>("/admin/demo-accounts"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the list");
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const remove = async () => {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiRequest<{ removed: number }>("/admin/demo-accounts/remove", "POST", {
        ids: preview.remove.map((a) => a.id),
      });
      toast.success(`${people(res.removed)} removed`);
      onRemoved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the accounts");
    } finally {
      setBusy(false);
    }
  };

  const count = preview?.remove.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Remove demo users</DialogTitle>
          <DialogDescription>
            Only accounts with a college email
            {preview ? ` (@${preview.collegeDomains.join(", @")})` : ""} stay.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="space-y-2 text-sm">
            <p className="text-destructive">{error}</p>
            {!preview && (
              <Button size="sm" variant="outline" onClick={() => void load()}>
                Try again
              </Button>
            )}
          </div>
        )}

        {!preview && !error && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> Looking for demo users…
          </p>
        )}

        {preview && (
          <div className="space-y-4 text-sm">
            <p className="rounded-xl bg-emerald-soft p-3 text-xs font-semibold text-primary">
              {people(preview.collegeAccounts)} with a college email will stay.
            </p>
            {count === 0 ? (
              <p className="text-muted-foreground">There are no demo users to remove.</p>
            ) : (
              <section className="space-y-2">
                <h3 className="font-bold">Will be removed ({count})</h3>
                <AccountList accounts={preview.remove} />
                {preview.alsoDeleted.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Deleted with them:{" "}
                    {preview.alsoDeleted.map((d) => `${d.label} (${d.count})`).join(", ")}.
                  </p>
                )}
              </section>
            )}
            {preview.keep.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-bold">Other accounts that stay ({preview.keep.length})</h3>
                <AccountList accounts={preview.keep} />
              </section>
            )}
            {count > 0 && (
              <label className="flex min-h-11 items-center gap-3 text-xs font-medium">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0"
                  checked={checked}
                  disabled={busy}
                  onChange={(e) => setChecked(e.target.checked)}
                />
                I checked the list. These accounts cannot be brought back.
              </label>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {count > 0 ? "Cancel" : "Close"}
          </Button>
          {count > 0 && (
            <Button variant="destructive" disabled={busy || !checked} onClick={() => void remove()}>
              {busy ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-1 h-4 w-4" />
              )}
              Remove {people(count)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
