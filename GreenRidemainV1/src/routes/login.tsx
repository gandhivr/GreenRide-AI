import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Leaf,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Car,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { API_BASE_URL } from "@/lib/ride-api";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      setErrorMessage("Please enter both your college email and password.");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("Invalid email or password. Please check your credentials.");
        } else if (res.status === 403) {
          throw new Error(
            data.message || "Account access is restricted. Please contact campus support.",
          );
        } else {
          throw new Error(data.message || "Sign in failed. Please try again.");
        }
      }

      const user = data.data?.user;
      const accessToken = data.data?.accessToken;

      if (accessToken) {
        localStorage.setItem("accessToken", accessToken);
        if (data.data?.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
        localStorage.setItem("userRole", user?.role || "Student");
        localStorage.setItem("userEmail", user?.email || cleanEmail);
        if (user) {
          localStorage.setItem("user", JSON.stringify(user));
        }
      }

      setSuccessMessage("Signed in successfully! Redirecting…");

      setTimeout(() => {
        if (!user?.isVerified) {
          localStorage.setItem("student_email", user?.email || cleanEmail);
          navigate({ to: "/student/otp" });
        } else if (user.role === "Admin") {
          navigate({ to: "/admin/dashboard" });
        } else if (user.role === "Driver") {
          navigate({ to: "/driver/dashboard" });
        } else {
          navigate({ to: "/student/dashboard" });
        }
      }, 500);
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          "Could not connect to authentication server. Please verify backend is running.",
      );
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

        {/* Center Campus Testimonial */}
        <div className="my-auto max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-emerald-soft px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm">
            <ShieldCheck className="h-4 w-4" /> Verified Campus Mobility Network
          </div>
          <h2 className="text-4xl font-black tracking-tight leading-[1.15]">
            Safe, eco-friendly rides for students and staff.
          </h2>
          <p className="text-base text-muted-foreground leading-relaxed">
            Connect with campus peers, share electric rides, cut transport emissions, and earn Green
            Points every semester.
          </p>

          <div className="rounded-3xl border border-border/80 bg-background/60 p-5 backdrop-blur-md shadow-elegant space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary uppercase tracking-wider">
              <Car className="h-4 w-4" /> Real-time Campus Fleet
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-2xl bg-secondary/50 p-2.5">
                <div className="font-bold text-foreground text-sm">260+</div>
                <div className="text-[11px] text-muted-foreground">LJ Students</div>
              </div>
              <div className="rounded-2xl bg-secondary/50 p-2.5">
                <div className="font-bold text-foreground text-sm">100%</div>
                <div className="text-[11px] text-muted-foreground">ID Verified</div>
              </div>
              <div className="rounded-2xl bg-secondary/50 p-2.5">
                <div className="font-bold text-foreground text-sm">0 kg</div>
                <div className="text-[11px] text-muted-foreground">Solo Carbon</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>&copy; {new Date().getFullYear()} GreenRide AI. Built for Smart Campuses.</span>
          <Link to="/" className="hover:text-foreground transition-colors">
            ← Back to Home
          </Link>
        </div>
      </div>

      {/* Right Sign In Form Section */}
      <div className="flex flex-col justify-center px-6 pt-[calc(1.5rem+var(--sat,3.25rem))] pb-[calc(3rem+var(--sab,3.75rem))] sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          {/* Mobile Top Brand */}
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link to="/" className="flex items-center gap-2">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white">
                <Leaf className="h-5 w-5" />
              </div>
              <span className="text-lg font-bold">GreenRide.AI</span>
            </Link>
            <Link
              to="/"
              className="-mr-1 inline-flex min-h-11 items-center px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Home
            </Link>
          </div>

          {/* Form Header */}
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-emerald-soft px-3 py-0.5 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" /> Sign In
            </div>
            <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              Welcome Back
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in to GreenRide with your college credentials to access campus rides.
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

          {/* Form */}
          <form onSubmit={handleSignIn} className="mt-8 space-y-5">
            <div>
              <Label
                htmlFor="signin-email"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                College Email
              </Label>
              <div className="relative mt-1.5">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signin-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@ljku.edu.in"
                  className="h-12 pl-10 rounded-2xl text-sm"
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="signin-password"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </Label>
                <Link
                  to="/student/forgot"
                  className="-my-2 inline-flex min-h-9 items-center py-2 text-xs font-medium text-primary hover:underline"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="signin-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your account password"
                  className="h-12 pl-10 pr-10 rounded-2xl text-sm"
                  required
                  autoComplete="current-password"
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
            </div>

            <div className="flex items-center justify-between">
              <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <Checkbox
                  checked={remember}
                  onCheckedChange={(checked) => setRemember(Boolean(checked))}
                />
                <span>Remember me on this device</span>
              </label>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="h-12 w-full rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow transition-all hover:opacity-95"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Verifying credentials…
                </>
              ) : (
                <>
                  Sign In <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          {/* New to GreenRide Callout */}
          <div className="mt-8 rounded-2xl border border-border/80 bg-secondary/30 p-4 text-center">
            <p className="text-xs text-muted-foreground">
              New to GreenRide?{" "}
              <Link
                to="/register"
                className="font-bold text-primary hover:underline inline-flex min-h-11 items-center gap-1"
              >
                Create an Account <ArrowRight className="h-3 w-3 inline" />
              </Link>
            </p>
          </div>

          {/* Campus Admin Portal Link */}
          <div className="mt-6 text-center text-xs text-muted-foreground">
            GreenRide staff (admin)?{" "}
            <Link
              to="/admin/login"
              className="inline-block whitespace-nowrap py-2 font-semibold text-foreground hover:underline"
            >
              Access Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
