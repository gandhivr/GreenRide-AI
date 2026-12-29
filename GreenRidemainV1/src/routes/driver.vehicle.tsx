import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
  Car,
  Zap,
} from "lucide-react";
import { NotSaved } from "@/components/driver/NotSaved";
import { authFetch } from "@/lib/auth-fetch";
import { API_BASE_URL, apiRequest, ApiRequestError } from "@/lib/ride-api";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { readUploadResponse, extractedText, UPLOAD_NOT_SENT } from "@/lib/upload-response";
import { useDocumentForm } from "@/lib/useDocumentForm";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

const START = {
  ownerName: "",
  registrationNumber: "",
  company: "",
  model: "",
  vehicleType: "ev_car",
  fuelType: "electric",
  color: "",
  seatCapacity: "4",
};

export const Route = createFileRoute("/driver/vehicle")({
  component: DriverVehiclePage,
});

function DriverVehiclePage() {
  const navigate = useNavigate();
  const [fileUploaded, setFileUploaded] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrFailed, setOcrFailed] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState("");

  const { form, setForm, details } = useDocumentForm("vehicle", START);

  // An approved vehicle is locked on the server, so this step has nothing to save: go on to the review.
  const locked = details?.vehicle?.verificationStatus === "approved";
  useEffect(() => {
    if (locked) navigate({ to: "/driver/review", replace: true });
  }, [locked, navigate]);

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
        const res = await authFetch(`${API_BASE_URL}/driver/verification/rc`, {
          method: "POST",
          body: formData,
        });
        const outcome = await readUploadResponse(res);
        if (outcome.kind === "extracted") {
          const ext = outcome.extracted;
          setForm((prev) => ({
            ...prev,
            ownerName: extractedText(ext, "ownerName") || prev.ownerName,
            registrationNumber: extractedText(ext, "registrationNumber") || prev.registrationNumber,
            model: extractedText(ext, "vehicleModel") || prev.model,
            vehicleType: extractedText(ext, "vehicleType") || prev.vehicleType,
            fuelType: extractedText(ext, "fuelType") || prev.fuelType,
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
      await apiRequest("/driver/verification/rc/confirm", "POST", form);
      localStorage.setItem("driver_vehicle", JSON.stringify(form));
      navigate({ to: "/driver/review" });
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "VEHICLE_APPROVED_LOCKED") {
        navigate({ to: "/driver/review", replace: true });
        return;
      }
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
      currentStep={4}
      title="Upload Vehicle Registration (RC)"
      subtitle="Verify vehicle ownership & EV specifications for eco-friendly campus rides."
      footer={
        <span className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" /> Vehicle Registration & EV Priority
          Matching
        </span>
      }
    >
      <div className="space-y-5">
        {/* Upload Zone */}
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
              {fileUploaded ? "Vehicle RC Uploaded" : "Upload Vehicle RC Certificate"}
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
                Please enter your vehicle RC details manually below.
              </p>
            </div>
          </div>
        ) : null}

        {/* Form Fields */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                RC Owner Name
              </Label>
              <Input
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                placeholder="Name exactly as printed"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Registration Number
              </Label>
              <Input
                value={form.registrationNumber}
                onChange={(e) =>
                  setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })
                }
                placeholder="e.g. GJ01 AB 1234"
                required
                className="mt-1 font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Brand / Company
              </Label>
              <Input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Tata Motors"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Vehicle Model
              </Label>
              <Input
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="Nexon EV"
                required
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Vehicle Type
              </Label>
              <Select
                value={form.vehicleType}
                onValueChange={(val) => setForm({ ...form, vehicleType: val })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ev_car">Electric Car (EV Car)</SelectItem>
                  <SelectItem value="ev_scooter">Electric Scooter (EV Bike)</SelectItem>
                  <SelectItem value="four_wheeler">4-Wheeler (Car)</SelectItem>
                  <SelectItem value="two_wheeler">2-Wheeler (Bike/Scooter)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Fuel Type
              </Label>
              <Select
                value={form.fuelType}
                onValueChange={(val) => setForm({ ...form, fuelType: val })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select fuel" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="electric">Electric (EV)</SelectItem>
                  <SelectItem value="petrol">Petrol</SelectItem>
                  <SelectItem value="cng">CNG</SelectItem>
                  <SelectItem value="diesel">Diesel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Vehicle Color
              </Label>
              <Input
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder="Electric Blue"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Seat Capacity
              </Label>
              <Input
                type="number"
                min="1"
                max="8"
                value={form.seatCapacity}
                onChange={(e) => setForm({ ...form, seatCapacity: e.target.value })}
                required
                className="mt-1"
              />
            </div>
          </div>

          <NotSaved message={saveError} />
          <Button
            type="submit"
            disabled={submitting || ocrLoading}
            className="mt-4 w-full bg-brand-gradient text-brand-foreground shadow-glow"
          >
            {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Confirm RC & Review <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </form>
      </div>
    </StepShell>
  );
}
