import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Mail,
  User,
  Phone,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Leaf,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  Sparkles,
  Car,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { API_BASE_URL } from "@/lib/ride-api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/register")({
  component: RegisterPage,
});

function calculatePasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;

  const levels = [
    { score: 0, label: "Too short", color: "bg-muted text-muted-foreground" },
    { score: 1, label: "Weak", color: "bg-destructive text-destructive" },
    { score: 2, label: "Fair", color: "bg-warning text-warning" },
    { score: 3, label: "Good", color: "bg-primary/70 text-primary" },
    { score: 4, label: "Strong", color: "bg-primary text-primary" },
  ];

  return levels[score];
}

function RegisterPage() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const strength = useMemo(() => calculatePasswordStrength(password), [password]);

  // Real-time domain detection for campus partners (per adjustment #3: Recognized Campus Email Domain)
  const isRecognizedCampusDomain = useMemo(() => {
    const lower = email.trim().toLowerCase();
    // Matches the server rule (ALLOWED_EMAIL_DOMAINS, default ljku.edu.in incl. subdomains such as
    // mail.ljku.edu.in). Any other college domain is rejected at sign-up, so it is not "recognized".
    return lower.endsWith("@ljku.edu.in") || lower.endsWith(".ljku.edu.in");
  }, [email]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const cleanEmail = email.trim().toLowerCase();
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

    if (!firstName.trim() || !lastName.trim()) {
      setErrorMessage("Please enter both your first and last name.");
      return;
    }

    if (!cleanEmail) {
      setErrorMessage("Please enter your college email address.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }

    if (!agreeTerms) {
      setErrorMessage("Please agree to the Terms of Service and Privacy Policy to continue.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/auth/register/student`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email: cleanEmail,
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.message && data.message.includes("already exists")) {
          throw new Error("An account already exists with this email. Please sign in instead.");
        }
        throw new Error(data.message || "Registration failed. Please check your information and try again.");
      }

      // Save email for OTP verification step
      localStorage.setItem("student_email", cleanEmail);
      localStorage.setItem("userEmail", cleanEmail);
      localStorage.setItem("pending_student_name", fullName);

      setSuccessMessage("Account registered! A 6-digit verification code has been sent to your email.");

      setTimeout(() => {
        navigate({ to: "/student/otp" });
      }, 700);
    } catch (err: any) {
      setErrorMessage(err.message || "Could not connect to registration server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.1fr_1fr]">
      {/* Left Branding Hero Section */}
      <div className="relative hidden overflow-hidden lg:flex flex-col justify-between p-12 bg-card border-r border-border/60">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-hero opacity-80" />
        <div className="pointer-events-none absolute -left-20 top-20 -z-10 h-96 w-96 rounded-full bg-primary/20 blur-[130px]" />
        <div className="pointer-events-none absolute -right-20 bottom-10 -z-10 h-96 w-96 rounded-full bg-info/20 blur-[130px]" />

        {/* Top Header */}
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
              <Leaf className="h-6 w-6" />
            </div>
            <span className="text-xl font-black tracking-tight">
              GreenRide<span className="text-primary">.AI</span>
            </span>
          </Link>
        </div>

        {/* Center Onboarding Steps Overview */}
        <div className="my-auto max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-emerald-soft px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm">
            <Sparkles className="h-4 w-4" /> Fast & Seamless Campus Onboarding
          </div>
          <h2 className="text-4xl font-black tracking-tight leading-[1.15]">
            Join your campus mobility community today.
          </h2>
          <p className="text-base text-muted-foreground leading-relaxed">
            Create your account in under a minute. Verify with a quick email code and enjoy automatic passenger access with zero waiting queues.
          </p>

          {/* Progress Path */}
          <div className="space-y-3 rounded-3xl border border-border/80 bg-background/60 p-5 backdrop-blur-md shadow-elegant">
            <div className="flex items-center gap-3">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
                1
              </div>
              <div className="text-xs">
                <div className="font-semibold text-foreground">Create Account</div>
                <div className="text-muted-foreground text-[11px]">Enter your college details and secure password</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary text-xs font-bold text-muted-foreground">
                2
              </div>
              <div className="text-xs">
                <div className="font-semibold text-foreground">Verify Email OTP</div>
                <div className="text-muted-foreground text-[11px]">Instant 6-digit confirmation sent to your inbox</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary text-xs font-bold text-muted-foreground">
                3
              </div>
              <div className="text-xs">
                <div className="font-semibold text-foreground">Passenger Dashboard ACTIVE</div>
                <div className="text-muted-foreground text-[11px]">Search, book, and share eco-rides right away</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Verified student carpooling & electric mobility network.</span>
          <Link to="/" className="hover:text-foreground transition-colors">
            ← Back to Home
          </Link>
        </div>
      </div>

      {/* Right Registration Form Section */}
      <div className="flex flex-col justify-center px-6 pt-[calc(1.5rem+var(--sat,3.25rem))] pb-[calc(3rem+var(--sab,3.75rem))] sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          {/* Mobile Top Brand */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white">
                <Leaf className="h-5 w-5" />
              </div>
              <span className="text-lg font-bold">GreenRide.AI</span>
            </Link>
            <Link to="/" className="-mr-1 inline-flex min-h-11 items-center px-2 text-xs font-medium text-muted-foreground hover:text-foreground">
              Home
            </Link>
          </div>

          {/* Form Header */}
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-emerald-soft px-3 py-0.5 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" /> New Account Registration
            </div>
            <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              Create Your GreenRide Account
            </h1>
            <p className="text-sm text-muted-foreground">
              Join your campus mobility community. Enter your details to get started.
            </p>
          </div>

          {/* Alerts */}
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{errorMessage}</div>
            </motion.div>
          )}

          {successMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </motion.div>
          )}

          {/* Registration Form */}
          <form onSubmit={handleRegister} className="mt-6 space-y-4">
            {/* Name Fields */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="first-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  First Name
                </Label>
                <div className="relative mt-1.5">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="first-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Aarav"
                    className="h-11 pl-10 rounded-2xl text-sm"
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="last-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Last Name
                </Label>
                <Input
                  id="last-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="e.g. Patel"
                  className="mt-1.5 h-11 rounded-2xl text-sm"
                  required
                />
              </div>
            </div>

            {/* Email Field with Recognized Campus Domain Tag */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <Label htmlFor="reg-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  College Email
                </Label>
                {isRecognizedCampusDomain && (
                  <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary text-[10px] py-0 px-2">
                    <CheckCircle2 className="mr-1 h-3 w-3 inline" /> Recognized Campus Email Domain
                  </Badge>
                )}
              </div>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@ljku.edu.in"
                  className="h-11 pl-10 rounded-2xl text-sm"
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            {/* Phone (Optional) */}
            <div>
              <Label htmlFor="reg-phone" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Phone Number <span className="text-muted-foreground/60 font-normal">(optional)</span>
              </Label>
              <div className="relative mt-1.5">
                <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="h-11 pl-10 rounded-2xl text-sm"
                  autoComplete="tel"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <Label htmlFor="reg-password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Password
              </Label>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="h-11 pl-10 pr-10 rounded-2xl text-sm"
                  required
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {/* Password Strength Indicator */}
              {password.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="flex h-1.5 w-full gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={cn(
                          "h-full flex-1 rounded-full transition-all duration-300",
                          step <= strength.score ? strength.color : "bg-secondary"
                        )}
                      />
                    ))}
                  </div>
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>Strength: <strong className="font-semibold text-foreground">{strength.label}</strong></span>
                    <span>{password.length < 6 ? "Need 6+ chars" : "Good"}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Terms Agreement Checkbox */}
            <div className="pt-1">
              <label className="flex min-h-11 items-start gap-2.5 py-2 text-xs text-muted-foreground cursor-pointer select-none">
                <Checkbox
                  checked={agreeTerms}
                  onCheckedChange={(checked) => setAgreeTerms(Boolean(checked))}
                  className="mt-0.5"
                  required
                />
                <span className="leading-normal">
                  I agree to the <span className="text-primary hover:underline">Terms of Service</span> and{" "}
                  <span className="text-primary hover:underline">Privacy Policy</span>. I confirm I am a student or affiliated with the campus.
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={loading || !agreeTerms}
              className="mt-2 h-12 w-full rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow transition-all hover:opacity-95"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Account & Sending Code…
                </>
              ) : (
                <>
                  Create Account & Verify <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          {/* Clear Link to Sign In */}
          <div className="mt-6 rounded-2xl border border-border/80 bg-secondary/30 p-3.5 text-center">
            <p className="text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link
                to="/login"
                className="font-bold text-primary hover:underline inline-flex min-h-11 items-center gap-1"
              >
                Sign In <ArrowRight className="h-3 w-3 inline" />
              </Link>
            </p>
          </div>

          {/* Become a Driver Upgrade Notice */}
          <div className="mt-4 rounded-2xl border border-primary/20 bg-emerald-soft/40 p-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Car className="h-4 w-4 text-primary shrink-0" />
              <span>Want to offer rides as a driver?</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed">
              Register your passenger account first. You can upgrade to a driver anytime from your dashboard with your Student ID, Driving License, and Vehicle RC.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
