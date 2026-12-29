import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { NotSaved } from "@/components/driver/NotSaved";
import { Button } from "@/components/ui/button";
import { ShieldCheck, ArrowRight, Loader2, UserCheck, CreditCard, Car } from "lucide-react";
import { apiRequest } from "@/lib/ride-api";
import { documentSteps, verificationStage, type DriverDetails } from "@/lib/driver-verification";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];
const ICONS = [UserCheck, CreditCard, Car];

export const Route = createFileRoute("/driver/review")({
  component: DriverReviewPage,
});

function DriverReviewPage() {
  const navigate = useNavigate();
  const [details, setDetails] = useState<DriverDetails | null>(null);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    setLoadError("");
    apiRequest<DriverDetails>("/driver/verification/details")
      .then(setDetails)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Could not load your details."));
  }, []);
  useEffect(load, [load]);

  // Only what the server has: a detail that was never saved must not look saved here.
  const documents = details ? documentSteps(details) : [];
  const missing = documents.filter((d) => !d.saved);
  const stage = verificationStage(details?.driverProfile?.verificationStatus);

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      await apiRequest("/driver/verification/submit", "POST");
      navigate({ to: "/driver/pending" });
    } catch (e) {
      // Stay here: the status page would look as if a reviewer already had the documents.
      setSubmitError(e instanceof Error ? e.message : "Your documents were not submitted.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={5}
      title="Review your documents"
      subtitle="Check that everything is right, then submit."
      footer={
        <span className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" /> Your photos are stored privately
        </span>
      }
    >
      <div className="space-y-4">
        {loadError ? (
          <div role="alert" className="space-y-3 rounded-2xl bg-destructive/10 p-4 text-sm">
            <p className="text-destructive">{loadError}</p>
            <Button size="sm" variant="outline" onClick={load}>
              Try again
            </Button>
          </div>
        ) : !details ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your details…
          </p>
        ) : null}

        {documents.map((doc, i) => {
          const Icon = ICONS[i];
          return (
            <section
              key={doc.to}
              className={`rounded-2xl border p-4 ${doc.saved ? "border-primary/20 bg-emerald-soft/50" : "border-amber-500/40 bg-amber-500/10"}`}
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-border/40 pb-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Icon className="h-4 w-4 text-primary" /> {doc.title}
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${doc.saved ? "bg-primary/10 text-primary" : "bg-amber-500/20 text-amber-700 dark:text-amber-400"}`}
                >
                  {doc.saved ? "Saved" : "Missing"}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                {doc.fields.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="break-words font-medium text-foreground">{value || "—"}</dd>
                  </div>
                ))}
              </dl>
              {stage !== "verified" && !doc.locked && (
                <Link
                  to={doc.to}
                  className="mt-2 inline-flex min-h-[44px] items-center text-xs font-semibold text-primary underline"
                >
                  {doc.saved ? "Change" : "Add this document"}
                </Link>
              )}
            </section>
          );
        })}

        {details && (stage === "verified" || stage === "waiting") ? (
          <>
            <p className="rounded-2xl bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
              {stage === "verified"
                ? "You are already a verified driver. There is nothing to submit."
                : "Already submitted. A reviewer is checking your documents."}
            </p>
            <Button asChild className="w-full bg-brand-gradient text-brand-foreground shadow-glow">
              <Link to="/driver/dashboard">
                Go to Driver Dashboard <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </>
        ) : details ? (
          <>
            <p className="rounded-2xl bg-secondary/60 p-3 text-xs text-muted-foreground">
              {missing.length
                ? `Add your ${missing.map((d) => d.title).join(", ")} before you submit.`
                : "Your names and numbers are checked after you submit. A reviewer looks at anything that could not be read from your photos."}
            </p>
            <NotSaved message={submitError} />
            <Button
              onClick={() => void handleSubmit()}
              disabled={submitting || missing.length > 0}
              className="w-full bg-brand-gradient text-brand-foreground shadow-glow"
            >
              {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Submit for Final Verification <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </>
        ) : null}
      </div>
    </StepShell>
  );
}
