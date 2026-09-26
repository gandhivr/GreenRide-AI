import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Lock, ArrowRight, ShieldCheck, AlertCircle } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

export const Route = createFileRoute("/admin/login")({
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Admin authentication failed");
      }

      if (data.data?.user?.role !== "Admin") {
        throw new Error("This sign-in page requires an administrator account.");
      }
      if (!data.data?.accessToken) {
        throw new Error("The server did not return an authenticated session.");
      }
      if (data.data.accessToken) {
        localStorage.setItem("accessToken", data.data.accessToken);
        localStorage.setItem("userRole", data.data.user.role);
        if (data.data?.user) {
          localStorage.setItem("user", JSON.stringify(data.data.user));
        }
      }

      navigate({ to: "/admin/dashboard" });
    } catch (err: any) {
      setError(err.message || "Could not connect to backend server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepShell
      role="Admin"
      steps={["Sign in", "Dashboard"]}
      currentStep={0}
      title="Admin sign in"
      subtitle="Restricted access for campus operators and verified administrators."
      footer={<><Link to="/" className="text-primary hover:underline">Back to home</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Admin email</Label>
          <div className="relative mt-1.5">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input 
              type="email"
              className="pl-9" 
              placeholder="admin@greenride.ai" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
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
              placeholder="••••••••" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs text-muted-foreground flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" /> An active administrator account is required.
        </div>
        <Button type="submit" disabled={loading} className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow">
          {loading ? "Authenticating..." : "Continue"} <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </form>
    </StepShell>
  );
}

