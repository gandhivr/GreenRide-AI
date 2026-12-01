import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, Mail, Clock, ShieldCheck, Sparkles, CheckCircle2 } from "lucide-react";

const STEPS = ["Sign in", "OTP verification", "Student ID", "Await approval", "Dashboard"];

const CHECKS = [
  { label: "College email verified", done: true },
  { label: "Student ID uploaded", done: true },
  { label: "AI cross-check with college DB", done: true },
  { label: "Human operator review", done: false, current: true },
  { label: "Account activation", done: false },
];

export const Route = createFileRoute("/student/pending")({
  component: Pending,
});

function Pending() {
  const [progress, setProgress] = useState(62);
  useEffect(() => {
    const t = setInterval(() => setProgress((p) => (p < 92 ? p + Math.random() * 3 : p)), 900);
    return () => clearInterval(t);
  }, []);

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={3}
      title="Verification in progress"
      subtitle="Our AI and campus operators are cross-checking your ID with your university database."
      footer={
        <span className="flex items-center justify-center gap-2 text-xs">
          <Mail className="h-4 w-4 text-primary" /> We'll email you the moment you're approved
        </span>
      }
    >
      <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-emerald-soft p-6">
        <motion.div
          aria-hidden
          initial={{ x: "-40%" }}
          animate={{ x: "140%" }}
          transition={{ repeat: Infinity, duration: 2.8, ease: "linear" }}
          className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
        />
        <div className="relative flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div>
            <div className="text-sm font-semibold">Reviewing your submission</div>
            <div className="text-xs text-muted-foreground">Usually takes 2–5 minutes during campus hours</div>
          </div>
          <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" /> AI + human review
          </span>
        </div>
        <Progress value={progress} className="relative mt-4 h-2" />
        <div className="relative mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>Step 4 of 5 · Human operator review</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" /> ~{Math.max(1, Math.round((100 - progress) / 15))} min remaining
          </span>
        </div>
      </div>

      <div className="mt-6 grid gap-3 text-sm">
        {CHECKS.map((c, i) => (
          <motion.div
            key={c.label}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.06 }}
            className="flex items-center justify-between rounded-2xl border border-border/60 bg-card/70 p-3"
          >
            <span className="flex items-center gap-2">
              {c.done ? (
                <CheckCircle2 className="h-4 w-4 text-primary" />
              ) : c.current ? (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              )}
              {c.label}
            </span>
            <span className={c.done ? "text-primary" : c.current ? "text-primary" : "text-muted-foreground"}>
              {c.done ? "Complete" : c.current ? "In review" : "Pending"}
            </span>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs text-muted-foreground">
        <span>Need help? Contact the GreenRide team at LJ (support is not available 24/7).</span>
        <Button variant="outline" size="sm">Contact support</Button>
      </div>

      <Link to="/student/dashboard">
        <Button className="mt-6 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow">
          Preview dashboard (demo)
        </Button>
      </Link>
    </StepShell>
  );
}