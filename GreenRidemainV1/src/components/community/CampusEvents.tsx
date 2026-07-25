import { motion } from "framer-motion";
import { Calendar, Code2, PartyPopper, Trophy, Car, ArrowRight } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Event = {
  title: string;
  kind: "Hackathon" | "Festival" | "Sports";
  date: string;
  loc: string;
  drivers: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
};

const EVENTS: Event[] = [
  { title: "HackNirma 26.0", kind: "Hackathon", date: "Fri · 8:00 AM", loc: "Nirma Univ, Auditorium A", drivers: 6, icon: Code2, tone: "from-indigo-500 to-sky-500" },
  { title: "Sabarmati Fest", kind: "Festival", date: "Sat · 5:30 PM", loc: "Sabarmati Riverfront", drivers: 12, icon: PartyPopper, tone: "from-fuchsia-500 to-rose-500" },
  { title: "Inter-Campus Cricket", kind: "Sports", date: "Sun · 3:00 PM", loc: "MIT Ground · Block C", drivers: 4, icon: Trophy, tone: "from-amber-500 to-orange-500" },
];

export function CampusEvents() {
  return (
    <GlassCard className="relative">
      <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-fuchsia-500/15 blur-3xl" />
      <div className="relative flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Campus Events</div>
          <h3 className="mt-1 text-2xl font-black">Upcoming this week</h3>
        </div>
        <Badge className="gap-1 bg-brand-gradient text-white hover:bg-brand-gradient">
          <Calendar className="h-3 w-3" /> Jul 22 – 28
        </Badge>
      </div>

      <div className="relative mt-5 grid gap-3 md:grid-cols-3">
        {EVENTS.map((e, i) => {
          const Icon = e.icon;
          return (
            <motion.div
              key={e.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06, duration: 0.4 }}
              className="group relative overflow-hidden rounded-2xl border border-border/50 bg-card/70 p-4 backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-primary/40"
            >
              <div className={`absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br ${e.tone} opacity-30 blur-2xl`} />
              <div className={`relative grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br ${e.tone} text-white shadow-glow`}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="relative mt-3 text-[10px] font-semibold uppercase tracking-widest text-primary">{e.kind}</div>
              <div className="relative text-sm font-bold">{e.title}</div>
              <div className="relative text-xs text-muted-foreground">{e.date}</div>
              <div className="relative text-[11px] text-muted-foreground">{e.loc}</div>
              <div className="relative mt-3 flex items-center justify-between rounded-xl bg-secondary/60 p-2 text-xs">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Car className="h-3 w-3 text-primary" /> {e.drivers} drivers
                </span>
                <Button size="sm" variant="ghost" className="h-6 gap-1 text-[11px] text-primary">
                  Need ride? <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </GlassCard>
  );
}
