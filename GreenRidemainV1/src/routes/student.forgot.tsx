import { createFileRoute, Link, useHydrated } from "@tanstack/react-router";
import { useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowRight, Loader2, CheckCircle2, KeyRound } from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

export const Route = createFileRoute("/student/forgot")({
  component: ForgotPassword,
});

/** Unauthenticated POST to the auth API; returns the server's message or throws it. */
async function postAuth(path: string, body: Record<string, string>): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Unable to connect. Check your internet connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const fieldError = data?.errors?.[0]?.message;
    throw new Error(fieldError || data?.message || "Something went wrong. Please try again.");
  }
  return data?.message || "";
}

/**
 * Real password reset (used by every sign-in page): request a 6-digit code by email, then set a
 * new password with it. The first step answers the same way whether or not the account exists.
 */
function ForgotPassword() {
  const hydrated = useHydrated();
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await postAuth("/auth/forgot-password", { email: email.trim() });
      setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send a code.");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from the email.");
    if (password.length < 6) return setError("Choose a new password of at least 6 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      await postAuth("/auth/reset-password", { email: email.trim(), otp: code, newPassword: password });
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepShell
      role="Student"
      steps={["Email", "Code & new password", "Sign in"]}
      currentStep={step === "email" ? 0 : step === "code" ? 1 : 2}
      title="Reset your password"
      subtitle="We'll email a 6-digit code to your college account."
      footer={
        <Link to="/student/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {error && (
        <p role="alert" className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {step === "email" && (
        <form className="space-y-4" onSubmit={requestCode}>
          <div>
            <Label htmlFor="reset-email" className="text-xs uppercase tracking-wider text-muted-foreground">
              College email
            </Label>
            <div className="relative mt-1.5">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 pl-9 rounded-2xl"
                placeholder="you@ljku.edu.in"
                required
              />
            </div>
          </div>
          <Button type="submit" disabled={busy || !hydrated} className="h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow">
            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Send code <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </form>
      )}

      {step === "code" && (
        <form className="space-y-4" onSubmit={resetPassword}>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            If an account exists for <span className="font-semibold text-foreground">{email}</span>, a 6-digit code is on its
            way. It expires in 10 minutes.
          </p>
          <div>
            <Label htmlFor="reset-code" className="text-xs uppercase tracking-wider text-muted-foreground">
              6-digit code
            </Label>
            <div className="relative mt-1.5">
              <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="reset-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-11 pl-9 rounded-2xl font-mono tracking-widest"
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="reset-password" className="text-xs uppercase tracking-wider text-muted-foreground">
              New password
            </Label>
            <Input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 h-11 rounded-2xl"
              minLength={6}
              required
            />
          </div>
          <div>
            <Label htmlFor="reset-confirm" className="text-xs uppercase tracking-wider text-muted-foreground">
              Confirm new password
            </Label>
            <Input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1.5 h-11 rounded-2xl"
              minLength={6}
              required
            />
          </div>
          <Button type="submit" disabled={busy} className="h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow">
            {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            Set new password
          </Button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-primary hover:underline" onClick={() => setStep("email")}>
              Use another email
            </button>
            <button
              type="button"
              className="text-primary hover:underline disabled:opacity-50"
              disabled={busy}
              onClick={(e) => void requestCode(e as unknown as React.FormEvent)}
            >
              Send a new code
            </button>
          </div>
        </form>
      )}

      {step === "done" && (
        <div role="status" className="rounded-3xl border border-primary/30 bg-emerald-soft p-6 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-bold">Password changed</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with your new password. Any other device that was signed in has been signed out.
          </p>
          <div className="mt-4 flex justify-center">
            <Link to="/login">
              <Button className="bg-brand-gradient text-brand-foreground">Go to sign in</Button>
            </Link>
          </div>
        </div>
      )}
    </StepShell>
  );
}
