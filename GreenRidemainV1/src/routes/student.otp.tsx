import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ArrowRight, Mail, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { StatusFeedback, type FeedbackKind } from "@/components/student/StatusFeedback";
import { API_BASE_URL } from "@/lib/ride-api";
import { RESEND_WAIT_SECONDS } from "@/lib/otp";

const STEPS = ["Create account", "Verify Email OTP", "Dashboard Ready"];

export const Route = createFileRoute("/student/otp")({
  component: OtpPage,
});

function OtpPage() {
  const navigate = useNavigate();
  const [otp, setOtp] = useState("");
  const [seconds, setSeconds] = useState(RESEND_WAIT_SECONDS);
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const [msg, setMsg] = useState("");
  const [resendStatus, setResendStatus] = useState("");
  const [email, setEmail] = useState("");
  const submitted = useRef(false);

  useEffect(() => {
    const savedEmail = localStorage.getItem("student_email") || localStorage.getItem("userEmail");
    if (savedEmail) {
      setEmail(savedEmail);
    }
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  async function handleResend() {
    if (seconds > 0 || submitted.current) return;
    setSeconds(RESEND_WAIT_SECONDS);
    setResendStatus("Sending fresh verification code…");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok) {
        setResendStatus("A new 6-digit verification code has been sent to your email.");
      } else {
        setResendStatus(data.message || "Failed to resend code. Please try again.");
      }
    } catch (_e) {
      setResendStatus("Could not connect to server. Please try again.");
    }
  }

  async function verifyCode(codeToVerify: string) {
    if (!codeToVerify || codeToVerify.length !== 6) return;
    if (submitted.current) return; // a check is running or has succeeded
    submitted.current = true;
    setFeedback("loading");
    setMsg("Verifying 6-digit confirmation code…");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: codeToVerify }),
      });

      const data = await res.json();

      if (res.ok) {
        setFeedback("success");
        setMsg("Email verified successfully! Your passenger account is now ACTIVE.");

        const userObj = data.data?.user || {};
        const accessToken = data.data?.accessToken;

        if (accessToken) {
          localStorage.setItem("accessToken", accessToken);
          if (data.data?.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
        }
        localStorage.setItem("userRole", userObj.role || "Student");
        localStorage.setItem("userEmail", userObj.email || email);
        localStorage.setItem("user", JSON.stringify(userObj));

        setTimeout(() => {
          if (userObj.role === "Driver") {
            navigate({ to: "/driver/dashboard" });
          } else {
            navigate({ to: "/student/dashboard" });
          }
        }, 700);
      } else {
        setFeedback("error");
        setMsg(data.message || "The OTP you entered is incorrect. Please try again.");
        submitted.current = false;
      }
    } catch (_err) {
      setFeedback("error");
      setMsg("Could not verify code. Please check your connection and try again.");
      submitted.current = false;
    }
  }

  useEffect(() => {
    if (otp.length === 6 && !submitted.current) {
      verifyCode(otp);
    }
  }, [otp]);

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={1}
      title="Verify your email"
      subtitle={`We sent a 6-digit verification code to ${email || "your email"}. It expires in 10 minutes.`}
      footer={
        <div className="space-y-2">
          {resendStatus && (
            <div className="text-xs text-primary font-medium">{resendStatus}</div>
          )}
          <div>
            Didn't receive the email?{" "}
            <button
              type="button"
              disabled={seconds > 0}
              onClick={handleResend}
              className="font-semibold text-primary disabled:text-muted-foreground disabled:no-underline hover:underline cursor-pointer"
            >
              {seconds > 0 ? `Resend code in ${seconds}s` : "Resend code"}
            </button>
          </div>
        </div>
      }
    >
      <div className="rounded-2xl border border-border/60 bg-secondary/40 p-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-semibold text-foreground text-sm">
          <Mail className="h-4 w-4 text-primary" /> Confirmation Code Sent
        </div>
        <div className="mt-1">
          Check your inbox at{" "}
          <span className="font-mono font-medium text-foreground">{email || "your email"}</span> and
          enter the 6-digit code below.
        </div>
        <div className="mt-2">
          If you started signing up before, use the password from your first attempt — or use Forgot password after verifying.
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-6 flex justify-center"
      >
        <InputOTP maxLength={6} value={otp} onChange={setOtp} autoFocus>
          <InputOTPGroup className="gap-1.5 sm:gap-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot
                key={i}
                index={i}
                className="h-12 w-9 min-[380px]:w-10 sm:h-14 sm:w-12 text-2xl font-bold rounded-2xl border border-border/80 shadow-sm"
              />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </motion.div>

      <div className="mt-6">
        <StatusFeedback kind={feedback} title={msg} />
      </div>

      <Button
        disabled={otp.length !== 6 || feedback === "loading"}
        onClick={() => verifyCode(otp)}
        className="mt-6 h-12 w-full rounded-2xl bg-brand-gradient text-brand-foreground font-semibold shadow-glow"
      >
        {feedback === "loading" ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying…
          </>
        ) : (
          <>
            Verify & Activate Account <ArrowRight className="ml-2 h-4 w-4" />
          </>
        )}
      </Button>

      <div className="mt-4 text-center text-xs text-muted-foreground">
        Entered the wrong email?{" "}
        <Link to="/register" className="font-semibold text-primary hover:underline">
          Update registration details
        </Link>
      </div>
    </StepShell>
  );
}
