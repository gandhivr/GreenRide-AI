import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ArrowRight, Mail, Loader2 } from "lucide-react";
import { StatusFeedback, type FeedbackKind } from "@/components/student/StatusFeedback";
import { API_BASE_URL } from "@/lib/ride-api";
import { RESEND_WAIT_SECONDS } from "@/lib/otp";

const STEPS = ["Create account", "OTP verification", "Vehicle", "License & Approval", "Dashboard"];

export const Route = createFileRoute("/driver/otp")({
  component: DriverOtpPage,
});

function DriverOtpPage() {
  const navigate = useNavigate();
  const [otp, setOtp] = useState("");
  const [seconds, setSeconds] = useState(RESEND_WAIT_SECONDS);
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const [msg, setMsg] = useState("");
  const [resendStatus, setResendStatus] = useState("");
  const [email, setEmail] = useState("");
  const submitted = useRef(false);

  useEffect(() => {
    const savedEmail = localStorage.getItem("driver_email") || localStorage.getItem("student_email") || localStorage.getItem("userEmail");
    if (savedEmail) {
      setEmail(savedEmail);
    }
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  async function verifyCode(codeToVerify: string) {
    if (!codeToVerify || codeToVerify.length !== 6) return;
    if (submitted.current) return; // a check is running or has succeeded
    submitted.current = true;
    setFeedback("loading");
    setMsg("Verifying driver contact code…");

    try {
      const res = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: codeToVerify }),
      });

      const data = await res.json();

      if (res.ok) {
        setFeedback("success");
        setMsg("Driver email verified successfully.");
        const userObj = data.data?.user || {};
        const accessToken = data.data?.accessToken;
        if (accessToken) {
          localStorage.setItem("accessToken", accessToken);
          if (data.data?.refreshToken) localStorage.setItem("refreshToken", data.data.refreshToken);
        }
        localStorage.setItem("userRole", userObj.role || "Driver");
        localStorage.setItem("userEmail", userObj.email || email);
        localStorage.setItem("user", JSON.stringify(userObj));
        setTimeout(() => navigate({ to: "/driver/student-id" }), 700);
      } else {
        setFeedback("error");
        setMsg(data.message || "That code is invalid. Please try again.");
        submitted.current = false;
      }
    } catch (_err) {
      setFeedback("error");
      setMsg("Could not verify the code. Please try again.");
      submitted.current = false;
    }
  }

  return (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={1}
      title="Verify your contact details"
      subtitle={`We sent a 6-digit code to ${email || "your email"}. It expires in 10 minutes.`}
      footer={
        <div className="space-y-2">
          {resendStatus && <div className="text-xs font-medium text-primary">{resendStatus}</div>}
          <div>
            Didn't get the code?{" "}
            <button
              type="button"
              disabled={seconds > 0}
              onClick={async () => {
                if (seconds > 0 || submitted.current) return;
                setSeconds(RESEND_WAIT_SECONDS);
                setResendStatus("Sending a fresh verification code…");
                try {
                  const res = await fetch(`${API_BASE_URL}/auth/resend-otp`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email }),
                  });
                  const data = await res.json();
                  setResendStatus(
                    res.ok
                      ? "A new 6-digit verification code has been sent to your email."
                      : data.message || "Failed to resend code. Please try again.",
                  );
                } catch {
                  setResendStatus("Could not connect to server. Please try again.");
                }
              }}
              className="font-semibold text-primary disabled:text-muted-foreground disabled:no-underline hover:underline"
            >
              {seconds > 0 ? `Resend in ${seconds}s` : "Resend code"}
            </button>
          </div>
        </div>
      }
    >
      <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Mail className="h-4 w-4 text-primary" /> Code sent to {email || "your email"}
        </div>
        <div className="mt-1">Email verification activates passenger access; driver checks follow separately.</div>
        <div className="mt-1.5">If you started signing up before, use the password from your first attempt — or use Forgot password after verifying.</div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-4 flex justify-center"
      >
        <InputOTP
          maxLength={6}
          value={otp}
          onChange={setOtp}
          onComplete={(code: string) => {
            if (!submitted.current) void verifyCode(code);
          }}
        >
          <InputOTPGroup>
            {[0, 1, 2, 3, 4].map((i) => (
              <InputOTPSlot key={i} index={i} className="h-12 w-10 sm:w-11 text-xl font-bold" />
            ))}
            <InputOTPSlot index={5} className="h-12 w-10 sm:w-11 text-xl font-bold" />
          </InputOTPGroup>
        </InputOTP>
      </motion.div>

      <div className="mt-4">
        <StatusFeedback kind={feedback} title={msg} />
      </div>

      <Button
        disabled={otp.length !== 6 || feedback === "loading"}
        onClick={() => {
          void verifyCode(otp);
        }}
        className="mt-4 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
      >
        {feedback === "loading" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
        Verify & continue <ArrowRight className="ml-1 h-4 w-4" />
      </Button>

      <div className="mt-4 text-center text-xs text-muted-foreground">
        Wrong email? <Link to="/driver/register" className="text-primary hover:underline">Update it</Link>
      </div>
    </StepShell>
  );
}
