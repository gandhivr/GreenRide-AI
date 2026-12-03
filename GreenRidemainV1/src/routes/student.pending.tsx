import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, Clock, AlertTriangle, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/ride-api";
import { idReviewView, RIDE_ACCESS_NOTE } from "@/lib/id-review-status";

const STEPS = ["Sign in", "OTP verification", "Student ID", "ID review", "Dashboard"];

export const Route = createFileRoute("/student/pending")({
  component: Pending,
});

type Me = { user: { studentVerification?: { status?: string; reason?: string } } };

// M7 / F11: shows the real ID-review status from the server (no fake checklist, progress or timer).
function Pending() {
  const [status, setStatus] = useState<{ status?: string; reason?: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const me = await apiRequest<Me>("/auth/me");
      setStatus(me.user.studentVerification || {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const view = status ? idReviewView(status.status, status.reason) : null;
  const Icon = view?.tone === "success" ? ShieldCheck : view?.tone === "warning" ? AlertTriangle : Clock;

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={3}
      title="ID review"
      subtitle={RIDE_ACCESS_NOTE}
    >
      <div aria-live="polite">
        {loading ? (
          <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking your status…
          </div>
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            {error}
          </div>
        ) : view ? (
          <div
            className={`rounded-3xl border p-6 ${
              view.tone === "success"
                ? "border-primary/30 bg-emerald-soft"
                : view.tone === "warning"
                  ? "border-warning/40 bg-warning/10"
                  : "border-border/60 bg-card"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/15 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <div className="text-base font-semibold">{view.title}</div>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{view.body}</p>
            {view.action ? (
              <Button asChild variant="outline" className="mt-4 rounded-xl">
                <Link to={view.action.to}>{view.action.label}</Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Button variant="outline" className="h-11 rounded-2xl" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh status
        </Button>
        <Button asChild className="h-11 rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow">
          <Link to="/student/dashboard">Go to my dashboard</Link>
        </Button>
      </div>
    </StepShell>
  );
}
