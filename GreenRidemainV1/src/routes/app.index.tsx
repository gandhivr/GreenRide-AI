import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Leaf,
  Trophy,
  ShieldCheck,
  Car,
  Clock,
  Navigation,
  ArrowRight,
  Sparkles,
  MapPin,
  Wind,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PageHeader, StatCard, Sparkline, Bars } from "@/components/app/parts";
import { ACTIVITY } from "@/lib/greenride-data";

export const Route = createFileRoute("/app/")({
  component: Dashboard,
});

function Dashboard() {
  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-4xl bg-brand-gradient p-8 text-brand-foreground shadow-glow md:p-10">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <Badge className="bg-white/15 text-white hover:bg-white/15">
              <Sparkles className="mr-1 h-3 w-3" /> Good morning, Ananya
            </Badge>
            <h1 className="mt-3 text-3xl font-black leading-tight md:text-4xl">
              You're on a <span className="underline decoration-white/30 underline-offset-4">5-ride green streak</span>
            </h1>
            <p className="mt-2 max-w-md text-white/85">
              Match with a compatible ride and save another 1.2 kg of CO₂ today.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/app/find"><Button className="bg-white text-primary hover:bg-white/90">Find a ride <ArrowRight className="ml-1 h-4 w-4" /></Button></Link>
              <Link to="/app/offer"><Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/15">Offer a ride</Button></Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs uppercase tracking-widest text-white/70">Today's ride</div>
              <div className="mt-1 text-lg font-bold">North Gate → Block A</div>
              <div className="text-xs text-white/80">08:15 AM · with Aditi</div>
            </div>
            <div className="rounded-2xl bg-white/12 p-4 backdrop-blur-md">
              <div className="text-xs uppercase tracking-widest text-white/70">Weekly progress</div>
              <div className="mt-1 text-lg font-bold">14 / 20 rides</div>
              <Progress value={70} className="mt-2 h-1.5 bg-white/20 [&>div]:bg-white" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Green points" value="1,284" delta="+24 today" icon={<Leaf className="h-4 w-4" />} />
        <StatCard label="Carbon saved" value="42.8 kg" delta="+1.2 kg this week" icon={<Wind className="h-4 w-4" />} />
        <StatCard label="Trust score" value="96" delta="Top 4% on campus" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatCard label="Rides matched" value="128" delta="+12 this month" icon={<Car className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card-gradient p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Ride activity</div>
              <div className="text-xs text-muted-foreground">Last 14 days</div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">+18% vs. last period</Badge>
          </div>
          <div className="mt-4 flex items-end justify-between">
            <div>
              <div className="text-4xl font-black">248</div>
              <div className="text-xs text-muted-foreground">shared kilometres</div>
            </div>
            <Sparkline data={[12, 18, 15, 22, 28, 26, 32, 30, 38, 42, 40, 48, 55, 58]} className="h-20 max-w-[60%]" />
          </div>
          <div className="mt-6 grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <div key={i}>
                <div className={`mx-auto mb-1 h-16 w-full rounded-md bg-primary/10`}>
                  <div className="h-full w-full rounded-md bg-brand-gradient" style={{ opacity: [0.3, 0.5, 0.7, 0.9, 0.8, 1, 0.4][i] }} />
                </div>
                {d}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Upcoming ride</div>
            <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">In 42 min</Badge>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">AS</div>
            <div>
              <div className="font-semibold">Aditi Sharma</div>
              <div className="text-xs text-muted-foreground">Tesla Model 3 · KA 05 GR 4421</div>
            </div>
          </div>
          <div className="mt-5 space-y-3 text-sm">
            <Row icon={<MapPin className="h-3.5 w-3.5 text-primary" />} label="North Gate Hostel" sub="Pickup · 08:15 AM" />
            <Row icon={<Navigation className="h-3.5 w-3.5 text-info" />} label="Main Campus — Block A" sub="Drop · 08:27 AM" />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-secondary/60 p-3 text-center text-xs">
            <div>
              <Clock className="mx-auto h-4 w-4 text-primary" />
              <div className="mt-1 font-bold">12 min</div>
              <div className="text-muted-foreground">ETA</div>
            </div>
            <div>
              <Navigation className="mx-auto h-4 w-4 text-primary" />
              <div className="mt-1 font-bold">3.4 km</div>
              <div className="text-muted-foreground">Distance</div>
            </div>
            <div>
              <Leaf className="mx-auto h-4 w-4 text-primary" />
              <div className="mt-1 font-bold">1.2 kg</div>
              <div className="text-muted-foreground">CO₂ saved</div>
            </div>
          </div>
          <Button className="mt-5 w-full bg-brand-gradient text-brand-foreground">Track live</Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Weekly rides</div>
            <div className="text-xs text-muted-foreground">Mon – Sun</div>
          </div>
          <div className="mt-4">
            <Bars data={[6, 9, 12, 8, 14, 5, 3]} labels={["M", "T", "W", "T", "F", "S", "S"]} />
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">Quick actions</div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {[
              { icon: Car, label: "Offer ride", href: "/app/offer" },
              { icon: Users, label: "Find ride", href: "/app/find" },
              { icon: Trophy, label: "Leaderboard", href: "/app/leaderboard" },
              { icon: Leaf, label: "Green stats", href: "/app/green" },
            ].map((q) => (
              <Link key={q.label} to={q.href} className="group rounded-2xl border border-border/60 bg-secondary/40 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-emerald-soft">
                <q.icon className="h-5 w-5 text-primary" />
                <div className="mt-3 text-sm font-semibold">{q.label}</div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">Recent activity</div>
          <Button variant="ghost" size="sm" className="text-xs text-muted-foreground">View all</Button>
        </div>
        <div className="mt-4 divide-y divide-border">
          {ACTIVITY.map((a, i) => (
            <div key={i} className="flex items-start gap-4 py-4">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-soft text-primary">
                {a.type === "green" && <Leaf className="h-4 w-4" />}
                {a.type === "confirm" && <ShieldCheck className="h-4 w-4" />}
                {a.type === "badge" && <Trophy className="h-4 w-4" />}
                {a.type === "trip" && <Car className="h-4 w-4" />}
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold">{a.title}</div>
                <div className="text-xs text-muted-foreground">{a.desc}</div>
              </div>
              <div className="text-xs text-muted-foreground">{a.t}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, sub }: { icon: React.ReactNode; label: string; sub: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-secondary">{icon}</div>
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{sub}</div>
      </div>
    </div>
  );
}
