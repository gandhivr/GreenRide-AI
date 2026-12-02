import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Upload,
  FileCheck2,
  ArrowRight,
  ShieldCheck,
  X,
  Camera,
  Loader2,
  Sparkles,
  CheckCircle2,
  UserCheck,
  CreditCard,
  Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE_URL } from "@/lib/ride-api";

const STEPS = ["Sign in", "OTP verification", "Student ID", "Await approval", "Dashboard"];

export const Route = createFileRoute("/student/id-upload")({
  component: IdUpload,
});

type SideState = { file: File | null; name: string | null; progress: number };

function IdUpload() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [enrollmentNumber, setEnrollmentNumber] = useState("");
  const [front, setFront] = useState<SideState>({ file: null, name: null, progress: 0 });
  const [back, setBack] = useState<SideState>({ file: null, name: null, progress: 0 });
  const [submitting, setSubmitting] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<string>("");
  const [verificationResult, setVerificationResult] = useState<{
    score: number;
    verifiedByAI: boolean;
    masterData?: {
      studentName: string;
      enrollmentNumber: string;
      universityName: string;
      division?: string;
    };
  } | null>(null);

  useEffect(() => {
    const savedUserStr = localStorage.getItem("user");
    if (savedUserStr) {
      try {
        const u = JSON.parse(savedUserStr);
        if (u.fullName && !fullName) setFullName(u.fullName);
        if (u.enrollmentNumber && !enrollmentNumber) setEnrollmentNumber(u.enrollmentNumber);
      } catch (_e) {}
    }
  }, []);

  const canSubmit =
    front.progress === 100 && fullName.trim().length > 2 && enrollmentNumber.trim().length >= 5;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setOcrStatus("Cross-referencing with LJ University Master Database & running Tesseract OCR…");

    try {
      const token = localStorage.getItem("accessToken");
      const formData = new FormData();
      formData.append("fullName", fullName.trim());
      formData.append("enrollmentNumber", enrollmentNumber.trim());
      if (front.file) formData.append("front", front.file);
      if (back.file) formData.append("back", back.file);

      if (!token || !front.file) {
        throw new Error("Please sign in and choose a photo of the front of your student ID.");
      }
      const res = await fetch(`${API_BASE_URL}/verification/upload-id`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.data) {
        throw new Error(
          data?.message ||
            "We couldn't check your ID right now. Nothing was submitted — please try again.",
        );
      }
      // Only what the server decided is shown and stored: never an invented "verified" result.
      const { verifiedByAI, verificationScore, user, masterData } = data.data;
      setVerificationResult({ score: verificationScore, verifiedByAI, masterData });
      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
      }
      setOcrStatus(
        verifiedByAI
          ? "Matched to the student roster."
          : "Submitted. A reviewer will check your ID because it could not be matched automatically.",
      );
      setTimeout(() => navigate({ to: "/student/pending" }), 1500);
    } catch (e) {
      setVerificationResult(null);
      setOcrStatus(e instanceof Error ? e.message : "Upload failed. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={2}
      title="Student Verification"
      subtitle="Enter your official student details & upload your campus ID card for instant database verification."
      footer={
        <span className="flex items-center justify-center gap-2 text-xs">
          <ShieldCheck className="h-4 w-4 text-primary" /> Verified against LJ University Official
          Master Database
        </span>
      }
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label
            htmlFor="fullName"
            className="text-xs font-semibold text-foreground flex items-center gap-1.5"
          >
            <UserCheck className="h-3.5 w-3.5 text-primary" /> Student Full Name
          </Label>
          <Input
            id="fullName"
            placeholder="e.g. Harshit Jain or Shah Dhvan T Chiral"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="h-11 rounded-2xl border-border/60 bg-secondary/40 font-medium focus-visible:ring-primary"
          />
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="enrollment"
            className="text-xs font-semibold text-foreground flex items-center gap-1.5"
          >
            <CreditCard className="h-3.5 w-3.5 text-primary" /> Enrollment Number
          </Label>
          <Input
            id="enrollment"
            placeholder="e.g. 24004500210087 or 24004500210254"
            value={enrollmentNumber}
            onChange={(e) => setEnrollmentNumber(e.target.value)}
            className="h-11 rounded-2xl border-border/60 bg-secondary/40 font-medium focus-visible:ring-primary"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <DropZone label="ID Card Front (Mandatory)" side={front} onChange={setFront} />
        <DropZone label="ID Card Back (Optional)" side={back} onChange={setBack} />
      </div>

      <div className="mt-5 rounded-2xl border border-border/60 bg-secondary/40 p-4 text-xs text-muted-foreground">
        <div className="mb-2 font-semibold text-foreground flex items-center gap-1.5">
          <Building2 className="h-4 w-4 text-primary" /> LJ University Campus Database Check
        </div>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          <li>• Instant matching against 268+ student records</li>
          <li>• Auto-populates Division (Div A to E)</li>
          <li>• Photo, name and enrollment number cross-referenced</li>
          <li>• Auto-verified for High Confidence scores</li>
        </ul>
      </div>

      {ocrStatus && (
        <div className="mt-4 rounded-2xl border border-primary/30 bg-emerald-soft p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-semibold text-primary">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {ocrStatus}
            </span>
            {verificationResult && (
              <span className="flex items-center gap-1 font-bold text-primary">
                <Sparkles className="h-3.5 w-3.5" /> Score: {verificationResult.score}%{" "}
                {verificationResult.verifiedByAI ? "(AI Verified)" : ""}
              </span>
            )}
          </div>
          {verificationResult?.masterData && (
            <div className="mt-2 text-muted-foreground pt-2 border-t border-primary/20 grid grid-cols-2 gap-2">
              <div>
                <strong className="text-foreground">Matched DB Record:</strong>{" "}
                {verificationResult.masterData.studentName}
              </div>
              <div>
                <strong className="text-foreground">Enrollment:</strong>{" "}
                {verificationResult.masterData.enrollmentNumber}
              </div>
            </div>
          )}
        </div>
      )}

      <Button
        disabled={!canSubmit || submitting}
        onClick={handleSubmit}
        className="mt-6 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow font-semibold"
      >
        {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Verify & Submit to Database <ArrowRight className="ml-1 h-4 w-4" />
      </Button>
    </StepShell>
  );
}

function DropZone({
  label,
  side,
  onChange,
}: {
  label: string;
  side: SideState;
  onChange: (v: SideState) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);

  function handleFile(f: File) {
    onChange({ file: f, name: f.name, progress: 0 });
    let p = 0;
    const int = setInterval(() => {
      p += 15 + Math.random() * 20;
      if (p >= 100) {
        p = 100;
        clearInterval(int);
      }
      onChange({ file: f, name: f.name, progress: Math.round(p) });
    }, 100);
  }

  const done = side.progress === 100;

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) handleFile(f);
      }}
      onClick={() => ref.current?.click()}
      className={cn(
        "group relative flex min-h-[180px] cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-5 text-center transition-all",
        done
          ? "border-primary/40 bg-emerald-soft"
          : "border-border/60 bg-secondary/40 hover:border-primary/40 hover:bg-emerald-soft",
      )}
    >
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
        }}
      />
      <AnimatePresence mode="wait">
        {!side.name ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3"
          >
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold">{label}</div>
              <div className="text-xs text-muted-foreground">
                Drop, click, or{" "}
                <span className="inline-flex items-center gap-1 text-primary">
                  <Camera className="h-3 w-3" />
                  take a photo
                </span>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="filled"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full"
          >
            <div className="mx-auto grid h-10 w-10 place-items-center rounded-2xl bg-primary/15 text-primary">
              {done ? (
                <FileCheck2 className="h-5 w-5" />
              ) : (
                <Loader2 className="h-5 w-5 animate-spin" />
              )}
            </div>
            <div className="mt-2 flex items-center justify-center gap-2 text-sm font-semibold">
              {label} {done && <span className="text-primary">· uploaded</span>}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange({ file: null, name: null, progress: 0 });
                }}
                className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-1 truncate text-xs text-muted-foreground">{side.name}</div>
            <Progress value={side.progress} className="mt-3 h-1.5" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
