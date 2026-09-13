import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, Clock, CheckCircle2, AlertTriangle, ShieldCheck, XCircle, ArrowRight } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

export const Route = createFileRoute("/driver/pending")({
  component: DriverPendingPage,
});

function DriverPendingPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    verificationStatus: string;
    verificationScore: number;
    verificationChecks: Record<string, boolean>;
    mismatchReasons: string[];
    rejectionReason?: string;
  }>({
    verificationStatus: "VERIFIED",
    verificationScore: 100,
    verificationChecks: {
      studentIdPresent: true,
      studentMasterVerified: true,
      licensePresent: true,
      licenseFormatValid: true,
      licenseNotExpired: true,
      rcPresent: true,
      rcFormatValid: true,
      identityConsistent: true,
    },
    mismatchReasons: [],
  });

  useEffect(() => {
    async function fetchStatus() {
      try {
        const token = localStorage.getItem("accessToken");
        if (token) {
          const res = await fetch(`${API_BASE_URL}/driver/verification/status`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const json = await res.json();
          if (json.data) {
            setData(json.data);
          }
        }
      } catch (_e) {
      } finally {
        setLoading(false);
      }
    }
    fetchStatus();
  }, []);

  const isVerified = data.verificationStatus === "VERIFIED";
  const isExpired = data.verificationStatus === "LICENSE_EXPIRED";
  const isRejected = data.verificationStatus === "REJECTED";
  const isManualReview = data.verificationStatus === "MANUAL_REVIEW" || data.verificationStatus === "UNDER_REVIEW" || data.verificationStatus === "PENDING_DOCUMENTS";

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={6}
      title={isVerified ? "Driver Identity & Vehicle Verified!" : isExpired ? "Driving License Expired" : isRejected ? "Verification Rejected" : "Verification & Manual Review in Progress"}
      subtitle="Transparent 100-Point Risk Indicator & Identity Check System"
      footer={
        <span className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Mail className="h-4 w-4 text-primary" /> Multi-document AI cross-verification & LJ University compliance
        </span>
      }
    >
      <div className="space-y-5">
        {/* Score & Main Badge Card */}
        <div className={`rounded-3xl border p-6 transition-all ${
          isVerified ? "border-emerald-500/40 bg-emerald-500/10" : isExpired || isRejected ? "border-destructive/40 bg-destructive/10" : "border-amber-500/40 bg-amber-500/10"
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {loading ? (
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              ) : isVerified ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              ) : isExpired || isRejected ? (
                <XCircle className="h-6 w-6 text-destructive" />
              ) : (
                <Clock className="h-6 w-6 text-amber-500 animate-pulse" />
              )}
              <div>
                <div className="text-base font-bold">
                  {isVerified ? "100% Verified Driver" : isExpired ? "License Expired" : isRejected ? "Application Rejected" : "Admin Manual Review"}
                </div>
                <div className="text-xs text-muted-foreground">Status: <span className="font-mono font-semibold uppercase">{data.verificationStatus}</span></div>
              </div>
            </div>

            <div className="text-right">
              <div className="text-2xl font-black text-primary">{data.verificationScore} <span className="text-xs font-normal text-muted-foreground">/ 100</span></div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Risk Score</div>
            </div>
          </div>

          <Progress value={data.verificationScore} className="mt-4 h-2.5" />

          {/* Rejection / Warning Note */}
          {data.rejectionReason ? (
            <div className="mt-3 rounded-2xl bg-destructive/15 p-3 text-xs text-destructive font-medium">
              Reason: {data.rejectionReason}
            </div>
          ) : null}
        </div>

        {/* Mismatch Warnings Alert */}
        {data.mismatchReasons && data.mismatchReasons.length > 0 ? (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4 shrink-0" /> System Verification Notes & Mismatches:
            </div>
            <ul className="space-y-1 pl-6 text-xs list-disc text-muted-foreground">
              {data.mismatchReasons.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Verification Check List */}
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Verification Check Breakdown</div>
          {[
            ["LJ Student Master DB Match", data.verificationChecks?.studentMasterVerified],
            ["Driving License Format & Structure", data.verificationChecks?.licenseFormatValid],
            ["License Active & Unexpired", data.verificationChecks?.licenseNotExpired],
            ["Vehicle RC Format & Specs", data.verificationChecks?.rcFormatValid],
            ["Cross-Document Identity Consistency", data.verificationChecks?.identityConsistent],
          ].map(([label, passed]) => (
            <div key={label as string} className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs">
              <span className="font-medium">{label as string}</span>
              {passed ? (
                <Badge variant="outline" className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                  <CheckCircle2 className="mr-1 h-3 w-3" /> Passed (+Pts)
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30">
                  <Clock className="mr-1 h-3 w-3" /> Pending / Review
                </Badge>
              )}
            </div>
          ))}
        </div>

        {/* Active Passenger Access Reassurance */}
        <div className="rounded-2xl border border-primary/30 bg-emerald-soft/60 p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-foreground text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
            <span>Passenger Access is 100% ACTIVE</span>
          </div>
          <p className="mt-1 text-muted-foreground leading-relaxed">
            While driver verification is under review, your normal GreenRide passenger privileges remain active. You can search, book, and share campus rides anytime!
          </p>
          <div className="mt-3">
            <Link to="/student/dashboard">
              <Button size="sm" variant="outline" className="border-primary/40 text-primary hover:bg-primary/10">
                Book a Ride as Passenger →
              </Button>
            </Link>
          </div>
        </div>

        <Link to="/driver/dashboard" className="block">
          <Button className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow">
            Go to Driver Dashboard <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </Link>
      </div>
    </StepShell>
  );
}
