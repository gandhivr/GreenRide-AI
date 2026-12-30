import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Upload,
  FileCheck2,
  ArrowRight,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Sparkles,
  Calendar,
  CheckCircle2,
} from "lucide-react";
import { NotSaved } from "@/components/driver/NotSaved";
import { authFetch } from "@/lib/auth-fetch";
import { stepAfter } from "@/lib/driver-verification";
import { API_BASE_URL, apiRequest } from "@/lib/ride-api";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { readUploadResponse, extractedText, UPLOAD_NOT_SENT } from "@/lib/upload-response";
import { useDocumentForm } from "@/lib/useDocumentForm";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

const START = {
  licenseName: "",
  drivingLicenseNumber: "",
  validFrom: "",
  validUntil: "",
  vehicleClass: "LMV",
};

export const Route = createFileRoute("/driver/license")({
  component: DriverLicensePage,
});

function DriverLicensePage() {
  const navigate = useNavigate();
  const [fileUploaded, setFileUploaded] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrFailed, setOcrFailed] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState("");

  const { form, setForm, details } = useDocumentForm("licence", START);

  const isExpired = form.validUntil ? new Date(form.validUntil) < new Date() : false;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setFileUploaded(true);
    setOcrLoading(true);
    setOcrFailed(false);
    setUploadError(null);

    try {
      const token = localStorage.getItem("accessToken");
      const formData = new FormData();
      formData.append("front", await shrinkPhoto(file));

      if (token) {
        const res = await authFetch(`${API_BASE_URL}/driver/verification/license`, {
          method: "POST",
          body: formData,
        });
        const outcome = await readUploadResponse(res);
        if (outcome.kind === "extracted") {
          const ext = outcome.extracted;
          setForm((prev) => ({
            ...prev,
            licenseName: extractedText(ext, "licenseName") || prev.licenseName,
            drivingLicenseNumber: extractedText(ext, "licenseNumber") || prev.drivingLicenseNumber,
            validUntil: extractedText(ext, "validUntil").split("T")[0] || prev.validUntil,
            vehicleClass: extractedText(ext, "vehicleClass") || prev.vehicleClass,
          }));
        } else if (outcome.kind === "unread") {
          setOcrFailed(true);
        } else {
          // Refused or not saved (e.g. a reviewer's decision, storage full): show the server's reason.
          setFileUploaded(false);
          setUploadError(outcome.message);
        }
      } else {
        // Not signed in (or no file): nothing was read. Never fill in someone else’s details.
        setOcrFailed(true);
      }
    } catch (_err) {
      setFileUploaded(false);
      setUploadError(UPLOAD_NOT_SENT);
    } finally {
      setOcrLoading(false);
      input.value = ""; // the same photo can be chosen again
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSaveError("");
    try {
      await apiRequest("/driver/verification/license/confirm", "POST", form);
      localStorage.setItem("driver_license", JSON.stringify(form));
      navigate({ to: stepAfter("/driver/license", details) });
    } catch (err) {
      // Stay on this step: moving on would hide that nothing was saved.
      setSaveError(err instanceof Error ? err.message : "Your details were not saved. Try again.");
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
        <label
          className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-6 text-center transition-all ${
            fileUploaded
              ? "border-emerald-500/50 bg-emerald-500/10"
              : "border-primary/40 bg-emerald-soft hover:border-primary"
          }`}
        >
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary">
            {ocrLoading ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : fileUploaded ? (
              <FileCheck2 className="h-6 w-6 text-emerald-500" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <div>
            <div className="text-sm font-semibold">
              {fileUploaded ? "Driving License Uploaded" : "Upload Driving License (Front/Back)"}
            </div>
            <div className="text-xs text-muted-foreground">
              {ocrLoading
                ? "Reading your photo…"
                : fileUploaded
                  ? "Check the details below"
                  : "JPG, PNG or WebP · Max 10MB"}
            </div>
          </div>
          <input
            type="file"
            accept="image/*"
            disabled={ocrLoading}
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>

        {/* OCR Status Messages */}
        {ocrLoading ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-primary/10 p-3.5 text-xs text-primary font-medium animate-pulse">
            <Sparkles className="h-4 w-4 shrink-0" /> Reading your photo. This can take a minute. Please keep this screen open.
          </div>
        ) : null}

        {uploadError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl bg-destructive/10 p-3.5 text-xs text-destructive"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Upload failed.</span>
              <p className="mt-0.5 text-[11px] opacity-90">{uploadError}</p>
            </div>
          </div>
        ) : null}

        {ocrFailed ? (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Unable to automatically read document.</span>
              <p className="mt-0.5 text-[11px] opacity-90">
                Please enter your driving license details manually below.
              </p>
            </div>
          </div>
        ) : null}

        {/* License Expiration Banner */}
        {isExpired ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-destructive/10 p-3.5 text-xs text-destructive font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            CRITICAL WARNING: License has expired! Drivers with expired licenses will not be
            verified.
          </div>
        ) : form.validUntil ? (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 p-3 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="h-4 w-4" /> License is currently active (Valid until{" "}
            {form.validUntil})
          </div>
        ) : null}

        {/* Form Fields */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Full Name (as on License)
            </Label>
            <Input
              value={form.licenseName}
              onChange={(e) => setForm({ ...form, licenseName: e.target.value })}
              placeholder="Name exactly as printed"
              required
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                License Number
              </Label>
              <Input
                value={form.drivingLicenseNumber}
                onChange={(e) =>
                  setForm({ ...form, drivingLicenseNumber: e.target.value.toUpperCase() })
                }
                placeholder="e.g. GJ01 2020 0012345"
                required
                className="mt-1 font-mono uppercase"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Vehicle Class
              </Label>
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
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Valid From
              </Label>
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
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Valid Until (Expiry)
              </Label>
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

          <NotSaved message={saveError} />
          <Button
            type="submit"
            disabled={submitting || ocrLoading}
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
