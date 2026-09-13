import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload, FileCheck2, ArrowRight, ShieldCheck, Loader2, AlertTriangle, Sparkles, Calendar, CheckCircle2 } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

export const Route = createFileRoute("/driver/license")({
  component: DriverLicensePage,
});

function DriverLicensePage() {
  const navigate = useNavigate();
  const [fileUploaded, setFileUploaded] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrFailed, setOcrFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    licenseName: "",
    drivingLicenseNumber: "",
    validFrom: "",
    validUntil: "",
    vehicleClass: "LMV",
  });

  const isExpired = form.validUntil ? new Date(form.validUntil) < new Date() : false;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileUploaded(true);
    setOcrLoading(true);
    setOcrFailed(false);

    try {
      const token = localStorage.getItem("accessToken");
      const formData = new FormData();
      formData.append("front", file);

      if (token) {
        const res = await fetch(`${API_BASE_URL}/driver/verification/license`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
        const data = await res.json();
        if (data.data?.extracted) {
          const ext = data.data.extracted;
          setForm((prev) => ({
            ...prev,
            licenseName: ext.licenseName || prev.licenseName,
            drivingLicenseNumber: ext.licenseNumber || prev.drivingLicenseNumber,
            validUntil: ext.validUntil ? ext.validUntil.split("T")[0] : prev.validUntil,
            vehicleClass: ext.vehicleClass || prev.vehicleClass,
          }));
        } else {
          setOcrFailed(true);
        }
      } else {
        setTimeout(() => {
          setForm({
            licenseName: "Harshit Jain",
            drivingLicenseNumber: "GJ0120200048291",
            validFrom: "2020-01-15",
            validUntil: "2030-01-14",
            vehicleClass: "LMV",
          });
        }, 1200);
      }
    } catch (_err) {
      setOcrFailed(true);
    } finally {
      setOcrLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const token = localStorage.getItem("accessToken");
      if (token) {
        await fetch(`${API_BASE_URL}/driver/verification/license/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(form),
        });
      }
      localStorage.setItem("driver_license", JSON.stringify(form));
      navigate({ to: "/driver/vehicle" as any });
    } catch (_err) {
      navigate({ to: "/driver/vehicle" as any });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={3}
      title="Upload Driving License"
      subtitle="Valid, government-issued driving license for identity & vehicle category check."
      footer={
        <span className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" /> Multi-orientation OCR & Expiry Validation
        </span>
      }
    >
      <div className="space-y-5">
        {/* Upload Dropzone */}
        <label className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-6 text-center transition-all ${
          fileUploaded ? "border-emerald-500/50 bg-emerald-500/10" : "border-primary/40 bg-emerald-soft hover:border-primary"
        }`}>
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary">
            {ocrLoading ? <Loader2 className="h-6 w-6 animate-spin text-primary" /> : fileUploaded ? <FileCheck2 className="h-6 w-6 text-emerald-500" /> : <Upload className="h-6 w-6" />}
          </div>
          <div>
            <div className="text-sm font-semibold">{fileUploaded ? "Driving License Uploaded" : "Upload Driving License (Front/Back)"}</div>
            <div className="text-xs text-muted-foreground">{fileUploaded ? "OCR extraction complete" : "JPG, PNG or PDF · Max 10MB"}</div>
          </div>
          <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
        </label>

        {/* OCR Status Messages */}
        {ocrLoading ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-primary/10 p-3.5 text-xs text-primary font-medium animate-pulse">
            <Sparkles className="h-4 w-4" /> AI OCR engine parsing license number, name, expiry date & vehicle category...
          </div>
        ) : null}

        {ocrFailed ? (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Unable to automatically read document.</span>
              <p className="mt-0.5 text-[11px] opacity-90">Please enter your driving license details manually below.</p>
            </div>
          </div>
        ) : null}

        {/* License Expiration Banner */}
        {isExpired ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-destructive/10 p-3.5 text-xs text-destructive font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            CRITICAL WARNING: License has expired! Drivers with expired licenses will not be verified.
          </div>
        ) : form.validUntil ? (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="h-4 w-4" /> License is currently active (Valid until {form.validUntil})
          </div>
        ) : null}

        {/* Form Fields */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Full Name (as on License)</Label>
            <Input
              value={form.licenseName}
              onChange={(e) => setForm({ ...form, licenseName: e.target.value })}
              placeholder="Harshit Jain"
              required
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">License Number</Label>
              <Input
                value={form.drivingLicenseNumber}
                onChange={(e) => setForm({ ...form, drivingLicenseNumber: e.target.value.toUpperCase() })}
                placeholder="GJ0120200048291"
                required
                className="mt-1 font-mono uppercase"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Vehicle Class</Label>
              <Select
                value={form.vehicleClass}
                onValueChange={(val) => setForm({ ...form, vehicleClass: val })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select class" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LMV">LMV (Light Motor Vehicle - Car)</SelectItem>
                  <SelectItem value="MCWG">MCWG (Motorcycle With Gear)</SelectItem>
                  <SelectItem value="MCWOG">MCWOG (Motorcycle Without Gear)</SelectItem>
                  <SelectItem value="TRANS">TRANS (Transport Vehicle)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Valid From</Label>
              <div className="relative mt-1">
                <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  className="pl-9"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Valid Until (Expiry)</Label>
              <div className="relative mt-1">
                <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="date"
                  value={form.validUntil}
                  onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                  required
                  className="pl-9"
                />
              </div>
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="mt-4 w-full bg-brand-gradient text-brand-foreground shadow-glow"
          >
            {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Confirm License & Continue <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </form>
      </div>
    </StepShell>
  );
}
