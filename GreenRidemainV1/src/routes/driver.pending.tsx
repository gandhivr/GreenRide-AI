import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Loader2, Clock, CheckCircle2, AlertTriangle, XCircle, ArrowRight } from "lucide-react";
import { apiRequest } from "@/lib/ride-api";
import { verificationStage, type VerificationStage } from "@/lib/driver-verification";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

export const Route = createFileRoute("/driver/pending")({
  component: DriverPendingPage,
});

interface VerificationStatus {
  verificationStatus: string;
  verificationScore: number;
  verificationChecks?: Record<string, boolean>;
  mismatchReasons?: string[];
  rejectionReason?: string;
  mayResubmit?: boolean;
}

const COPY: Record<VerificationStage, { title: string; subtitle: string }> = {
  verified: { title: "You're a verified driver", subtitle: "You can offer rides now." },
  waiting: {
    title: "A reviewer is checking your documents",
    subtitle: "You don't need to do anything. There is no fixed time for this.",
  },
  unfinished: {
    title: "Finish your driver verification",
    subtitle: "Your documents are not submitted yet, so nobody is checking them.",
  },
  fix: {
    title: "Some documents need fixing",
    subtitle: "Correct the points below and submit again. Nobody is checking them until you do.",
  },
  closed: {
    title: "Your driver application is closed",
    subtitle: "Please contact support if you want it reviewed again.",
  },
};

const CHECKS: Array<[label: string, key: string]> = [
  ["Student ID matches LJ records", "studentMasterVerified"],
  ["Driving licence number format", "licenseFormatValid"],
  ["Driving licence not expired", "licenseNotExpired"],
  ["Vehicle number format", "rcFormatValid"],
  ["Same name on all documents", "identityConsistent"],
];

function DriverPendingPage() {
  const [data, setData] = useState<VerificationStatus | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    apiRequest<VerificationStatus>("/driver/verification/status")
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your status."));
  }, []);
  useEffect(load, [load]);

  // Nothing is claimed before the server answers.
  const stage = data ? verificationStage(data.verificationStatus, data.mayResubmit) : null;
  const copy = stage
    ? data?.verificationStatus === "LICENSE_EXPIRED" && stage === "fix"
      ? { ...COPY.fix, title: "Your driving licence has expired" }
      : COPY[stage]
    : {
        title: "Driver verification",
        subtitle: error ? "We couldn't load your status." : "Checking your status…",
      };
  const checked = stage && stage !== "unfinished";

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={6}
      title={copy.title}
      subtitle={copy.subtitle}
    >
      <div className="space-y-5">
        {error ? (
          <div role="alert" className="space-y-3 rounded-2xl bg-destructive/10 p-4 text-sm">
            <p className="text-destructive">{error}</p>
            <Button size="sm" variant="outline" onClick={load}>
              Try again
            </Button>
          </div>
        ) : !data ? (
          <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading" />
        ) : null}

        {data?.rejectionReason && stage !== "verified" && stage !== "waiting" ? (
          <p className="rounded-2xl bg-destructive/10 p-4 text-sm text-destructive">
            <span className="font-semibold">Message from the reviewer:</span> {data.rejectionReason}
          </p>
        ) : null}

        {data && checked ? (
          <div
            className={`rounded-3xl border p-6 ${
              stage === "verified"
                ? "border-emerald-500/40 bg-emerald-500/10"
                : stage === "waiting"
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-destructive/40 bg-destructive/10"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-base font-bold">
                {stage === "verified" ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                ) : stage === "waiting" ? (
                  <Clock className="h-6 w-6 text-amber-500" />
                ) : (
                  <XCircle className="h-6 w-6 text-destructive" />
                )}
                Automatic checks
              </div>
              <div className="text-2xl font-black text-primary">
                {data.verificationScore}
                <span className="text-xs font-normal text-muted-foreground"> / 100</span>
              </div>
            </div>
            <Progress value={data.verificationScore} className="mt-4 h-2.5" />
          </div>
        ) : null}

        {stage === "waiting" || stage === "fix" ? (
          data?.mismatchReasons?.length ? (
            <div className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {stage === "fix" ? "What needs fixing" : "What the reviewer is checking"}
              </div>
              <ul className="list-disc space-y-1 pl-6 text-xs text-muted-foreground">
                {data.mismatchReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          ) : null
        ) : null}

        {data && checked ? (
          <div className="space-y-2">
            {CHECKS.map(([label, key]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs"
              >
                <span className="font-medium">{label}</span>
                {data.verificationChecks?.[key] ? (
                  <Badge
                    variant="outline"
                    className="shrink-0 border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  >
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Passed
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="shrink-0 border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400"
                  >
                    {stage === "verified"
                      ? "Approved by a reviewer"
                      : stage === "waiting"
                        ? "Reviewer checks this"
                        : "Not passed"}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        ) : null}

        {stage === "unfinished" || stage === "fix" ? (
          <Button asChild className="w-full bg-brand-gradient text-brand-foreground shadow-glow">
            <Link to="/driver/review">
              {stage === "fix" ? "Fix my documents" : "Continue verification"}{" "}
              <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        ) : null}

        {stage && stage !== "verified" ? (
          <div className="rounded-2xl border border-primary/30 bg-emerald-soft/60 p-4 text-xs">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
              You can still book rides as a passenger
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="mt-3 border-primary/40 text-primary hover:bg-primary/10"
            >
              <Link to="/student/dashboard">Book a ride →</Link>
            </Button>
          </div>
        ) : null}

        <Button
          asChild
          variant={stage === "verified" ? "default" : "outline"}
          className={`w-full ${stage === "verified" ? "bg-brand-gradient text-brand-foreground shadow-glow" : ""}`}
        >
          <Link to="/driver/dashboard">
            Go to Driver Dashboard <ArrowRight className="ml-1 h-4 w-4" />
          </Link>
        </Button>
      </div>
    </StepShell>
  );
}
