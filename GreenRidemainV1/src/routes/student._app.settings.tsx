import { LiveSettings } from "@/components/role/LiveDataPages";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Moon,
  Sun,
  Lock,
  Trash2,
  ShieldCheck,
  Globe,
  Bell,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { StatusFeedback, type FeedbackKind } from "@/components/student/StatusFeedback";
import { fadeUp, stagger } from "@/components/student/motion";

import { toast } from "sonner";

export const Route = createFileRoute("/student/_app/settings")({
  component: Settings,
});

function Settings() {
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState<{ fullName?: string; email?: string; phone?: string } | null>(
    null,
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("user");
      if (stored) setUser(JSON.parse(stored));
    } catch {}
  }, []);

  const handleSave = () => {
    toast.success("Preferences saved", {
      description: "Your display and security preferences have been updated.",
    });
  };

  return (
    <SectionPage title="Settings" subtitle="Preferences, privacy, safety and notifications.">
      <motion.div
        variants={stagger(0.06)}
        initial="hidden"
        animate="show"
        className="grid gap-6 lg:grid-cols-3"
      >
        {/* Appearance */}
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
        >
          <div className="text-sm font-semibold">Appearance</div>
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
            <div className="flex items-center gap-2 text-sm">
              {dark ? (
                <Moon className="h-4 w-4 text-primary" />
              ) : (
                <Sun className="h-4 w-4 text-warning" />
              )}
              Dark mode
            </div>
            <Switch checked={dark} onCheckedChange={setDark} />
          </div>
          <div className="mt-3">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Language
            </Label>
            <Select defaultValue="en">
              <SelectTrigger className="mt-1.5 h-11 rounded-2xl">
                <Globe className="mr-2 h-3.5 w-3.5" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="hi">हिंदी (Hindi)</SelectItem>
                <SelectItem value="ta">தமிழ் (Tamil)</SelectItem>
                <SelectItem value="kn">ಕನ್ನಡ (Kannada)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </motion.div>

        {/* Account */}
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2"
        >
          <div className="text-sm font-semibold">Account</div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {[
              ["Display name", user?.fullName || "Student Commuter"],
              ["Email", user?.email || "—"],
              // No pre-filled number: LJ has not confirmed a campus safety line (review #29).
              ["Emergency contact", "", "Name and phone of someone you trust"],
              ["Home hostel / Landmark", "LJ Campus — Main Gate"],
            ].map(([l, v, placeholder]) => (
              <div key={l}>
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  {l}
                </Label>
                <Input
                  className="mt-1.5 h-11 rounded-2xl"
                  defaultValue={v}
                  placeholder={placeholder}
                />
              </div>
            ))}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline">Reset</Button>
            <Button
              onClick={handleSave}
              className="bg-brand-gradient text-brand-foreground shadow-glow"
            >
              Save changes
            </Button>
          </div>
        </motion.div>

        {/* Privacy & Safety */}
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> Privacy & Safety
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[
              ["Share live ride with contacts", true],
              ["Auto SOS if off-route", true],
              ["Women drivers only", false],
              ["Helmet required", true],
              ["Show me on leaderboard", true],
              ["Allow anonymous ratings", false],
            ].map(([l, v]) => (
              <div
                key={l as string}
                className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3"
              >
                <div className="text-sm">{l as string}</div>
                <Switch defaultChecked={v as boolean} />
              </div>
            ))}
          </div>
        </motion.div>

        {/* Change password */}
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant"
        >
          <ChangePassword />
        </motion.div>

        {/* Notifications */}
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-4 w-4 text-primary" /> Notifications
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              "Ride confirmations",
              "Driver arriving",
              "Weekly green report",
              "Leaderboard changes",
              "Campus announcements",
              "Marketing",
            ].map((n) => (
              <div
                key={n}
                className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3"
              >
                <div className="text-sm">{n}</div>
                <Switch defaultChecked={n !== "Marketing"} />
              </div>
            ))}
          </div>
        </motion.div>

        {/* Danger zone */}
        <motion.div
          variants={fadeUp}
          className="rounded-3xl border border-destructive/30 bg-destructive/5 p-6 shadow-elegant lg:col-span-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
            <Trash2 className="h-4 w-4" /> Danger zone
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-card p-4">
            <div>
              <div className="text-sm font-semibold">Delete account</div>
              <div className="text-xs text-muted-foreground">
                Permanently delete your GreenRide account, ride history, and green points. This
                cannot be undone.
              </div>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive">Delete account</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your GreenRide account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently remove your profile, ride history, achievements, and green
                    points. Your CO₂ savings will be anonymized. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep account</AlertDialogCancel>
                  <AlertDialogAction className="bg-destructive text-destructive-foreground">
                    Yes, delete forever
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}

function ChangePassword() {
  const [show, setShow] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const [msg, setMsg] = useState("");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [conf, setConf] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== conf) {
      setFeedback("error");
      setMsg("New passwords don't match.");
      return;
    }
    setFeedback("loading");
    setMsg("Updating your password…");
    setTimeout(() => {
      setFeedback("success");
      setMsg("Password updated. You're all set!");
      setCur("");
      setNext("");
      setConf("");
    }, 900);
  }

  return (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Lock className="h-4 w-4 text-primary" /> Change password
      </div>
      <form className="mt-4 space-y-3" onSubmit={submit}>
        <StatusFeedback kind={feedback} title={msg} />
        <PwField label="Current password" value={cur} onChange={setCur} show={show} />
        <PwField label="New password" value={next} onChange={setNext} show={show} />
        <PwField label="Confirm new password" value={conf} onChange={setConf} show={show} />
        <button
          type="button"
          onClick={() => setShow(!show)}
          className="flex items-center gap-1 text-xs text-primary hover:underline"
        >
          {show ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}{" "}
          {show ? "Hide" : "Show"} passwords
        </button>
        <Button
          type="submit"
          disabled={feedback === "loading" || !cur || !next}
          className="mt-2 w-full rounded-2xl bg-brand-gradient text-brand-foreground shadow-glow"
        >
          {feedback === "loading" ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : feedback === "success" ? (
            <CheckCircle2 className="mr-1 h-4 w-4" />
          ) : null}
          Update password
        </Button>
      </form>
    </>
  );
}

function PwField({
  label,
  value,
  onChange,
  show,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
}) {
  return (
    <div>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        type={show ? "text" : "password"}
        className="mt-1.5 h-11 rounded-2xl"
        placeholder="••••••••"
      />
    </div>
  );
}
