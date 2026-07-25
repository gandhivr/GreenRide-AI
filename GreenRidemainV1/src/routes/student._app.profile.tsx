import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ShieldCheck, Leaf, Trophy, Star, Award, Download, Sparkles, Zap, Users, Car } from "lucide-react";
import { fadeUp, stagger } from "@/components/student/motion";

export const Route = createFileRoute("/student/_app/profile")({
  component: Profile,
});

const BADGES = [
  { name: "Eco Streak", desc: "5 green rides in a row", icon: Leaf, unlocked: true },
  { name: "Early Adopter", desc: "Joined the first cohort", icon: Sparkles, unlocked: true },
  { name: "100 rides", desc: "Completed 100 rides", icon: Car, unlocked: true },
  { name: "Green Champion", desc: "50 kg CO₂ saved", icon: Award, unlocked: true },
  { name: "5★ Passenger", desc: "10 straight 5★ ratings", icon: Star, unlocked: true },
  { name: "Night Owl", desc: "20 late-night rides", icon: Zap, unlocked: false },
  { name: "Community Hero", desc: "Refer 10 friends", icon: Users, unlocked: false },
];

const CERTS = [
  { title: "Green Champion 2025", issuer: "GreenRide.AI", date: "Nov 2025" },
  { title: "Verified Campus Rider", issuer: "MIT Manipal", date: "Aug 2025" },
  { title: "Safety First Course", issuer: "GreenRide Safety", date: "Sep 2025" },
];

function Profile() {
  return (
    <SectionPage
      title="Profile"
      subtitle="Manage your identity, achievements and public presence."
      action={<Button variant="outline" size="sm"><Download className="mr-1 h-4 w-4" /> Export profile</Button>}
    >
      <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Identity card */}
        <motion.div variants={fadeUp} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-gradient text-2xl font-black text-white shadow-glow">AI</div>
          <div className="mt-4 text-center">
            <div className="text-lg font-bold">Ananya Iyer</div>
            <div className="text-xs text-muted-foreground">CS '26 · MIT Manipal</div>
            <div className="mt-2 flex justify-center gap-1">
              <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">Verified</Badge>
              <Badge variant="outline">Top 4%</Badge>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
            <Stat icon={<ShieldCheck className="h-4 w-4 text-primary" />} value="96" label="Trust" />
            <Stat icon={<Star className="h-4 w-4 text-yellow-500" />} value="4.9" label="Rating" />
            <Stat icon={<Leaf className="h-4 w-4 text-primary" />} value="1,284" label="Green pts" />
          </div>

          <div className="mt-5 rounded-2xl bg-secondary/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Trust score</span>
              <span className="text-primary">96 / 100</span>
            </div>
            <Progress value={96} className="mt-2 h-1.5" />
          </div>
          <div className="mt-3 rounded-2xl bg-secondary/40 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Green score</span>
              <span className="text-primary">78 / 100</span>
            </div>
            <Progress value={78} className="mt-2 h-1.5" />
          </div>
          <Button className="mt-5 w-full bg-brand-gradient text-brand-foreground">Edit profile</Button>
        </motion.div>

        {/* Right column */}
        <motion.div variants={fadeUp} className="space-y-6">
          {/* Ride stats */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Ride statistics</div>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                { l: "Total rides", v: "128", d: "+12 this month" },
                { l: "Green rides", v: "99", d: "78% of rides" },
                { l: "CO₂ saved", v: "42.8 kg", d: "+1.2 kg / wk" },
                { l: "On-time rate", v: "98%", d: "Top 3% campus" },
              ].map((s) => (
                <div key={s.l} className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                  <div className="text-xs text-muted-foreground">{s.l}</div>
                  <div className="mt-1 text-2xl font-black">{s.v}</div>
                  <div className="text-[11px] text-primary">{s.d}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Achievements */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Achievements</div>
              <span className="text-xs text-muted-foreground">{BADGES.filter((b) => b.unlocked).length} of {BADGES.length} unlocked</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {BADGES.map((b, i) => {
                const I = b.icon;
                return (
                  <motion.div
                    key={b.name}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className={`rounded-2xl border p-4 ${b.unlocked ? "border-primary/30 bg-emerald-soft" : "border-dashed border-border/60 bg-secondary/30 opacity-70"}`}
                  >
                    <div className={`grid h-10 w-10 place-items-center rounded-xl ${b.unlocked ? "bg-brand-gradient text-white shadow-glow" : "bg-secondary text-muted-foreground"}`}>
                      <I className="h-5 w-5" />
                    </div>
                    <div className="mt-3 text-sm font-semibold">{b.name}</div>
                    <div className="text-xs text-muted-foreground">{b.desc}</div>
                    {b.unlocked ? (
                      <Badge variant="outline" className="mt-2 border-primary/30 bg-white text-primary">
                        <Trophy className="mr-1 h-3 w-3" /> Unlocked
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="mt-2">Locked</Badge>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Certificates */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">Certificates</div>
              <Button variant="ghost" size="sm" className="text-xs">View all</Button>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {CERTS.map((c) => (
                <div key={c.title} className="group relative overflow-hidden rounded-2xl border border-border/60 bg-secondary/30 p-4">
                  <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-brand-gradient/20 blur-2xl" />
                  <Award className="h-6 w-6 text-primary" />
                  <div className="mt-2 text-sm font-semibold">{c.title}</div>
                  <div className="text-xs text-muted-foreground">{c.issuer}</div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{c.date}</span>
                    <Button variant="ghost" size="sm" className="h-7 text-xs"><Download className="mr-1 h-3 w-3" /> PDF</Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Verified identity */}
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Verified identity</div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {[["College email", "ananya@iit.ac.in"], ["Student ID", "IIT-CS-26-118"], ["Phone", "+91 98••• 21"], ["Emergency", "+91 98••• 44"]].map(([k, v]) => (
                <div key={k} className="rounded-2xl border border-border/60 bg-secondary/40 p-3">
                  <div className="text-xs text-muted-foreground">{k}</div>
                  <div className="text-sm font-semibold">{v}</div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-2">
      <div className="mx-auto flex justify-center">{icon}</div>
      <div className="mt-1 font-bold">{value}</div>
      <div className="text-muted-foreground">{label}</div>
    </div>
  );
}