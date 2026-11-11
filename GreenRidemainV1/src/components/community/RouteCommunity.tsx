import { motion } from "framer-motion";
import { Users, Car, Megaphone, MessageSquare, Plus, ArrowRight } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const CHAT = [
  { who: "Aditi S.", msg: "Leaving Gota gate at 8:20 — 2 seats!", t: "2m", tone: "text-primary" },
  { who: "Rohit K.", msg: "Anyone at LJ around 6? Coming back to Gota.", t: "8m", tone: "text-sky-600" },
  { who: "Priya V.", msg: "Rain expected near campus — carry umbrellas", t: "17m", tone: "text-amber-600" },
];

const ANN = [
  { title: "New pickup zone", body: "Safe pickup zone activated near LJ Metro Gate 2.", tone: "bg-primary/15 text-primary" },
  { title: "Fest weekend surge", body: "Extra rides Fri–Sun for Nirma-fest attendees.", tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
];

export function RouteCommunity({
  name = "Gota ↔ LJ Community",
  drivers = 12,
  students = 84,
}: { name?: string; drivers?: number; students?: number }) {
  return (
    <GlassCard className="relative">
      <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Route Community</div>
          <h3 className="mt-1 text-2xl font-black tracking-tight">{name}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge className="gap-1 bg-emerald-soft text-primary hover:bg-emerald-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" /> {drivers} drivers online
            </Badge>
            <Badge variant="outline" className="gap-1">
              <Users className="h-3 w-3" /> {students} students
            </Badge>
          </div>
        </div>
        <div className="flex gap-2">
          <Button className="gap-1.5 bg-brand-gradient text-brand-foreground shadow-glow">
            <Users className="h-4 w-4" /> Join
          </Button>
          <Button variant="outline" className="gap-1.5">
            <Plus className="h-4 w-4" /> Create ride
          </Button>
        </div>
      </div>

      <div className="relative mt-6 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <Megaphone className="h-3 w-3" /> Announcements
          </div>
          <div className="space-y-2">
            {ANN.map((a, i) => (
              <motion.div
                key={a.title}
                initial={{ opacity: 0, x: -8 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="rounded-2xl border border-border/50 bg-card/70 p-3 backdrop-blur-md"
              >
                <div className="flex items-center gap-2">
                  <div className={`grid h-7 w-7 place-items-center rounded-lg ${a.tone}`}>
                    <Megaphone className="h-3.5 w-3.5" />
                  </div>
                  <div className="text-sm font-semibold">{a.title}</div>
                </div>
                <p className="mt-1 pl-9 text-xs text-muted-foreground">{a.body}</p>
              </motion.div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <MessageSquare className="h-3 w-3" /> Community chat
          </div>
          <div className="rounded-2xl border border-border/50 bg-card/70 p-3 backdrop-blur-md">
            <div className="space-y-2.5">
              {CHAT.map((c, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06 }}
                  className="flex items-start gap-2.5"
                >
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-gradient text-[10px] font-bold text-white">
                    {c.who.split(" ").map((w) => w[0]).join("")}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-baseline gap-2">
                      <div className={`text-xs font-semibold ${c.tone}`}>{c.who}</div>
                      <div className="text-[10px] text-muted-foreground">{c.t}</div>
                    </div>
                    <div className="text-xs text-foreground/90">{c.msg}</div>
                  </div>
                </motion.div>
              ))}
            </div>
            <Button variant="ghost" size="sm" className="mt-2 w-full text-xs">
              Open full chat <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </div>
        </div>
      </div>

      <div className="relative mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-secondary/60 p-3 text-center text-xs">
        <div><Car className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">{drivers}</div><div className="text-muted-foreground">Drivers</div></div>
        <div><Users className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">{students}</div><div className="text-muted-foreground">Students</div></div>
        <div><MessageSquare className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">42</div><div className="text-muted-foreground">Messages</div></div>
      </div>
    </GlassCard>
  );
}
