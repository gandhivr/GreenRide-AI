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
/** demo: surely a demo or test account. Any other one may be a real person without a college email. */
type Removable = Account & { demo: boolean };
type Preview = {
  collegeDomains: string[];
  collegeAccounts: number;
  remove: Removable[];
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

function PickList({
  title,
  note,
  accounts,
  picked,
  disabled,
  onToggle,
}: {
  title: string;
  note: string;
  accounts: Removable[];
  picked: Set<string>;
  disabled: boolean;
  onToggle: (id: string) => void;
}) {
  if (accounts.length === 0) return null;
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="font-bold">
        {title} ({accounts.length})
      </legend>
      <p className="text-xs text-muted-foreground">{note}</p>
      <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
        {accounts.map((a) => (
          <li key={a.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-xs">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0"
                checked={picked.has(a.id)}
                onChange={() => onToggle(a.id)}
              />
              <span className="min-w-0">
                <span className="block break-all font-semibold">{a.email}</span>
                <span className="block text-muted-foreground">
                  {[a.fullName, a.role, a.reason].filter(Boolean).join(" · ")}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/**
 * Removes demo and test accounts. Those are ticked from the start; an account that only lacks a
 * college email may be a real person, so the admin ticks it by hand. The server removes only ticked
 * accounts, and keeps any that somebody else's ride history depends on.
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
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPreview(null);
    setError("");
    setChecked(false);
    try {
      const next = await apiRequest<Preview>("/admin/demo-accounts");
      setPicked(new Set(next.remove.filter((a) => a.demo).map((a) => a.id)));
      setPreview(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the list");
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const toggle = (id: string) => {
    setChecked(false); // the list changed, so it has to be confirmed again
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const remove = async () => {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiRequest<{ removed: number; kept: Account[] }>(
        "/admin/demo-accounts/remove",
        "POST",
        { ids: [...picked] },
      );
      toast.success(`${people(res.removed)} removed`);
      if (res.kept.length > 0)
        toast.info(
          `${people(res.kept.length)} kept, because of a shared ride with someone who stays`,
        );
      onRemoved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the accounts");
    } finally {
      setBusy(false);
    }
  };

  const listed = preview?.remove ?? [];
  const count = picked.size;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Remove demo users</DialogTitle>
          <DialogDescription>
            Only the accounts you tick are removed. Accounts with a college email
            {preview ? ` (@${preview.collegeDomains.join(", @")})` : ""} always stay.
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
            {listed.length === 0 && (
              <p className="text-muted-foreground">There are no demo users to remove.</p>
            )}
            <PickList
              title="Demo and test accounts"
              note="Made by the app or by its test scripts."
              accounts={listed.filter((a) => a.demo)}
              picked={picked}
              disabled={busy}
              onToggle={toggle}
            />
            <PickList
              title="Other accounts without a college email"
              note="These may be real people. Tick only the ones you know are not needed."
              accounts={listed.filter((a) => !a.demo)}
              picked={picked}
              disabled={busy}
              onToggle={toggle}
            />
            {preview.alsoDeleted.length > 0 && (
              <p className="text-xs text-muted-foreground">
                If you remove every account listed here, this goes too:{" "}
                {preview.alsoDeleted.map((d) => `${d.label} (${d.count})`).join(", ")}.
              </p>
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
                I checked the ticked accounts. They cannot be brought back.
              </label>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {listed.length > 0 ? "Cancel" : "Close"}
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
