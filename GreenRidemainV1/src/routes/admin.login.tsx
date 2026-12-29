import { createFileRoute, useHydrated, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { StepShell } from "@/components/auth/StepShell";
import { FormAlert } from "@/components/a11y/LiveRegion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Mail,
  Lock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  Copy,
  Smartphone,
} from "lucide-react";
import { API_BASE_URL } from "@/lib/ride-api";

export const Route = createFileRoute("/admin/login")({
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [step, setStep] = useState<"credentials" | "mfa" | "replace" | "enrol">("credentials");
  const [enrolment, setEnrolment] = useState<{
    secret: string;
    otpauthUri: string;
    recoveryCodes: string[];
  } | null>(null);
  const [codesSaved, setCodesSaved] = useState(false);
  const [enrolCode, setEnrolCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Review #5: an admin with two-factor on replaces their own authenticator (new or lost phone, or a
  // key change) after signing in, proving a current code or another unused recovery code.
  const [replaceAfter, setReplaceAfter] = useState(false);
  const [recoveryLeft, setRecoveryLeft] = useState<number | null>(null);
  const [proofCode, setProofCode] = useState("");
  const [reEnrolling, setReEnrolling] = useState(false);

  /** S4: start two-factor setup for the signed-in admin; `proof` is needed when two-factor is already on. */
  const startEnrolment = async (token: string, proof?: string) => {
    const res = await fetch(`${API_BASE_URL}/admin/mfa/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      ...(proof ? { body: JSON.stringify({ code: proof }) } : {}),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.message || "Could not start two-factor setup");
    setEnrolment(data.data);
    setCodesSaved(false);
    setEnrolCode("");
    setReEnrolling(Boolean(proof));
    setStep("enrol");
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await startEnrolment(localStorage.getItem("accessToken") || "", proofCode.trim());
    } catch (err: any) {
      setError(err.message || "Could not start two-factor setup");
    } finally {
      setLoading(false);
    }
  };

  // Sent here by the app when the server says two-factor setup is required.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("enrol") !== "1") return;
    const token = localStorage.getItem("accessToken");
    if (!token) return;
    setLoading(true);
    startEnrolment(token)
      .catch((err: any) => setError(err.message || "Could not start two-factor setup"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnrolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("accessToken") || "";
      const res = await fetch(`${API_BASE_URL}/admin/mfa/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: enrolCode.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok)
        throw new Error(data?.message || "That code did not match. Try the newest code.");
      localStorage.setItem("accessToken", data.data.accessToken);
      if (data.data.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
      localStorage.setItem("userRole", data.data.user.role);
      localStorage.setItem("user", JSON.stringify(data.data.user));
      setEnrolment(null);
      navigate({ to: "/admin/dashboard" });
    } catch (err: any) {
      setError(err.message || "Two-factor setup failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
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

      if (data.data?.mfaRequired) {
        setMfaToken(data.data.mfaToken);
        setStep("mfa");
        return;
      }

      if (data.data?.user?.role !== "Admin") {
        throw new Error("This sign-in page requires an administrator account.");
      }
      if (!data.data?.accessToken) {
        throw new Error("The server did not return an authenticated session.");
      }

      localStorage.setItem("accessToken", data.data.accessToken);
      if (data.data.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
      localStorage.setItem("userRole", data.data.user.role);
      if (data.data?.user) {
        localStorage.setItem("user", JSON.stringify(data.data.user));
      }

      if (data.data?.mfaEnrollmentRequired) {
        await startEnrolment(data.data.accessToken);
        return;
      }

      navigate({ to: "/admin/dashboard" });
    } catch (err: any) {
      setError(err.message || "Could not connect to backend server");
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE_URL}/admin/mfa/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfaToken, code: mfaCode }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "MFA verification failed");
      }

      if (!data.data?.accessToken) {
        throw new Error("Authentication failed: No access token issued.");
      }

      localStorage.setItem("accessToken", data.data.accessToken);
      if (data.data.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
      localStorage.setItem("userRole", data.data.user.role);
      if (data.data?.user) {
        localStorage.setItem("user", JSON.stringify(data.data.user));
      }

      // Signed in with a recovery code (often: lost phone), or asked to replace the authenticator.
      if (replaceAfter || data.data.method === "recovery") {
        setRecoveryLeft(
          data.data.method === "recovery" ? (data.data.recoveryCodesLeft ?? null) : null,
        );
        setProofCode("");
        setStep("replace");
        return;
      }

      navigate({ to: "/admin/dashboard" });
    } catch (err: any) {
      setError(err.message || "MFA verification error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepShell
      role="Admin"
      steps={["Sign in", "MFA Verification", "Dashboard"]}
      currentStep={step === "credentials" ? 0 : 1}
      title={
        step === "credentials"
          ? "Admin sign in"
          : step === "enrol"
            ? "Set up two-factor sign-in"
            : step === "replace"
              ? "Set up a new authenticator"
              : "Two-Factor Verification"
      }
      subtitle={
        step === "credentials"
          ? "Restricted access for campus operators and verified administrators."
          : step === "enrol"
            ? "Administrators must use an authenticator app. This takes about a minute."
            : step === "replace"
              ? "For a new or lost phone. Confirm once more with the next 6-digit code your app shows (the one you just signed in with cannot be used again) or another unused recovery code."
              : "Enter the 6-digit code from your authenticator app, or one of your recovery codes (XXXXX-XXXXX)."
      }
      footer={
        <>
          <Link to="/" className="text-primary hover:underline">
            Back to home
          </Link>
        </>
      }
    >
      {step === "credentials" ? (
        <form onSubmit={handleCredentialsSubmit} className="space-y-4">
          {error && (
            <FormAlert className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </FormAlert>
          )}
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Admin email
            </Label>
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
            <ShieldCheck className="h-4 w-4 text-primary" /> An active administrator account is
            required.
          </div>
          <Button
            type="submit"
            disabled={loading || !hydrated}
            className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow"
          >
            {loading ? "Authenticating..." : "Continue"} <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </form>
      ) : step === "mfa" ? (
        <form onSubmit={handleMfaSubmit} className="space-y-4">
          {error && (
            <FormAlert className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </FormAlert>
          )}
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Authenticator Code / Recovery Code
            </Label>
            <div className="relative mt-1.5">
              <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                className="pl-9 font-mono tracking-widest uppercase text-center text-lg"
                placeholder="123456"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                maxLength={11}
                required
                autoFocus
              />
            </div>
          </div>
          <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs text-muted-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" /> Two-factor authentication is enforced
            server-side.
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={replaceAfter}
              onChange={(e) => setReplaceAfter(e.target.checked)}
            />
            Set up a new authenticator after signing in (new or lost phone)
          </label>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStep("credentials");
                setError("");
              }}
              className="w-1/3"
            >
              Back
            </Button>
            <Button
              type="submit"
              disabled={loading || !mfaCode.trim()}
              className="w-2/3 bg-brand-gradient text-brand-foreground shadow-glow"
            >
              {loading ? "Verifying..." : "Verify & Sign In"}{" "}
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </form>
      ) : step === "replace" ? (
        <form
          onSubmit={handleReplaceSubmit}
          className="space-y-4"
          aria-label="Set up a new authenticator"
        >
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {recoveryLeft !== null && (
            <p className="text-sm text-muted-foreground">
              You signed in with a recovery code. {recoveryLeft} recovery{" "}
              {recoveryLeft === 1 ? "code is" : "codes are"} left.
            </p>
          )}
          <div>
            <Label
              htmlFor="proof-code"
              className="text-xs uppercase tracking-wider text-muted-foreground"
            >
              Next 6-digit code or another unused recovery code
            </Label>
            <div className="relative mt-1.5">
              <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="proof-code"
                type="text"
                className="pl-9 font-mono tracking-widest uppercase text-center text-lg"
                placeholder="XXXXX-XXXXX"
                value={proofCode}
                onChange={(e) => setProofCode(e.target.value)}
                maxLength={11}
                autoComplete="off"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            When the new authenticator is on, your old one and your old recovery codes stop working,
            and your other devices are signed out.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="w-1/2"
              onClick={() => navigate({ to: "/admin/dashboard" })}
            >
              Continue to dashboard
            </Button>
            <Button
              type="submit"
              disabled={loading || !proofCode.trim()}
              className="w-1/2 bg-brand-gradient text-brand-foreground shadow-glow"
            >
              {loading ? "Checking..." : "Set up new authenticator"}
            </Button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleEnrolSubmit}
          className="space-y-4"
          aria-label="Set up two-factor sign-in"
        >
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {!enrolment ? (
            <p className="text-sm text-muted-foreground">
              {loading ? "Preparing your setup key..." : "Sign in again to set up two-factor."}
            </p>
          ) : (
            <>
              <section className="space-y-2 rounded-2xl border border-border/60 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Smartphone className="h-4 w-4 text-primary" /> 1. Add GreenRide to your
                  authenticator app
                </div>
                <p className="text-xs text-muted-foreground">
                  In Google Authenticator, Microsoft Authenticator or similar, choose "Enter a setup
                  key" and type this key (time-based):
                </p>
                <div className="flex items-center gap-2">
                  <code
                    data-testid="mfa-setup-key"
                    className="flex-1 break-all rounded-lg bg-secondary/60 px-2 py-1.5 font-mono text-sm tracking-wider"
                  >
                    {enrolment.secret.match(/.{1,4}/g)?.join(" ")}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Copy setup key"
                    onClick={() => void navigator.clipboard?.writeText(enrolment.secret)}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <a href={enrolment.otpauthUri} className="text-xs text-primary hover:underline">
                  On this phone? Open in authenticator app
                </a>
              </section>
              <section className="space-y-2 rounded-2xl border border-border/60 p-3">
                <div className="text-sm font-semibold">2. Save your recovery codes</div>
                <p className="text-xs text-muted-foreground">
                  Each code works once if you lose your phone. They are shown only now; keep them
                  somewhere safe (not on the same phone).
                </p>
                <ul
                  data-testid="mfa-recovery-codes"
                  className="grid grid-cols-2 gap-1 font-mono text-sm"
                >
                  {enrolment.recoveryCodes.map((c) => (
                    <li key={c} className="rounded bg-secondary/60 px-2 py-1 text-center">
                      {c}
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void navigator.clipboard?.writeText(enrolment.recoveryCodes.join("\n"))
                  }
                >
                  <Copy className="mr-1 h-4 w-4" /> Copy codes
                </Button>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={codesSaved}
                    onChange={(e) => setCodesSaved(e.target.checked)}
                  />
                  I have saved my recovery codes
                </label>
              </section>
              <div>
                <Label
                  htmlFor="enrol-code"
                  className="text-xs uppercase tracking-wider text-muted-foreground"
                >
                  3. Enter the 6-digit code the app shows
                </Label>
                <Input
                  id="enrol-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="mt-1.5 font-mono tracking-widest text-center text-lg"
                  placeholder="123456"
                  value={enrolCode}
                  onChange={(e) => setEnrolCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </div>
              {reEnrolling && (
                <p className="text-xs text-muted-foreground">
                  Your old authenticator keeps working until you turn this one on.
                </p>
              )}
              <Button
                type="submit"
                disabled={loading || !codesSaved || enrolCode.length !== 6}
                className="w-full bg-brand-gradient text-brand-foreground shadow-glow"
              >
                {loading ? "Checking..." : "Turn on two-factor"}{" "}
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </>
          )}
        </form>
      )}
    </StepShell>
  );
}
