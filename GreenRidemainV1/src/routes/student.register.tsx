import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { FormAlert } from "@/components/a11y/LiveRegion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Mail, User, GraduationCap, ArrowRight, Lock, Eye, EyeOff, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE_URL } from "@/lib/ride-api";
import { SlowServerNote } from "@/components/auth/SlowServerNote";

const STEPS = ["Create account", "OTP verification", "Dashboard"];

export const Route = createFileRoute("/student/register")({
  component: RegisterStudent,
});

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  const map = [
    { label: "Too weak", color: "bg-destructive" },
    { label: "Weak", color: "bg-destructive/70" },
    { label: "Fair", color: "bg-warning" },
    { label: "Good", color: "bg-primary/70" },
    { label: "Strong", color: "bg-primary" },
  ];
  return { score: s, ...map[s] };
}

function RegisterStudent() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [college, setCollege] = useState("LJ University");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const strength = useMemo(() => passwordStrength(pw), [pw]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      // 1. Register student in Backend (automatically dispatches OTP to email)
      const res = await fetch(`${API_BASE_URL}/auth/register/student`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: `${firstName} ${lastName}`.trim(),
          email: email.trim(),
          password: pw,
          phone: phone.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(
          data.message || "Registration failed. An account with this email may already exist.",
        );
        setLoading(false);
        return;
      }

      localStorage.setItem("student_email", email.trim().toLowerCase());
      localStorage.setItem("userEmail", email.trim().toLowerCase());
      localStorage.setItem("userRole", "Student");
      localStorage.setItem("pending_student_name", `${firstName} ${lastName}`.trim());
      localStorage.setItem("pending_student_email", email.trim().toLowerCase());
      localStorage.setItem("pending_student_college", college || "LJ University");

      navigate({ to: "/student/otp" });
    } catch (err: any) {
      setErrorMsg(err.message || "Could not connect to backend server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={0}
      title="Create your student account"
      subtitle="Verify your email to activate passenger access. This takes under a minute."
      footer={
        <>
          Already registered?{" "}
          <Link to="/student/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        {errorMsg && (
          <FormAlert className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {errorMsg}
          </FormAlert>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              First name
            </Label>
            <div className="relative mt-1.5">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-11 pl-9 rounded-2xl"
                placeholder="First Name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Last name
            </Label>
            <Input
              className="mt-1.5 h-11 rounded-2xl"
              placeholder="Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">
            College email
          </Label>
          <div className="relative mt-1.5">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="email"
              autoComplete="email"
              className="h-11 pl-9 rounded-2xl"
              placeholder="you@ljku.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Phone</Label>
            <div className="relative mt-1.5">
              <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="tel"
                autoComplete="tel"
                className="h-11 pl-9 rounded-2xl"
                placeholder="+91 98••• 21"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              College
            </Label>
            <div className="relative mt-1.5">
              <GraduationCap className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-11 pl-9 rounded-2xl"
                placeholder="College Name"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
              />
            </div>
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Password</Label>
          <div className="relative mt-1.5">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className="h-11 pl-9 pr-10 rounded-2xl"
              type={show ? "text" : "password"}
              placeholder="Create a strong password"
              autoComplete="new-password"
              minLength={6}
              required
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {[0, 1, 2, 3].map((i) => (
                <motion.span
                  key={i}
                  animate={{ opacity: i < strength.score ? 1 : 0.25 }}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    i < strength.score ? strength.color : "bg-secondary",
                  )}
                />
              ))}
            </div>
            <span className="w-16 text-right text-xs text-muted-foreground">{strength.label}</span>
          </div>
        </div>
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <Checkbox checked={agree} onCheckedChange={(v) => setAgree(!!v)} className="mt-0.5" />
          <span>
            I agree to the <a className="text-primary hover:underline">Terms</a> and the{" "}
            <a className="text-primary hover:underline">Privacy Policy</a>. I confirm I am a
            currently-enrolled student.
          </span>
        </label>
        <SlowServerNote active={loading} />
        <Button
          type="submit"
          disabled={!agree || loading}
          className="mt-1 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
        >
          {loading ? "Sending..." : "Send OTP"} <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
        {/* Google / Campus SSO buttons removed: they had no handler and no such sign-up exists. */}
      </form>
    </StepShell>
  );
}
