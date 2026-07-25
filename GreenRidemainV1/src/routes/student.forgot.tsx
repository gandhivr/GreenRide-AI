import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export const Route = createFileRoute("/student/forgot")({
  component: ForgotPassword,
});

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "sent">("idle");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("loading");
    setTimeout(() => setState("sent"), 900);
  }

  return (
    <StepShell
      role="Student"
      steps={["Recover", "Check inbox", "Reset password", "Sign in"]}
      currentStep={state === "sent" ? 1 : 0}
      title="Reset your password"
      subtitle="We'll email a secure reset link to your college account."
      footer={<Link to="/student/login" className="text-primary hover:underline">Back to sign in</Link>}
    >
      <AnimatePresence mode="wait">
        {state !== "sent" ? (
          <motion.form
            key="form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-4"
            onSubmit={submit}
          >
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">College email</Label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 pl-9 rounded-2xl"
                  placeholder="you@college.edu"
                  required
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={state === "loading"}
              className="h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
            >
              {state === "loading" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              Send reset link <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </motion.form>
        ) : (
          <motion.div
            key="sent"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-3xl border border-primary/30 bg-emerald-soft p-6 text-center"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 14 }}
              className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow"
            >
              <CheckCircle2 className="h-7 w-7" />
            </motion.div>
            <h3 className="mt-4 text-lg font-bold">Check your inbox</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              We sent a reset link to <span className="font-semibold text-foreground">{email || "your college email"}</span>. The link expires in 15 minutes.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button variant="outline" onClick={() => setState("idle")}>Try another email</Button>
              <Link to="/student/login">
                <Button className="bg-brand-gradient text-brand-foreground">Back to sign in</Button>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </StepShell>
  );
}