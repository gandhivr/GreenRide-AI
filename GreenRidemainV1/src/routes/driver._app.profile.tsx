import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fadeUp, stagger } from "@/components/student/motion";
import { ShieldCheck, Star, Car, Trophy, Leaf, Award, MessageSquare } from "lucide-react";

const BADGES = [
  { label: "100 rides", icon: Car },
  { label: "5★ Driver", icon: Star },
  { label: "Zero cancels", icon: ShieldCheck },
  { label: "Eco Champion", icon: Leaf },
  { label: "Early adopter", icon: Award },
  { label: "Night owl", icon: Trophy },
];

const REVIEWS = [
  { name: "Ananya Iyer", avatar: "AI", hue: 158, rating: 5, text: "Smooth ride, on time, super friendly. Loved the music playlist." },
  { name: "Rohan Verma", avatar: "RV", hue: 220, rating: 5, text: "Clean car, safe driver. Always my first choice for morning class runs." },
  { name: "Priya Nair", avatar: "PN", hue: 290, rating: 4, text: "Great driver — small delay at pickup, but recovered quickly." },
];

export const Route = createFileRoute("/driver/_app/profile")({
  component: () => (
    <SectionPage title="Driver profile" subtitle="Your identity, vehicles, and driver reputation.">
      <motion.div variants={stagger()} initial="hidden" animate="show" className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <motion.div variants={fadeUp} className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
            <div className="h-24 bg-gradient-to-br from-sky-500 via-primary to-emerald-500" />
            <div className="relative -mt-12 px-6 pb-6">
              <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand-gradient text-2xl font-black text-white shadow-glow ring-4 ring-card">AS</div>
              <div className="mt-3 text-center">
                <div className="text-lg font-bold">Aditi Sharma</div>
                <div className="text-xs text-muted-foreground">ME '25 · MIT Manipal</div>
                <Badge className="mt-2 bg-emerald-soft text-primary hover:bg-emerald-soft"><ShieldCheck className="mr-1 h-3 w-3" /> Verified driver</Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-secondary/40 p-2"><Star className="mx-auto h-4 w-4 text-yellow-500" /><div className="mt-1 font-bold">4.94</div><div className="text-muted-foreground">Rating</div></div>
                <div className="rounded-xl bg-secondary/40 p-2"><Car className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">184</div><div className="text-muted-foreground">Rides</div></div>
                <div className="rounded-xl bg-secondary/40 p-2"><ShieldCheck className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">99</div><div className="text-muted-foreground">Trust</div></div>
              </div>
              <Button className="mt-5 w-full bg-brand-gradient text-brand-foreground shadow-glow">Edit profile</Button>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
            <div className="flex items-center gap-2 text-xs text-white/80"><Leaf className="h-3 w-3" /> Green points</div>
            <div className="mt-2 text-4xl font-black">4,820</div>
            <div className="text-sm text-white/85">Rank #12 · driver leaderboard</div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="space-y-6">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Achievements</div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {BADGES.map((b) => (
                <div key={b.label} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-secondary/30 p-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-soft text-primary"><b.icon className="h-4 w-4" /></div>
                  <div>
                    <div className="text-sm font-semibold">{b.label}</div>
                    <div className="text-[11px] text-muted-foreground">Unlocked</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" /> Passenger reviews</div>
              <div className="text-xs text-muted-foreground">Last 30 days</div>
            </div>
            <div className="mt-4 space-y-3">
              {REVIEWS.map((r) => (
                <div key={r.name} className="rounded-2xl border border-border/60 bg-secondary/30 p-4">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-full text-xs font-bold text-white shadow-glow" style={{ background: `conic-gradient(from 210deg, oklch(0.7 0.17 ${r.hue}), oklch(0.55 0.17 ${(r.hue + 40) % 360}))` }}>{r.avatar}</div>
                    <div className="flex-1"><div className="text-sm font-semibold">{r.name}</div>
                      <div className="flex items-center gap-0.5">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className={`h-3 w-3 ${i < r.rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} />)}</div>
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground">"{r.text}"</div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </SectionPage>
  ),
});