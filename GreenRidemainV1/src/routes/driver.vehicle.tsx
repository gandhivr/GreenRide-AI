import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload, FileCheck2, ArrowRight, ShieldCheck, Loader2, AlertTriangle, Sparkles, Car, Zap } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

const STEPS = ["Create account", "OTP", "Student ID", "License", "Vehicle RC", "Review", "Status"];

export const Route = createFileRoute("/driver/vehicle")({
  component: DriverVehiclePage,
});

function DriverVehiclePage() {
  const navigate = useNavigate();
  const [fileUploaded, setFileUploaded] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrFailed, setOcrFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    ownerName: "",
    registrationNumber: "",
    company: "",
    model: "",
    vehicleType: "ev_car",
    fuelType: "electric",
    color: "",
    seatCapacity: "4",
  });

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
        const res = await fetch(`${API_BASE_URL}/driver/verification/rc`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
        const data = await res.json();
        if (data.data?.extracted) {
          const ext = data.data.extracted;
          setForm((prev) => ({
            ...prev,
            ownerName: ext.ownerName || prev.ownerName,
            registrationNumber: ext.registrationNumber || prev.registrationNumber,
            model: ext.vehicleModel || prev.model,
            vehicleType: ext.vehicleType || prev.vehicleType,
            fuelType: ext.fuelType || prev.fuelType,
          }));
        } else {
          setOcrFailed(true);
        }
      } else {
        setTimeout(() => {
          setForm({
            ownerName: "Harshit Jain",
            registrationNumber: "GJ01EV9857",
            company: "Tata Motors",
            model: "Nexon EV",
            vehicleType: "ev_car",
            fuelType: "electric",
            color: "Electric Blue",
            seatCapacity: "4",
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
        await fetch(`${API_BASE_URL}/driver/verification/rc/confirm`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(form),
        });
      }
      localStorage.setItem("driver_vehicle", JSON.stringify(form));
      navigate({ to: "/driver/review" as any });
    } catch (_err) {
      navigate({ to: "/driver/review" as any });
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
          <ShieldCheck className="h-4 w-4 text-primary" /> Vehicle Registration & EV Priority Matching
        </span>
      }
    >
      <div className="space-y-5">
        {/* Upload Zone */}
        <label className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-6 text-center transition-all ${
          fileUploaded ? "border-emerald-500/50 bg-emerald-500/10" : "border-primary/40 bg-emerald-soft hover:border-primary"
        }`}>
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary">
            {ocrLoading ? <Loader2 className="h-6 w-6 animate-spin text-primary" /> : fileUploaded ? <FileCheck2 className="h-6 w-6 text-emerald-500" /> : <Upload className="h-6 w-6" />}
          </div>
          <div>
            <div className="text-sm font-semibold">{fileUploaded ? "Vehicle RC Uploaded" : "Upload Vehicle RC Certificate"}</div>
            <div className="text-xs text-muted-foreground">{fileUploaded ? "OCR extraction complete" : "JPG, PNG or PDF · Max 10MB"}</div>
          </div>
          <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
        </label>

        {/* OCR Status Messages */}
        {ocrLoading ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-primary/10 p-3.5 text-xs text-primary font-medium animate-pulse">
            <Sparkles className="h-4 w-4" /> AI OCR engine parsing RC registration number, owner name & vehicle model...
          </div>
        ) : null}

        {ocrFailed ? (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Unable to automatically read document.</span>
              <p className="mt-0.5 text-[11px] opacity-90">Please enter your vehicle RC details manually below.</p>
            </div>
          </div>
        ) : null}

        {/* Form Fields */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">RC Owner Name</Label>
              <Input
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                placeholder="Harshit Jain"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Registration Number</Label>
              <Input
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })}
                placeholder="GJ01EV9857"
                required
                className="mt-1 font-mono uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Brand / Company</Label>
              <Input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Tata Motors"
                required
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Vehicle Model</Label>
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
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Vehicle Type</Label>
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
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Fuel Type</Label>
              <Select
                value={form.fuelType}
                onValueChange={(val) => setForm({ ...form, fuelType: val })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select fuel" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="electric">⚡ Electric (EV)</SelectItem>
                  <SelectItem value="petrol">Petrol</SelectItem>
                  <SelectItem value="cng">CNG</SelectItem>
                  <SelectItem value="diesel">Diesel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Vehicle Color</Label>
              <Input
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder="Electric Blue"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Seat Capacity</Label>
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

          <Button
            type="submit"
            disabled={submitting}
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
