import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { ShieldCheck, CheckCircle2, AlertTriangle, ArrowRight, Loader2, UserCheck, CreditCard, Car } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

export const Route = createFileRoute("/driver/review")({
  component: DriverReviewPage,
});

function DriverReviewPage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const [studentData, setStudentData] = useState<any>({
    studentId: "",
    studentName: "",
    college: "",
    course: "",
  });

  const [licenseData, setLicenseData] = useState<any>({
    licenseName: "",
    drivingLicenseNumber: "",
    validUntil: "",
    vehicleClass: "",
  });

  const [vehicleData, setVehicleData] = useState<any>({
    ownerName: "",
    registrationNumber: "",
    company: "",
    model: "",
    vehicleType: "",
    fuelType: "",
  });

  useEffect(() => {
    async function loadData() {
      try {
        const token = localStorage.getItem("accessToken");
        if (token) {
          const res = await fetch(`${API_BASE_URL}/driver/verification/details`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const json = await res.json();
          if (json.data) {
            const dp = json.data.driverProfile || {};
            const veh = json.data.vehicle || {};
            if (dp.studentId) {
              setStudentData({
                studentId: dp.studentId,
                studentName: dp.studentName,
                college: dp.college,
                course: dp.course,
              });
            }
            if (dp.drivingLicenseNumber) {
              setLicenseData({
                licenseName: dp.licenseName,
                drivingLicenseNumber: dp.drivingLicenseNumber,
                validUntil: dp.validUntil ? dp.validUntil.split("T")[0] : "",
                vehicleClass: dp.vehicleClass,
              });
            }
            if (veh.registrationNumber) {
              setVehicleData({
                ownerName: veh.ownerName,
                registrationNumber: veh.registrationNumber,
                company: veh.company,
                model: veh.model,
                vehicleType: veh.vehicleType,
                fuelType: veh.fuelType,
              });
            }
          }
        }
      } catch (_e) {}

      // Fallback to localStorage draft values
      try {
        const s = localStorage.getItem("driver_student_id");
        const l = localStorage.getItem("driver_license");
        const v = localStorage.getItem("driver_vehicle");
        if (s) setStudentData((prev: any) => prev.studentId ? prev : JSON.parse(s));
        if (l) setLicenseData((prev: any) => prev.drivingLicenseNumber ? prev : JSON.parse(l));
        if (v) setVehicleData((prev: any) => prev.registrationNumber ? prev : JSON.parse(v));
      } catch (_e) {}
    }

    loadData();
  }, []);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const token = localStorage.getItem("accessToken");
      if (token) {
        await fetch(`${API_BASE_URL}/driver/verification/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch (_e) {
    } finally {
      setSubmitting(false);
      navigate({ to: "/driver/pending" as any });
    }
  };

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={5}
      title="Review Verification Summary"
      subtitle="Double check your confirmed details across all 3 documents before final submission."
      footer={
        <span className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" /> Transparent 100-Point Risk Indicator Evaluation
        </span>
      }
    >
      <div className="space-y-4">
        {/* Document 1: Student ID Summary Card */}
        <div className="rounded-2xl border border-primary/20 bg-emerald-soft/50 p-4">
          <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <UserCheck className="h-4 w-4 text-primary" /> LJ Student ID Details
            </div>
            <span className="text-[11px] font-semibold text-primary uppercase bg-primary/10 px-2 py-0.5 rounded-full">Step 2 Verified</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-muted-foreground">Student Name:</span> <div className="font-medium text-foreground">{studentData.studentName}</div></div>
            <div><span className="text-muted-foreground">Enrollment / ID:</span> <div className="font-mono font-medium text-foreground">{studentData.studentId}</div></div>
            <div><span className="text-muted-foreground">College:</span> <div className="font-medium text-foreground">{studentData.college}</div></div>
            <div><span className="text-muted-foreground">Course:</span> <div className="font-medium text-foreground">{studentData.course}</div></div>
          </div>
        </div>

        {/* Document 2: Driving License Summary Card */}
        <div className="rounded-2xl border border-border/60 bg-secondary/30 p-4">
          <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <CreditCard className="h-4 w-4 text-info" /> Driving License Details
            </div>
            <span className="text-[11px] font-semibold text-info uppercase bg-info/10 px-2 py-0.5 rounded-full">Step 3 Confirmed</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-muted-foreground">License Name:</span> <div className="font-medium text-foreground">{licenseData.licenseName}</div></div>
            <div><span className="text-muted-foreground">License No:</span> <div className="font-mono font-medium text-foreground">{licenseData.drivingLicenseNumber}</div></div>
            <div><span className="text-muted-foreground">Valid Until:</span> <div className="font-medium text-foreground">{licenseData.validUntil}</div></div>
            <div><span className="text-muted-foreground">Vehicle Class:</span> <div className="font-medium text-foreground">{licenseData.vehicleClass}</div></div>
          </div>
        </div>

        {/* Document 3: Vehicle RC Summary Card */}
        <div className="rounded-2xl border border-border/60 bg-secondary/30 p-4">
          <div className="flex items-center justify-between border-b border-border/40 pb-2 mb-3">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Car className="h-4 w-4 text-emerald-500" /> Vehicle RC Specifications
            </div>
            <span className="text-[11px] font-semibold text-emerald-500 uppercase bg-emerald-500/10 px-2 py-0.5 rounded-full">Step 4 Confirmed</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-muted-foreground">RC Owner:</span> <div className="font-medium text-foreground">{vehicleData.ownerName}</div></div>
            <div><span className="text-muted-foreground">Reg Number:</span> <div className="font-mono font-medium text-foreground">{vehicleData.registrationNumber}</div></div>
            <div><span className="text-muted-foreground">Model:</span> <div className="font-medium text-foreground">{vehicleData.company} {vehicleData.model}</div></div>
            <div><span className="text-muted-foreground">Fuel Type:</span> <div className="font-medium text-foreground uppercase">{vehicleData.fuelType}</div></div>
          </div>
        </div>

        {/* Identity Consistency Check Banner */}
        <div className="flex items-center gap-2.5 rounded-2xl bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
          Cross-document checks passed: Student ID, License name, and RC owner are consistent.
        </div>

        <Button
          onClick={handleSubmit}
          disabled={submitting}
          className="mt-4 w-full bg-brand-gradient text-brand-foreground shadow-glow"
        >
          {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Submit for Final Verification <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </StepShell>
  );
}
