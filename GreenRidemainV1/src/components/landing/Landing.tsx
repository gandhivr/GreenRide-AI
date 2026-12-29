import { useState, useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Leaf,
  Sparkles,
  ShieldCheck,
  Zap,
  MapPin,
  Users,
  ArrowRight,
  Star,
  Car,
  Route as RouteIcon,
  Cpu,
  Trophy,
  ChevronDown,
  CheckCircle2,
  Menu,
  X,
  GraduationCap,
  Navigation,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SOS_ENABLED } from "@/lib/features";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export function Landing() {
  const navigate = useNavigate();
  // Signed-in users go straight to their dashboard. In-app navigation: a full page load here made
  // the app download and start everything twice on every launch.
  useEffect(() => {
    try {
      const token = localStorage.getItem("accessToken");
      if (token) {
        const rawUser = localStorage.getItem("user");
        const user = rawUser ? JSON.parse(rawUser) : null;
        const role = user?.role?.toLowerCase();
        if (role === "admin") {
          void navigate({ to: "/admin/dashboard", replace: true });
        } else if (role === "driver") {
          void navigate({ to: "/driver/dashboard", replace: true });
        } else if (role === "student") {
          void navigate({ to: "/student/dashboard", replace: true });
        }
      }
    } catch {
      // Stay on landing if invalid
    }
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background text-foreground pb-[var(--sab)]">
      <Navbar />
      <Hero />
      <LogoStrip />
      <Features />
      <HowItWorks />
      <GreenImpact />
      <Stats />
      {/* Testimonials hidden until there are real, consented quotes from pilot users. */}
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full px-2 pt-safe sm:px-4">
      <div className="relative mx-auto mt-1 sm:mt-4 max-w-6xl rounded-2xl glass px-3 sm:px-5 py-2 sm:py-3 shadow-elegant">
        <div className="flex items-center justify-between gap-2">
          <Link to="/" className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
              <Leaf className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <span className="truncate text-base sm:text-lg font-bold tracking-tight">
              GreenRide<span className="text-primary">.AI</span>
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden items-center gap-6 lg:flex">
            {["Features", "How it works", "Impact", "FAQ"].map((n) => (
              <a
                key={n}
                href={`#${n.toLowerCase().replace(/\s+/g, "-")}`}
                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {n}
              </a>
            ))}
          </nav>

          {/* Action Buttons & Mobile Hamburger Toggle */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Link to="/login" className="hidden sm:inline-flex">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 sm:h-9 text-xs sm:text-sm px-2 sm:px-3 font-semibold"
              >
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button
                size="sm"
                className="h-8 sm:h-9 bg-brand-gradient text-brand-foreground shadow-glow hover:opacity-95 text-xs sm:text-sm px-2.5 sm:px-4"
              >
                Get Started <ArrowRight className="ml-1 h-3.5 w-3.5 hidden sm:inline-block" />
              </Button>
            </Link>

            {/* Mobile Hamburger Toggle Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-xl border border-border/60 bg-background/80 text-foreground lg:hidden hover:bg-accent transition-colors ml-0.5"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              ) : (
                <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="mt-3 rounded-2xl border border-border/80 bg-card/95 p-4 shadow-2xl backdrop-blur-xl lg:hidden flex flex-col gap-3 animate-in fade-in-0 slide-in-from-top-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">
              Menu Navigation
            </div>
            <nav className="flex flex-col gap-1">
              {["Features", "How it works", "Impact", "FAQ"].map((n) => (
                <a
                  key={n}
                  href={`#${n.toLowerCase().replace(/\s+/g, "-")}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm font-medium text-foreground hover:bg-primary/10 hover:text-primary transition-colors"
                >
                  {n}
                </a>
              ))}
            </nav>

            <div className="h-px bg-border/60 my-1" />

            <div className="flex flex-col gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                Account Options
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs justify-center font-medium"
                  >
                    <GraduationCap className="mr-1.5 h-3.5 w-3.5 inline text-primary" /> Student
                    Sign In
                  </Button>
                </Link>
                <Link to="/driver/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs justify-center font-medium"
                  >
                    <Car className="mr-1.5 h-3.5 w-3.5 inline text-primary" /> Driver Portal
                  </Button>
                </Link>
              </div>
              <Link to="/admin/login" onClick={() => setMobileMenuOpen(false)}>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-xs justify-center font-medium"
                >
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5 inline text-primary" /> Admin Sign In
                </Button>
              </Link>
              <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                <Button
                  size="sm"
                  className="w-full bg-brand-gradient text-brand-foreground shadow-glow text-xs justify-center mt-1"
                >
                  Create Free Account
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-hero" />
      <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 pb-16 pt-8 md:grid-cols-2 md:pb-32 md:pt-24">
        <div className="flex min-w-0 flex-col justify-center">
          <Badge
            variant="outline"
            className="mb-4 sm:mb-6 w-fit gap-1.5 rounded-full border-primary/30 bg-emerald-soft py-1 text-xs sm:text-sm text-primary"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> LJ University Campus Rides
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-black leading-[1.1] tracking-tight md:text-7xl">
            Campus rides, <span className="text-gradient">simplified</span> together.
          </h1>
          <p className="mt-4 sm:mt-6 max-w-lg text-sm sm:text-lg text-muted-foreground leading-relaxed">
            GreenRide connects verified LJ students and faculty for safer, free daily carpooling
            across campus corridors. Share empty seats, cut campus traffic, and track estimated CO2
            savings.
          </p>
          <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row gap-3">
            <Link to="/register" className="w-full sm:w-auto">
              <Button
                size="lg"
                className="w-full bg-brand-gradient text-brand-foreground shadow-glow"
              >
                Start riding free <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <a href="#how-it-works" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full border-primary/20">
                See how it works
              </Button>
            </a>
          </div>
          <div className="mt-8 sm:mt-10 flex flex-wrap items-center gap-4 text-xs sm:text-sm text-muted-foreground">
            <div>
              <div className="flex items-center gap-1 font-semibold text-foreground">
                <Leaf className="h-4 w-4 text-primary" /> Free for students · College email verified
              </div>
              <div className="text-xs sm:text-sm">
                Sign in to see live ride schedules on your route
              </div>
            </div>
          </div>
        </div>

        <HeroCard />
      </div>
    </section>
  );
}

function HeroCard() {
  return (
    <div className="relative min-w-0 px-0 sm:px-0">
      <div className="relative rounded-3xl sm:rounded-4xl glass p-4 sm:p-6 shadow-glow">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-xl bg-brand-gradient text-white">
              <RouteIcon className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Example ride</div>
              <div className="text-sm sm:text-lg font-bold">Direct Campus Corridor</div>
            </div>
          </div>
          <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft text-xs">
            <Leaf className="mr-1 h-3 w-3" /> Eco Ride
          </Badge>
        </div>

        <div className="mt-4 sm:mt-6 rounded-2xl border border-border/60 bg-card p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 sm:h-11 sm:w-11 place-items-center rounded-full bg-brand-gradient text-xs sm:text-sm font-bold text-white">
              AS
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm sm:text-base truncate">Aditi S.</div>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted-foreground truncate">
                <Star className="h-3 w-3 shrink-0 fill-primary text-primary" /> Verified driver ·
                Tata Nexon EV
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] sm:text-xs text-muted-foreground">Fare</div>
              <div className="font-bold text-sm sm:text-base text-primary">Free</div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <RouteRow color="bg-emerald" label="North Gate Hostel" sub="Pickup · 08:15 AM" />
            <div className="ml-[10px] h-5 w-px bg-border" />
            <RouteRow color="bg-info" label="Main Campus — Block A" sub="Drop · 08:27 AM" dot />
          </div>

          <div className="mt-4 sm:mt-5 grid grid-cols-3 gap-2 text-center text-xs">
            <MiniStat label="ETA" value="12 min" />
            <MiniStat label="Distance" value="3.4 km" />
            <MiniStat label="CO₂ saved" value="1.2 kg" />
          </div>

          <Link to="/register">
            <Button className="mt-4 sm:mt-5 w-full bg-brand-gradient text-brand-foreground shadow-glow">
              Book ride
            </Button>
          </Link>
        </div>
      </div>

      <div className="absolute -right-2 -top-4 hidden lg:block rotate-6 rounded-2xl glass p-3 sm:p-4 shadow-elegant">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
          <ShieldCheck className="h-4 w-4 text-primary" /> Verified student
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground">
          Student ID · Face ID · College SSO
        </div>
      </div>
      <div className="absolute -bottom-4 -left-2 hidden lg:block -rotate-3 rounded-2xl glass p-3 sm:p-4 shadow-elegant">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
          <Trophy className="h-4 w-4 text-primary" /> +24 Green Points
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground">Streak: 5 rides · Rank #12</div>
      </div>
    </div>
  );
}

function RouteRow({
  color,
  label,
  sub,
  dot,
}: {
  color: string;
  label: string;
  sub: string;
  dot?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className={`mt-1 h-3 w-3 rounded-${dot ? "sm" : "full"} ${color}`} />
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{sub}</div>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-secondary/60 p-2.5">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-sm font-bold">{value}</div>
    </div>
  );
}

function LogoStrip() {
  const logos = [
    "Campus commutes",
    "Shared rides",
    "Driver review",
    "Ride requests",
    "Green Points",
    "Carbon estimates",
  ];
  return (
    <section className="border-y border-border/60 bg-secondary/30 py-8">
      <div className="mx-auto max-w-6xl px-6">
        <div className="text-center text-xs uppercase tracking-widest text-muted-foreground">
          Built for the LJ University community
        </div>
        <div className="mt-5 grid grid-cols-3 items-center gap-6 md:grid-cols-6">
          {logos.map((l) => (
            <div
              key={l}
              className="text-center text-sm font-semibold text-muted-foreground/80 hover:text-foreground"
            >
              {l}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const items = [
    {
      icon: RouteIcon,
      title: "Smart Route Matching",
      desc: "Matches your daily class schedule with peers along your exact travel corridor.",
    },
    {
      icon: ShieldCheck,
      title: "Verified Campus Network",
      desc: "College email activation for passengers; verified ID & vehicle review for drivers.",
    },
    {
      icon: Leaf,
      title: "Green Points & CO₂ Tracker",
      desc: "Earn campus rewards for carpooling. Track your personal fuel and emissions saved.",
    },
    {
      icon: MapPin,
      title: "Campus Pickup Hubs",
      desc: "Choose designated campus pickup gates or share your direct GPS coordinates.",
    },
    SOS_ENABLED
      ? {
          icon: Zap,
          title: "Live Tracking & SOS",
          desc: "Real-time moving route and an SOS that alerts GreenRide safety staff in the app (call 112 in danger).",
        }
      : {
          icon: Zap,
          title: "Live Tracking",
          desc: "Real-time moving route for booked passengers. GreenRide does not monitor emergencies: in danger, call 112.",
        },
    {
      icon: Users,
      title: "Fair Seat Requests",
      desc: "Request available seats with instant booking confirmation and boarding pass OTPs.",
    },
  ];
  return (
    <section id="features" className="mx-auto max-w-6xl px-6 py-24">
      <SectionHeader
        eyebrow="Features"
        title="Built for the modern campus"
        subtitle="Everything you need to move around campus safely, socially, and sustainably."
      />
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {items.map((f) => (
          <div
            key={f.title}
            className="group rounded-3xl border border-border/60 bg-card-gradient p-6 transition-all hover:-translate-y-1 hover:shadow-elegant"
          >
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-soft text-primary transition-transform group-hover:scale-110">
              <f.icon className="h-5 w-5" />
            </div>
            <h3 className="mt-5 text-lg font-bold">{f.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      icon: ShieldCheck,
      title: "Verify with your college ID",
      desc: "Verify your email; drivers also submit documents.",
    },
    {
      icon: RouteIcon,
      title: "Find or offer a ride",
      desc: "Smart matching by route, time and trust.",
    },
    {
      icon: Car,
      title: "Ride & earn Green Points",
      desc: "Track carbon saved, climb the leaderboard.",
    },
  ];
  return (
    <section id="how-it-works" className="border-y border-border/60 bg-secondary/30 py-24">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeader eyebrow="How it works" title="Three taps to a greener commute" />
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <div
              key={s.title}
              className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-8 shadow-elegant"
            >
              <div className="absolute right-4 top-4 text-6xl font-black text-primary/10">
                0{i + 1}
              </div>
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
                <s.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-6 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function GreenImpact() {
  // How impact is counted (real model constants from backend config/sustainability.ts) —
  // never show invented platform totals.
  const stats = [
    { v: "0.1 kg", l: "CO₂ avoided per shared passenger-km (estimate)" },
    { v: "0.08 L", l: "Fuel saved per shared km (estimate)" },
    { v: "2 pts", l: "Green Points per km shared" },
    { v: "₹0", l: "Every campus ride is free" },
  ];
  return (
    <section id="impact" className="mx-auto max-w-6xl px-6 py-24">
      <div className="overflow-hidden rounded-4xl bg-brand-gradient p-10 text-brand-foreground shadow-glow md:p-14">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <Badge className="bg-white/15 text-white hover:bg-white/15">
              <Leaf className="mr-1 h-3 w-3" /> Green Impact
            </Badge>
            <h2 className="mt-4 text-4xl font-black leading-tight md:text-5xl">
              Every ride writes a smaller carbon story.
            </h2>
            <p className="mt-4 max-w-lg text-white/85">
              This is how we count your impact. Your dashboard shows only your own recorded rides —
              these are modelled estimates, not certified carbon credits.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {stats.map((s) => (
              <div key={s.l} className="rounded-2xl bg-white/10 p-6 backdrop-blur-md">
                <div className="text-3xl font-black md:text-4xl">{s.v}</div>
                <div className="mt-1 text-sm text-white/80">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Stats() {
  const s = [
    { v: "Find", l: "Search campus rides" },
    { v: "Share", l: "Offer available seats" },
    { v: "Track", l: "Follow your active ride" },
    { v: "Earn", l: "Record Green Points" },
  ];
  return (
    <section className="border-y border-border/60 bg-secondary/30 py-14">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-6 md:grid-cols-4">
        {s.map((x) => (
          <div key={x.l} className="text-center">
            <div className="text-4xl font-black text-gradient">{x.v}</div>
            <div className="mt-1 text-sm text-muted-foreground">{x.l}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function FAQ() {
  const faqs = [
    {
      q: "Who can use GreenRide AI?",
      a: "Students with an official college email address. Drivers additionally submit their student ID, licence and vehicle papers, which an admin reviews before they can offer rides.",
    },
    {
      q: "How does the AI match work?",
      a: "We consider route overlap, timing, trust score, ride history, safety filters and shared interests to produce a compatibility score.",
    },
    {
      q: "What safety features are available?",
      a: SOS_ENABLED
        ? "Drivers undergo document review. Active rides support location sharing and SOS alerts in the admin console. Location updates depend on the driver's device and permissions; these features do not guarantee safety or an emergency response."
        : "Drivers undergo document review, and only verified LJ students can ride or drive. Active rides support location sharing, which depends on the driver's device and permissions. GreenRide does not monitor emergencies: in danger, call 112.",
    },
    {
      q: "How are Green Points earned?",
      a: "Every completed shared ride earns Green Points (a base amount plus 2 points per km). Points show on your profile and the campus leaderboard.",
    },
    {
      q: "Do drivers need special approval?",
      a: "Yes — drivers submit vehicle papers, license and helmet proof. Admin approves before publishing rides.",
    },
  ];
  return (
    <section id="faq" className="border-t border-border/60 bg-secondary/30 py-24">
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader eyebrow="FAQ" title="Frequently asked" />
        <Accordion
          type="single"
          collapsible
          className="mt-10 rounded-3xl border border-border/60 bg-card px-6"
        >
          {faqs.map((f, i) => (
            <AccordionItem key={f.q} value={`i${i}`} className="border-border/60">
              <AccordionTrigger className="text-left text-base font-semibold hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <div className="relative overflow-hidden rounded-4xl border border-border/60 bg-card p-6 text-center shadow-elegant sm:p-10 md:p-16">
        <div className="absolute inset-0 -z-10 bg-hero opacity-70" />
        <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">
          Ready when you are
        </Badge>
        <h2 className="mx-auto mt-4 max-w-2xl text-3xl font-black leading-tight sm:text-4xl md:text-5xl">
          Your campus. Your ride. <span className="text-gradient">Zero compromise.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-muted-foreground">
          Join the campus ride-sharing community and track your own shared rides.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/register" className="w-full sm:w-auto">
            <Button
              size="lg"
              className="w-full bg-brand-gradient text-brand-foreground shadow-glow sm:w-auto"
            >
              Create account
            </Button>
          </Link>
          <Link to="/login" className="w-full sm:w-auto">
            <Button size="lg" variant="outline" className="w-full sm:w-auto">
              Sign in
            </Button>
          </Link>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-primary" /> Free forever for students
          </span>
          <span className="flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-primary" /> No credit card
          </span>
          <span className="flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-primary" /> Verified only
          </span>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border/60 bg-secondary/30 py-12">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 md:grid-cols-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold">GreenRide.AI</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Smart campus ride-sharing. Verified students only.
          </p>
        </div>
        {[
          { h: "Product", i: ["Features", "How it works", "Pricing", "Roadmap"] },
          { h: "Company", i: ["About", "Careers", "Press", "Contact"] },
          { h: "Legal", i: ["Privacy", "Terms", "Safety", "Cookies"] },
        ].map((c) => (
          <div key={c.h}>
            <div className="text-sm font-semibold">{c.h}</div>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {c.i.map((x) => (
                <li key={x}>
                  {["Features", "How it works"].includes(x) ? (
                    <a
                      href={x === "Features" ? "#features" : "#how-it-works"}
                      className="hover:text-foreground"
                    >
                      {x}
                    </a>
                  ) : (
                    <span>{x} — coming soon</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-10 max-w-6xl px-6 text-xs text-muted-foreground">
        © {new Date().getFullYear()} GreenRide AI, Inc. All rights reserved.
      </div>
    </footer>
  );
}

function SectionHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Badge
        variant="outline"
        className="rounded-full border-primary/30 bg-emerald-soft text-primary"
      >
        {eyebrow}
      </Badge>
      <h2 className="mt-4 text-4xl font-black leading-tight md:text-5xl">{title}</h2>
      {subtitle && <p className="mt-3 text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
