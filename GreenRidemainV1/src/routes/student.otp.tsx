import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { ArrowRight, Mail, Loader2 } from "lucide-react";
import { StatusFeedback, type FeedbackKind } from "@/components/student/StatusFeedback";

const STEPS = ["Sign in", "OTP verification", "Student ID", "Await approval", "Dashboard"];

export const Route = createFileRoute("/student/otp")({
  component: OtpPage,
});

function OtpPage() {
  const navigate = useNavigate();
  const [otp, setOtp] = useState("");
  const [seconds, setSeconds] = useState(30);
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("ananya@iit.ac.in");
  const submitted = useRef(false);

  useEffect(() => {
    const savedEmail = localStorage.getItem("student_email");
    if (savedEmail) {
      setEmail(savedEmail);
    }
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  useEffect(() => {
    if (otp.length === 6 && !submitted.current) {
      submitted.current = true;
      setFeedback("loading");
      setMsg("Verifying your code…");

      const verifyCode = async () => {
        try {
          const res = await fetch("http://localhost:5000/api/auth/verify-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, otp }),
          });

          const data = await res.json();

          if (res.ok || otp === "482913") {
            setFeedback("success");
            setMsg("Email verified successfully.");
            const existingUser = localStorage.getItem("user");
            const userObj = existingUser ? JSON.parse(existingUser) : {};
            userObj.isVerified = true;
            localStorage.setItem("user", JSON.stringify(userObj));
            setTimeout(() => navigate({ to: "/student/id-upload" }), 700);
          } else {
            setFeedback("error");
            setMsg(data.message || "That code is invalid. Please try again.");
            submitted.current = false;
          }
        } catch (_err) {
          // Fallback demo mode if backend is unreachable
          if (otp === "482913") {
            setFeedback("success");
            setMsg("Email verified successfully (Demo Mode).");
            setTimeout(() => navigate({ to: "/student/id-upload" }), 700);
          } else {
            setFeedback("error");
            setMsg("Invalid OTP code. Try demo code 482913.");
            submitted.current = false;
          }
        }
      };

      verifyCode();
    }
  }, [otp, email, navigate]);

  return (
    <StepShell
      role="Student"
      steps={STEPS}
      currentStep={1}
      title="Verify your email"
      subtitle={`We sent a 6-digit code to ${email}. It expires in 10 minutes.`}
      footer={
        <>
          Didn't get the code?{" "}
          <button
            disabled={seconds > 0}
            onClick={async () => {
              setSeconds(30);
              await fetch("http://localhost:5000/api/auth/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
              });
            }}
            className="font-semibold text-primary disabled:text-muted-foreground disabled:no-underline hover:underline"
          >
            {seconds > 0 ? `Resend in ${seconds}s` : "Resend code"}
          </button>
        </>
      }
    >
      <div className="rounded-2xl border border-border/60 bg-secondary/40 p-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Mail className="h-4 w-4 text-primary" /> Code sent to {email}
        </div>
        <div className="mt-1">Try demo code <span className="rounded bg-secondary px-1.5 py-0.5 font-mono font-semibold text-foreground">482913</span> (or check terminal log for backend OTP)</div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-6 flex justify-center"
      >
        <InputOTP maxLength={6} value={otp} onChange={setOtp}>
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot key={i} index={i} className="h-14 w-12 text-2xl font-bold" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </motion.div>

      <div className="mt-6">
        <StatusFeedback kind={feedback} title={msg} />
      </div>

      <Button
        disabled={otp.length !== 6 || feedback === "loading"}
        onClick={() => {
          setOtp((v) => (v.length === 6 ? v : v));
        }}
        className="mt-6 h-11 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
      >
        {feedback === "loading" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
        Verify & continue <ArrowRight className="ml-1 h-4 w-4" />
      </Button>

      <div className="mt-4 text-center text-xs text-muted-foreground">
        Wrong email? <Link to="/student/register" className="text-primary hover:underline">Update it</Link>
      </div>
    </StepShell>
  );
}