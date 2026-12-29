import { createFileRoute, Link, useHydrated, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Mail, Lock, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { StatusFeedback, type FeedbackKind } from "@/components/student/StatusFeedback";
import { API_BASE_URL } from "@/lib/ride-api";
import { SlowServerNote } from "@/components/auth/SlowServerNote";

const STEPS = ["Sign in", "OTP verification", "Dashboard"];

export const Route = createFileRoute("/student/login")({
  component: StudentLogin,
});

function StudentLogin() {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const [email, setEmail] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("rememberedEmail:student") || "" : "",
  );
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback("loading");
    setMsg("Verifying your college credentials…");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Invalid email or password");
      }

      if (data.data?.mfaRequired || data.data?.mfaEnrollmentRequired) {
        navigate({ to: "/admin/login" });
        return;
      }

      const user = data.data?.user;
      const accessToken = data.data?.accessToken;

      if (accessToken) {
        localStorage.setItem("accessToken", accessToken);
        if (data.data?.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
        localStorage.setItem("userRole", user?.role || "Student");
        localStorage.setItem("userEmail", user?.email || email.trim());
        if (remember) localStorage.setItem("rememberedEmail:student", user?.email || email.trim());
        else localStorage.removeItem("rememberedEmail:student");
        if (user) {
          localStorage.setItem("user", JSON.stringify(user));
        }
      }

      setFeedback("success");
      setMsg("Signed in successfully!");

      setTimeout(() => {
        if (!user?.isVerified) {
          localStorage.setItem("student_email", user?.email || email.trim());
          navigate({ to: "/student/otp" });
        } else {
          navigate({ to: "/student/dashboard" });
        }
      }, 600);
    } catch (err: any) {
      setFeedback("error");
      setMsg(err.message || "Sign in failed. Please try again.");
    }
  }

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={0}
      title="Welcome back, student"
      subtitle="Sign in with your verified college email to continue."
      footer={
        <>
          New to GreenRide?{" "}
          <Link to="/register" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
          <span className="mt-1 block">
            Campus admin?{" "}
            <Link
              to="/admin/login"
              className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
            >
              Admin sign in
            </Link>
          </span>
        </>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        <StatusFeedback kind={feedback} title={msg} />
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">
            College email
          </Label>
          <div className="relative mt-1.5">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 pl-9 rounded-2xl"
              placeholder="you@ljku.edu.in"
              required
            />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Password
            </Label>
            <Link to="/student/forgot" className="text-xs text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 pl-9 pr-10 rounded-2xl"
              type={show ? "text" : "password"}
              placeholder="••••••••"
              required
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Toggle password visibility"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} /> Remember my
          email on this device
        </label>
        <SlowServerNote active={feedback === "loading"} />
        <motion.div whileTap={{ scale: 0.98 }}>
          <Button
            type="submit"
            disabled={feedback === "loading" || !hydrated}
            className="mt-1 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
          >
            {feedback === "loading" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Sign in <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </motion.div>
        {/* Google / Campus SSO buttons removed: they had no handler and no such sign-in exists. */}
      </form>
    </StepShell>
  );
}
