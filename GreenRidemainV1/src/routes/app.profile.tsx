import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, StatCard } from "@/components/app/parts";
import { Star, ShieldCheck, Leaf, Trophy, Car, Award } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/app/profile")({
  component: Profile,
});

function Profile() {
  return (
    <div className="space-y-8">
      <PageHeader title="Profile" subtitle="Your verified campus identity, ride stats, and achievements." action={<Button variant="outline">Edit profile</Button>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-gradient text-lg font-bold text-white shadow-glow">AI</div>
            <div>
              <div className="text-xl font-black">Ananya Iyer</div>
              <div className="text-xs text-muted-foreground">CS '26 · MIT Manipal</div>
              <div className="mt-2 flex gap-1">
                <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><ShieldCheck className="mr-1 h-3 w-3" /> Verified</Badge>
                <Badge variant="outline">Rider · Driver</Badge>
              </div>
            </div>
          </div>
          <div className="mt-6 space-y-3 text-sm">
            <Row label="Student ID" value="MIT-CS-2026-041" />
            <Row label="College email" value="ananya.iyer@mit.edu" />
            <Row label="Vehicle" value="Tesla Model 3 · KA 05 GR 4421" />
            <Row label="Joined" value="Aug 2024" />
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Trust score</div>
          <div className="mt-3 flex items-end justify-between">
            <div className="text-5xl font-black text-primary">96</div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Top 4% on campus</div>
              <div className="flex items-center gap-1 text-xs text-primary"><Star className="h-3 w-3 fill-primary" /> 4.9 · 128 rides</div>
            </div>
          </div>
          <Progress value={96} className="mt-4 h-2" />
          <div className="mt-5 space-y-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Student ID verified</div>
            <div className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Face ID matched</div>
            <div className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Vehicle documents approved</div>
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-brand-gradient p-6 text-brand-foreground shadow-glow">
          <div className="text-xs uppercase tracking-widest text-white/80">Green score</div>
          <div className="mt-2 text-5xl font-black">A+</div>
          <div className="mt-1 text-sm text-white/85">Ranked #12 · Season 6</div>
          <div className="mt-5 grid grid-cols-2 gap-2 text-sm">
            <MiniStat label="CO₂ saved" value="42.8 kg" />
            <MiniStat label="Fuel saved" value="18.3 L" />
            <MiniStat label="Rides" value="128" />
            <MiniStat label="Streak" value="5 days" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Total rides" value="128" icon={<Car className="h-4 w-4" />} />
        <StatCard label="Green points" value="1,284" icon={<Leaf className="h-4 w-4" />} />
        <StatCard label="Achievements" value="14" icon={<Trophy className="h-4 w-4" />} />
        <StatCard label="Certificates" value="3" icon={<Award className="h-4 w-4" />} />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/40 pb-2 last:border-0">
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/12 p-3 backdrop-blur-md">
      <div className="text-[10px] uppercase tracking-widest text-white/70">{label}</div>
      <div className="text-lg font-black">{value}</div>
    </div>
  );
}
