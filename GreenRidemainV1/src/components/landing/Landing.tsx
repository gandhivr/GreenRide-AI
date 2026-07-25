import { Link } from "@tanstack/react-router";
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <Hero />
      <LogoStrip />
      <Features />
      <HowItWorks />
      <GreenImpact />
      <Stats />
      <Testimonials />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

function Navbar() {
  return (
    <header className="sticky top-0 z-50 w-full">
      <div className="mx-auto mt-4 flex max-w-6xl items-center justify-between rounded-2xl glass px-5 py-3 shadow-elegant">
        <Link to="/" className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
            <Leaf className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight">GreenRide<span className="text-primary">.AI</span></span>
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          {["Features", "How it works", "Impact", "Testimonials", "FAQ"].map((n) => (
            <a key={n} href={`#${n.toLowerCase().replace(/\s+/g, "-")}`} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
              {n}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/login" className="hidden sm:inline-flex">
            <Button variant="ghost" size="sm">Sign in</Button>
          </Link>
          <Link to="/register">
            <Button size="sm" className="bg-brand-gradient text-brand-foreground shadow-glow hover:opacity-95">
              Get Started <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 -z-10 bg-hero" />
      <div className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-16 md:grid-cols-2 md:pb-32 md:pt-24">
        <div className="flex flex-col justify-center">
          <Badge variant="outline" className="mb-6 w-fit gap-1 rounded-full border-primary/30 bg-emerald-soft py-1 text-primary">
            <Sparkles className="h-3.5 w-3.5" /> Series A · $10M raised
          </Badge>
          <h1 className="text-5xl font-black leading-[1.05] tracking-tight md:text-7xl">
            Campus rides,{" "}
            <span className="text-gradient">reimagined</span> with AI.
          </h1>
          <p className="mt-6 max-w-lg text-lg text-muted-foreground">
            GreenRide AI matches verified students into safer, greener, and smarter rides across campus. Save fuel. Cut emissions. Earn Green Points.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register">
              <Button size="lg" className="bg-brand-gradient text-brand-foreground shadow-glow">
                Start riding free <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <a href="#how-it-works">
              <Button size="lg" variant="outline" className="border-primary/20">
                See how it works
              </Button>
            </a>
          </div>
          <div className="mt-10 flex items-center gap-6 text-sm text-muted-foreground">
            <div className="flex -space-x-2">
              {["AS", "RV", "PN", "KM"].map((n, i) => (
                <div key={n} className="grid h-9 w-9 place-items-center rounded-full border-2 border-background bg-brand-gradient text-xs font-bold text-white" style={{ zIndex: 10 - i }}>
                  {n}
                </div>
              ))}
            </div>
            <div>
              <div className="flex items-center gap-1 text-foreground">
                {[1,2,3,4,5].map((i) => <Star key={i} className="h-4 w-4 fill-primary text-primary" />)}
                <span className="ml-2 font-semibold">4.9</span>
              </div>
              <div>Trusted by 82,000+ verified students</div>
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
    <div className="relative">
      <div className="animate-float relative rounded-4xl glass p-6 shadow-glow">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">AI Match</div>
              <div className="text-lg font-bold">98% compatible</div>
            </div>
          </div>
          <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><Leaf className="mr-1 h-3 w-3" /> Green</Badge>
        </div>

        <div className="mt-6 rounded-2xl border border-border/60 bg-card p-5">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">AS</div>
            <div className="flex-1">
              <div className="font-semibold">Aditi Sharma</div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Star className="h-3 w-3 fill-primary text-primary" /> 4.9 · Trust 96 · Tesla Model 3
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Fare</div>
              <div className="font-bold">₹22</div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <RouteRow color="bg-emerald" label="North Gate Hostel" sub="Pickup · 08:15 AM" />
            <div className="ml-[10px] h-6 w-px bg-border" />
            <RouteRow color="bg-info" label="Main Campus — Block A" sub="Drop · 08:27 AM" dot />
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
            <MiniStat label="ETA" value="12 min" />
            <MiniStat label="Distance" value="3.4 km" />
            <MiniStat label="CO₂ saved" value="1.2 kg" />
          </div>

          <Button className="mt-5 w-full bg-brand-gradient text-brand-foreground">Book ride</Button>
        </div>
      </div>

      <div className="absolute -right-6 -top-6 hidden rotate-6 rounded-2xl glass p-4 shadow-elegant md:block">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck className="h-4 w-4 text-primary" /> Verified student
        </div>
        <div className="mt-1 text-xs text-muted-foreground">Student ID · Face ID · College SSO</div>
      </div>
      <div className="absolute -bottom-6 -left-4 hidden -rotate-3 rounded-2xl glass p-4 shadow-elegant md:block">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Trophy className="h-4 w-4 text-primary" /> +24 Green Points
        </div>
        <div className="mt-1 text-xs text-muted-foreground">Streak: 5 rides · Rank #12</div>
      </div>
    </div>
  );
}

function RouteRow({ color, label, sub, dot }: { color: string; label: string; sub: string; dot?: boolean }) {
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
  const logos = ["MIT Manipal", "IIT Delhi", "BITS Pilani", "VIT Vellore", "NIT Trichy", "IIIT Hyd"];
  return (
    <section className="border-y border-border/60 bg-secondary/30 py-8">
      <div className="mx-auto max-w-6xl px-6">
        <div className="text-center text-xs uppercase tracking-widest text-muted-foreground">Now live on 40+ campuses</div>
        <div className="mt-5 grid grid-cols-3 items-center gap-6 md:grid-cols-6">
          {logos.map((l) => (
            <div key={l} className="text-center text-sm font-semibold text-muted-foreground/80 hover:text-foreground">{l}</div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const items = [
    { icon: Cpu, title: "AI Match Score", desc: "Route, timing, and vibe compatibility scored in real time." },
    { icon: ShieldCheck, title: "Verified students only", desc: "Student ID, face ID and SSO verification for every rider." },
    { icon: Leaf, title: "Green Points & CO₂ tracker", desc: "Earn coins for shared rides. Track fuel and carbon saved." },
    { icon: MapPin, title: "Smart pickup suggestions", desc: "AI picks optimal meeting points based on live campus flow." },
    { icon: Zap, title: "Live tracking & SOS", desc: "Real-time route with one-tap SOS to campus security." },
    { icon: Users, title: "Women-only rides", desc: "Filter for women-only or verified helmet-provided rides." },
  ];
  return (
    <section id="features" className="mx-auto max-w-6xl px-6 py-24">
      <SectionHeader eyebrow="Features" title="Built for the modern campus" subtitle="Everything you need to move around campus safely, socially, and sustainably." />
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {items.map((f) => (
          <div key={f.title} className="group rounded-3xl border border-border/60 bg-card-gradient p-6 transition-all hover:-translate-y-1 hover:shadow-elegant">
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
    { icon: ShieldCheck, title: "Verify with your college ID", desc: "One-time SSO + student card upload." },
    { icon: RouteIcon, title: "Find or offer a ride", desc: "Smart matching by route, time and trust." },
    { icon: Car, title: "Ride & earn Green Points", desc: "Track carbon saved, climb the leaderboard." },
  ];
  return (
    <section id="how-it-works" className="border-y border-border/60 bg-secondary/30 py-24">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeader eyebrow="How it works" title="Three taps to a greener commute" />
        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {steps.map((s, i) => (
            <div key={s.title} className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-8 shadow-elegant">
              <div className="absolute right-4 top-4 text-6xl font-black text-primary/10">0{i + 1}</div>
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
  const stats = [
    { v: "1.2M kg", l: "CO₂ saved" },
    { v: "480K L", l: "Fuel saved" },
    { v: "52,340", l: "Trees equivalent" },
    { v: "3.4M", l: "Green rides" },
  ];
  return (
    <section id="impact" className="mx-auto max-w-6xl px-6 py-24">
      <div className="overflow-hidden rounded-4xl bg-brand-gradient p-10 text-brand-foreground shadow-glow md:p-14">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <Badge className="bg-white/15 text-white hover:bg-white/15"><Leaf className="mr-1 h-3 w-3" /> Green Impact</Badge>
            <h2 className="mt-4 text-4xl font-black leading-tight md:text-5xl">
              Every ride writes a smaller carbon story.
            </h2>
            <p className="mt-4 max-w-lg text-white/85">
              Our AI stacks compatible students together, reducing single-occupancy trips across your campus by up to 62%.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {stats.map((s) => (
              <div key={s.l} className="rounded-2xl bg-white/10 p-6 backdrop-blur-md">
                <div className="text-4xl font-black">{s.v}</div>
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
    { v: "82K+", l: "Verified students" },
    { v: "40+", l: "Campuses" },
    { v: "3.4M", l: "Rides matched" },
    { v: "4.9★", l: "Average rating" },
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

function Testimonials() {
  const items = [
    { q: "GreenRide replaced my morning autos entirely. I've saved money AND climbed to top 10 on my campus leaderboard.", n: "Ananya I.", r: "CS '26 · MIT Manipal" },
    { q: "The AI Match is uncanny — I keep getting matched with people going to the exact same lab.", n: "Vihaan P.", r: "ME '25 · IIT Delhi" },
    { q: "As a woman, the women-only filter and live SOS make late lab commutes actually safe.", n: "Sara K.", r: "EE '27 · BITS Pilani" },
  ];
  return (
    <section id="testimonials" className="mx-auto max-w-6xl px-6 py-24">
      <SectionHeader eyebrow="Loved by students" title="Stories from campus" />
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {items.map((t) => (
          <div key={t.n} className="rounded-3xl border border-border/60 bg-card p-7 shadow-elegant">
            <div className="flex gap-1 text-primary">{[1,2,3,4,5].map((i) => <Star key={i} className="h-4 w-4 fill-primary" />)}</div>
            <p className="mt-4 text-[15px] leading-relaxed">"{t.q}"</p>
            <div className="mt-6 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
                {t.n.split(" ").map((x) => x[0]).join("")}
              </div>
              <div>
                <div className="text-sm font-semibold">{t.n}</div>
                <div className="text-xs text-muted-foreground">{t.r}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function FAQ() {
  const faqs = [
    { q: "Who can use GreenRide AI?", a: "Only verified university students with a valid college ID and SSO login. Every profile is manually reviewed." },
    { q: "How does the AI match work?", a: "We consider route overlap, timing, trust score, ride history, safety filters and shared interests to produce a compatibility score." },
    { q: "Is it safe for late-night rides?", a: "Yes. Live tracking, one-tap SOS routed to your college security desk, and women-only filters are always on." },
    { q: "How are Green Points earned?", a: "Every shared kilometre earns Green Points based on CO₂ saved. Redeem for campus perks or cash-back on rides." },
    { q: "Do drivers need special approval?", a: "Yes — drivers submit vehicle papers, license and helmet proof. Admin approves before publishing rides." },
  ];
  return (
    <section id="faq" className="border-t border-border/60 bg-secondary/30 py-24">
      <div className="mx-auto max-w-3xl px-6">
        <SectionHeader eyebrow="FAQ" title="Frequently asked" />
        <Accordion type="single" collapsible className="mt-10 rounded-3xl border border-border/60 bg-card px-6">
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
    <section className="mx-auto max-w-6xl px-6 py-24">
      <div className="relative overflow-hidden rounded-4xl border border-border/60 bg-card p-10 text-center shadow-elegant md:p-16">
        <div className="absolute inset-0 -z-10 bg-hero opacity-70" />
        <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">Ready when you are</Badge>
        <h2 className="mx-auto mt-4 max-w-2xl text-4xl font-black leading-tight md:text-5xl">
          Your campus. Your ride. <span className="text-gradient">Zero compromise.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-muted-foreground">
          Join 82,000+ students already reducing emissions and building trust one shared ride at a time.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/register">
            <Button size="lg" className="bg-brand-gradient text-brand-foreground shadow-glow">Create account</Button>
          </Link>
          <Link to="/app">
            <Button size="lg" variant="outline">Explore dashboard</Button>
          </Link>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-primary" /> Free forever for students</span>
          <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-primary" /> No credit card</span>
          <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-primary" /> Verified only</span>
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
          <p className="mt-3 text-sm text-muted-foreground">Smart campus ride-sharing. Verified students only.</p>
        </div>
        {[
          { h: "Product", i: ["Features", "How it works", "Pricing", "Roadmap"] },
          { h: "Company", i: ["About", "Careers", "Press", "Contact"] },
          { h: "Legal", i: ["Privacy", "Terms", "Safety", "Cookies"] },
        ].map((c) => (
          <div key={c.h}>
            <div className="text-sm font-semibold">{c.h}</div>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {c.i.map((x) => <li key={x}><a href="#" className="hover:text-foreground">{x}</a></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-10 max-w-6xl px-6 text-xs text-muted-foreground">© {new Date().getFullYear()} GreenRide AI, Inc. All rights reserved.</div>
    </footer>
  );
}

function SectionHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Badge variant="outline" className="rounded-full border-primary/30 bg-emerald-soft text-primary">{eyebrow}</Badge>
      <h2 className="mt-4 text-4xl font-black leading-tight md:text-5xl">{title}</h2>
      {subtitle && <p className="mt-3 text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
