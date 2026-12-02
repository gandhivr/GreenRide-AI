import {LiveSettings} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { fadeUp, stagger } from "@/components/student/motion";
import { Moon, Sun, ShieldCheck, Bell, Globe, Trash2 } from "lucide-react";

const LANGS = ["English", "हिन्दी", "தமிழ்", "ಕನ್ನಡ", "मराठी"];

import { toast } from "sonner";

export const Route = createFileRoute("/driver/_app/settings")({
  component: Settings,
});

function Settings() {
  const [dark, setDark] = useState(false);
  const [lang, setLang] = useState("English");
  const [user, setUser] = useState<{ fullName?: string; email?: string; phone?: string } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    dark ? root.classList.add("dark") : root.classList.remove("dark");
  }, [dark]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("user");
      if (stored) setUser(JSON.parse(stored));
    } catch {}
  }, []);

  const handleSave = () => {
    toast.success("Driver settings updated", {
      description: "Preferences and notification channels have been saved.",
    });
  };

  return (
    <SectionPage title="Driver settings" subtitle="Preferences, safety, notifications, and account.">
      <motion.div variants={stagger()} initial="hidden" animate="show" className="space-y-6">
        <motion.div variants={fadeUp} className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Account & Identity</div>
              <Button size="sm" onClick={handleSave} className="bg-brand-gradient text-brand-foreground shadow-glow text-xs">
                Save
              </Button>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="Display name" placeholder={user?.fullName || "Verified Campus Driver"} />
              <Field label="Phone / SMS" placeholder={user?.phone || "+91 98••• 21"} />
              <Field label="Emergency contact" placeholder="Name and phone of someone you trust" />
              <Field label="Campus Affiliation" placeholder="LJ University Host Driver" />
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold flex items-center gap-2">{dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />} Appearance</div>
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
              <div>
                <div className="text-sm font-semibold">Dark mode</div>
                <div className="text-xs text-muted-foreground">Reduce glare while driving at night</div>
              </div>
              <Switch checked={dark} onCheckedChange={setDark} />
            </div>
            <div className="mt-4">
              <div className="text-sm font-semibold flex items-center gap-2"><Globe className="h-4 w-4" /> Language</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLang(l)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-all ${lang === l ? "border-primary bg-emerald-soft text-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> Privacy & safety</div>
            <div className="mt-4 space-y-3">
              {[
                ["Share live location with passengers", true],
                ["Auto SOS if off-route > 800m", true],
                ["Hide profile photo in listings", false],
                ["Only accept verified students", true],
              ].map(([l, v]) => (
                <Row key={l as string} label={l as string} defaultChecked={v as boolean} />
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold flex items-center gap-2"><Bell className="h-4 w-4 text-primary" /> Notifications</div>
            <div className="mt-4 space-y-3">
              {[
                ["New booking requests", true],
                ["Passenger messages", true],
                ["Weekly earnings summary", true],
                ["Campus announcements", true],
                ["Marketing emails", false],
              ].map(([l, v]) => (
                <Row key={l as string} label={l as string} defaultChecked={v as boolean} />
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="rounded-3xl border border-destructive/30 bg-destructive/5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-destructive">Danger zone</div>
              <div className="text-xs text-muted-foreground">Permanently delete your driver account and all associated rides.</div>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10">
                  <Trash2 className="mr-1 h-4 w-4" /> Delete account
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Delete your driver account?</DialogTitle>
                  <DialogDescription>This will permanently remove your vehicles, ride history, and earnings data. This action cannot be undone.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline">Cancel</Button>
                  <Button variant="destructive">Yes, delete permanently</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="flex justify-end gap-2">
          <Button variant="outline">Cancel</Button>
          <Button className="bg-brand-gradient text-brand-foreground shadow-glow">Save changes</Button>
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}

function Field({ label, placeholder }: { label: string; placeholder: string }) {
  return (
    <div>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      <Input className="mt-1.5 h-11 rounded-2xl" placeholder={placeholder} />
    </div>
  );
}

function Row({ label, defaultChecked }: { label: string; defaultChecked: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
      <div className="text-sm">{label}</div>
      <Switch defaultChecked={defaultChecked} />
    </div>
  );
}