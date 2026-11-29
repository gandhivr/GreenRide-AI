import { ShieldOff } from "lucide-react";
import { adminRoleLabel } from "@/lib/admin-permissions";

/** Friendly card shown when the API answers 403 for the current admin role. */
export function ForbiddenState({ role, title }: { role?: string | null; title?: string }) {
  return (
    <div
      role="alert"
      className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center shadow-sm"
    >
      <div className="grid h-12 w-12 place-items-center rounded-full bg-rose-500/10 text-rose-500">
        <ShieldOff className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-bold">{title ?? "You don't have access to this page"}</h2>
      <p className="text-sm text-muted-foreground">
        Your role: <span className="font-semibold text-foreground">{adminRoleLabel(role)}</span>.
        Ask a System Admin if you need access.
      </p>
    </div>
  );
}
