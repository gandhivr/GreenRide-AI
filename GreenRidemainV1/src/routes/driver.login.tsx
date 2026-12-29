import { createFileRoute, Link, useHydrated, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { FormAlert } from "@/components/a11y/LiveRegion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Lock, ArrowRight, AlertCircle, Loader2 } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";
import { SlowServerNote } from "@/components/auth/SlowServerNote";

const STEPS = ["Sign in", "Vehicle", "License", "Await approval", "Dashboard"];

export const Route = createFileRoute("/driver/login")({
  component: DriverLoginPage,
});

function DriverLoginPage() {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const [email, setEmail] = useState(() =>
    typeof window !== "undefined" ? localStorage.getItem("rememberedEmail:driver") || "" : "",
  );
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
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
        localStorage.setItem("userRole", user?.role || "Driver");
        localStorage.setItem("userEmail", user?.email || email);
        localStorage.setItem("rememberedEmail:driver", user?.email || email);
        if (user) {
          localStorage.setItem("user", JSON.stringify(user));
        }
      }

      if (!user?.isVerified) {
        navigate({ to: "/driver/otp" });
      } else {
        const statusRes = await fetch(`${API_BASE_URL}/driver/verification/status`, {
          credentials: "include",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!statusRes.ok) {
          navigate({ to: "/driver/pending" });
          return;
        }
        const statusData = await statusRes.json();
        const driverStatus = statusData.data?.verificationStatus;
        if (driverStatus === "VERIFIED") navigate({ to: "/driver/dashboard" });
        else if (!user?.studentIdUploaded && driverStatus === "PENDING_DOCUMENTS")
          navigate({ to: "/driver/student-id" });
        else navigate({ to: "/driver/pending" });
      }
    } catch (err: any) {
      setError(err.message || "Sign in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={0}
      title="Driver sign in"
      subtitle="Access your ride offerings, requests, and active trips."
      footer={
        <>
          New driver?{" "}
          <Link to="/driver/register" className="font-semibold text-primary hover:underline">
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
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <FormAlert className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </FormAlert>
        )}
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">
            College email
          </Label>
          <div className="relative mt-1.5">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="email"
              className="pl-9 rounded-2xl"
              placeholder="you@ljku.edu.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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
              className="pl-9 rounded-2xl"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>
        <SlowServerNote active={loading} />
        <Button
          type="submit"
          disabled={loading || !hydrated}
          className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow"
        >
          {loading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Sign in <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </form>
    </StepShell>
  );
}
