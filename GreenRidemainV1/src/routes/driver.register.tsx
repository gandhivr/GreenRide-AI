import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, User, GraduationCap, Lock, ArrowRight, Loader2 } from "lucide-react";

const STEPS = ["Create account", "OTP verification", "Vehicle", "License", "Await approval", "Dashboard"];

export const Route = createFileRoute("/driver/register")({
  component: DriverRegisterPage,
});

function DriverRegisterPage() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState("Aditi");
  const [lastName, setLastName] = useState("Sharma");
  const [email, setEmail] = useState("aditi@iit.ac.in");
  const [password, setPassword] = useState("DriverPassword123!");
  const [college, setCollege] = useState("MIT Manipal");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      // 1. Register driver in Backend
      const res = await fetch("http://localhost:5000/api/auth/register/driver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: `${firstName} ${lastName}`.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.message || "Registration failed. An account with this email may already exist.");
        setLoading(false);
        return;
      }

      // 2. Trigger OTP Generation in Backend
      await fetch("http://localhost:5000/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      localStorage.setItem("driver_email", email.trim());
      localStorage.setItem("userEmail", email.trim());
      localStorage.setItem("userRole", "Driver");
      if (data.data?.accessToken) {
        localStorage.setItem("accessToken", data.data.accessToken);
      }
      if (data.data?.user) {
        localStorage.setItem("user", JSON.stringify(data.data.user));
      }

      navigate({ to: "/driver/otp" });
    } catch (err: any) {
      setErrorMsg(err.message || "Could not connect to backend server (http://localhost:5000)");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={0}
      title="Become a GreenRide driver"
      subtitle="Verified students can offer rides across campus and earn Green Points."
      footer={<>Already a driver? <Link to="/driver/login" className="font-semibold text-primary hover:underline">Sign in</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {errorMsg}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">First name</Label>
            <div className="relative mt-1.5">
              <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Aditi"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Last name</Label>
            <Input
              placeholder="Sharma"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">College email</Label>
          <div className="relative mt-1.5">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="aditi@iit.ac.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">College</Label>
          <div className="relative mt-1.5">
            <GraduationCap className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="MIT Manipal"
              value={college}
              onChange={(e) => setCollege(e.target.value)}
            />
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Password</Label>
          <div className="relative mt-1.5">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              type="password"
              placeholder="Strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>
        <Button type="submit" disabled={loading} className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow">
          {loading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
          Register & Send OTP <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </form>
    </StepShell>
  );
}
