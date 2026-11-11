import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Car,
  CreditCard,
  UserCheck,
  Eye,
  Loader2,
} from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

export const Route = createFileRoute("/admin/_app/drivers")({
  component: AdminDriverVerificationPage,
});

export function AdminDriverVerificationPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<any | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchPendingDrivers = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("accessToken");
      if (token) {
        const res = await fetch(`${API_BASE_URL}/driver/verification/admin/pending`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || "Unable to load review queue");
        if (json.data?.list) {
          setDrivers(json.data.list);
          setLoading(false);
          return;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load review queue");
    }

    setDrivers([]);
    setLoading(false);
  };

  useEffect(() => {
    fetchPendingDrivers();
  }, []);

  const handleReviewAction = async (action: "approve" | "reject" | "request_correction") => {
    if (!selectedDriver) return;
    setActionLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("accessToken");
      if (token) {
        const response = await fetch(`${API_BASE_URL}/driver/verification/admin/review`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            driverProfileId: selectedDriver.driverProfile._id,
            action,
            reason:
              action === "reject"
                ? "Document verification failed admin audit."
                : "Details need correction.",
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Review failed");
        setSelectedDriver(null);
        await fetchPendingDrivers();
      } else {
        throw new Error("Please sign in again");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review failed");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <SectionPage
      title="Driver Verification Audit"
      subtitle="Audit driver LJ student identity, driving licenses, and vehicle RC certificates."
    >
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {loading ? (
        <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" /> Loading driver verification
          queue...
        </div>
      ) : drivers.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border/60 p-12 text-center text-sm text-muted-foreground">
          <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500" /> All driver verification
          requests have been audited. No pending reviews.
        </div>
      ) : (
        <div className="space-y-4">
          {drivers.map((item, idx) => {
            const dp = item.driverProfile;
            const veh = item.vehicle;
            const usr = item.user || {};
            const driverName = dp.studentName || usr.fullName || "Driver Candidate";

            return (
              <div
                key={dp._id || idx}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl border border-border/60 bg-card p-5 shadow-sm hover:border-primary/40 transition-all"
              >
                <div className="flex items-start gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-gradient font-bold text-white shadow-glow">
                    {driverName
                      .split(" ")
                      .map((n: string) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base">{driverName}</span>
                      <Badge
                        variant="outline"
                        className="bg-amber-500/10 text-amber-600 border-amber-500/30"
                      >
                        {dp.verificationStatus || "MANUAL_REVIEW"}
                      </Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        Student ID:{" "}
                        <strong className="text-foreground font-mono">
                          {dp.studentId || "N/A"}
                        </strong>
                      </span>
                      <span>
                        License:{" "}
                        <strong className="text-foreground font-mono">
                          {dp.drivingLicenseNumber || "N/A"}
                        </strong>
                      </span>
                      <span>
                        Vehicle RC:{" "}
                        <strong className="text-foreground font-mono">
                          {veh?.registrationNumber || "N/A"}
                        </strong>{" "}
                        ({veh?.model || "EV"})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end md:self-center">
                  <div className="text-right mr-2 hidden sm:block">
                    <div className="text-xl font-black text-primary">
                      {dp.verificationScore || 85}{" "}
                      <span className="text-xs font-normal text-muted-foreground">/ 100</span>
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Score
                    </div>
                  </div>
                  <Button
                    onClick={() => setSelectedDriver(item)}
                    size="sm"
                    className="bg-brand-gradient text-brand-foreground shadow-glow"
                  >
                    <Eye className="mr-1.5 h-4 w-4" /> Audit Documents
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Side-by-Side Audit Modal */}
      {selectedDriver ? (
        <Dialog open={Boolean(selectedDriver)} onOpenChange={() => setSelectedDriver(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center justify-between">
                <span>
                  Driver Verification Audit:{" "}
                  {selectedDriver.driverProfile.studentName || selectedDriver.user?.fullName}
                </span>
                <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30">
                  Score: {selectedDriver.driverProfile.verificationScore}/100
                </Badge>
              </DialogTitle>
              <DialogDescription>
                Compare submitted document details across LJ Student ID, Driving License, and
                Vehicle RC.
              </DialogDescription>
            </DialogHeader>

            {/* Mismatch Warnings */}
            {selectedDriver.driverProfile.mismatchReasons &&
            selectedDriver.driverProfile.mismatchReasons.length > 0 ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-1 text-xs text-amber-700 dark:text-amber-300">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" /> Flags & Mismatch Warnings:
                </div>
                <ul className="list-disc pl-5">
                  {selectedDriver.driverProfile.mismatchReasons.map((m: string, i: number) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Side-by-Side 3-Column Documents Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {/* Card 1: LJ Student ID */}
              <div className="rounded-2xl border border-primary/20 bg-emerald-soft/50 p-3.5 space-y-2">
                <div className="font-bold flex items-center gap-1 text-primary border-b pb-1">
                  <UserCheck className="h-4 w-4" /> 1. LJ Student ID
                </div>
                <div>
                  <span className="text-muted-foreground">Name:</span>{" "}
                  <div className="font-semibold">{selectedDriver.driverProfile.studentName}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Enrollment:</span>{" "}
                  <div className="font-mono font-semibold">
                    {selectedDriver.driverProfile.studentId}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">College:</span>{" "}
                  <div className="font-semibold">
                    {selectedDriver.driverProfile.college || "LJ University"}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Course:</span>{" "}
                  <div className="font-semibold">
                    {selectedDriver.driverProfile.course || "MSc(IT)"}
                  </div>
                </div>
              </div>

              {/* Card 2: Driving License */}
              <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3.5 space-y-2">
                <div className="font-bold flex items-center gap-1 text-info border-b pb-1">
                  <CreditCard className="h-4 w-4" /> 2. Driving License
                </div>
                <div>
                  <span className="text-muted-foreground">Name:</span>{" "}
                  <div className="font-semibold">{selectedDriver.driverProfile.licenseName}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">DL Number:</span>{" "}
                  <div className="font-mono font-semibold">
                    {selectedDriver.driverProfile.drivingLicenseNumber}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Valid Until:</span>{" "}
                  <div className="font-semibold">
                    {selectedDriver.driverProfile.validUntil
                      ? new Date(selectedDriver.driverProfile.validUntil).toLocaleDateString()
                      : "N/A"}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Category:</span>{" "}
                  <div className="font-semibold">
                    {selectedDriver.driverProfile.vehicleClass || "LMV"}
                  </div>
                </div>
              </div>

              {/* Card 3: Vehicle RC */}
              <div className="rounded-2xl border border-border/60 bg-secondary/30 p-3.5 space-y-2">
                <div className="font-bold flex items-center gap-1 text-emerald-500 border-b pb-1">
                  <Car className="h-4 w-4" /> 3. Vehicle RC
                </div>
                <div>
                  <span className="text-muted-foreground">RC Owner:</span>{" "}
                  <div className="font-semibold">{selectedDriver.vehicle?.ownerName || "N/A"}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Reg Number:</span>{" "}
                  <div className="font-mono font-semibold">
                    {selectedDriver.vehicle?.registrationNumber || "N/A"}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Model:</span>{" "}
                  <div className="font-semibold">
                    {selectedDriver.vehicle?.company} {selectedDriver.vehicle?.model}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Fuel Type:</span>{" "}
                  <div className="font-semibold uppercase">{selectedDriver.vehicle?.fuelType}</div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
              <Button
                variant="outline"
                disabled={actionLoading}
                onClick={() => handleReviewAction("request_correction")}
                size="sm"
                className="text-amber-600 border-amber-500/40 hover:bg-amber-500/10"
              >
                Request Correction
              </Button>
              <Button
                variant="outline"
                disabled={actionLoading}
                onClick={() => handleReviewAction("reject")}
                size="sm"
                className="text-destructive border-destructive/40 hover:bg-destructive/10"
              >
                <XCircle className="mr-1 h-4 w-4" /> Reject Driver
              </Button>
              <Button
                disabled={actionLoading}
                onClick={() => handleReviewAction("approve")}
                size="sm"
                className="bg-brand-gradient text-brand-foreground shadow-glow"
              >
                {actionLoading ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-1 h-4 w-4" />
                )}
                Approve Driver & Vehicle
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </SectionPage>
  );
}
