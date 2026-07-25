import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RouteTimeline, SeatOccupancy } from "@/components/driver/RouteTimeline";
import { LiveMap } from "@/components/driver/LiveMap";
import { fadeUp, stagger } from "@/components/student/motion";
import { WeeklySchedule } from "@/components/ride/WeeklySchedule";
import { Play, Square, Navigation2, MapPin, Users, Clock, Star, Phone, MessageSquare, Wallet } from "lucide-react";

const TODAY = [
  { id: "t1", time: "08:15 AM", from: "North Gate", to: "Block A", pax: 3, seats: 4, price: 22, status: "current" as const },
  { id: "t2", time: "10:30 AM", from: "Library Lane", to: "Innovation Hub", pax: 2, seats: 3, price: 25, status: "upcoming" as const },
  { id: "t3", time: "01:20 PM", from: "Sports Complex", to: "South Gate", pax: 4, seats: 4, price: 18, status: "upcoming" as const },
  { id: "t4", time: "05:45 PM", from: "Block A", to: "North Gate", pax: 2, seats: 4, price: 22, status: "upcoming" as const },
];

const PASSENGERS = [
  { name: "Ananya Iyer", avatar: "AI", seat: 1, rating: 4.9, pickup: "North Gate", hue: 158 },
  { name: "Rohan Verma", avatar: "RV", seat: 2, rating: 4.8, pickup: "North Gate", hue: 220 },
  { name: "Priya Nair", avatar: "PN", seat: 3, rating: 5.0, pickup: "Library Lane", hue: 290 },
];

export const Route = createFileRoute("/driver/_app/today")({
  component: TodayPage,
});

function TodayPage() {
  const [active, setActive] = useState(TODAY[0]);
  const [started, setStarted] = useState(true);

  return (
    <SectionPage
      title="Today's route"
      subtitle="Live navigation, passengers, and schedule at a glance."
      action={<Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">4 rides · ₹340 potential</Badge>}
    >
      <motion.div variants={stagger()} initial="hidden" animate="show" className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <motion.div variants={fadeUp} className="space-y-6">
          <LiveMap pickup={active.from} drop={active.to} progress={started ? 0.42 : 0.02} />

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">Active ride</div>
                <div className="mt-1 text-lg font-bold flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> {active.from} → {active.to}</div>
              </div>
              <div className="flex gap-2">
                {started ? (
                  <Button size="sm" variant="outline" className="border-destructive/30 text-destructive" onClick={() => setStarted(false)}>
                    <Square className="mr-1 h-3 w-3" /> End ride
                  </Button>
                ) : (
                  <Button size="sm" className="bg-brand-gradient text-brand-foreground shadow-glow" onClick={() => setStarted(true)}>
                    <Play className="mr-1 h-3 w-3" /> Start ride
                  </Button>
                )}
                <Button size="sm" variant="outline"><Navigation2 className="mr-1 h-3 w-3" /> Navigate</Button>
              </div>
            </div>
            <div className="mt-5 grid gap-6 md:grid-cols-[1fr_auto]">
              <RouteTimeline
                stops={[
                  { label: "North Gate Hostel", sub: "Ananya + Rohan boarded", time: "08:15", pax: 2, kind: "pickup", status: started ? "done" : "current" },
                  { label: "Library Lane", sub: "Priya waiting", time: "08:20", pax: 1, kind: "stop", status: started ? "current" : "pending" },
                  { label: "Main Campus — Block A", sub: "Final drop", time: "08:27", kind: "drop", status: "pending" },
                ]}
              />
              <div className="flex flex-col gap-3">
                <div className="rounded-2xl bg-secondary/40 p-4">
                  <div className="text-xs text-muted-foreground">Seat occupancy</div>
                  <div className="mt-2"><SeatOccupancy total={active.seats} filled={active.pax} /></div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/40 p-3 text-center text-xs">
                  <div><Clock className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">12 min</div><div className="text-muted-foreground">ETA</div></div>
                  <div><Wallet className="mx-auto h-4 w-4 text-primary" /><div className="mt-1 font-bold">₹{active.pax * active.price}</div><div className="text-muted-foreground">Earn</div></div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Passengers on board</div>
            <div className="mt-4 space-y-3">
              {PASSENGERS.map((p) => (
                <div key={p.name} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-secondary/30 p-3">
                  <div className="grid h-11 w-11 place-items-center rounded-full text-xs font-bold text-white shadow-glow" style={{ background: `conic-gradient(from 210deg, oklch(0.7 0.17 ${p.hue}), oklch(0.55 0.17 ${(p.hue + 40) % 360}))` }}>{p.avatar}</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{p.name}</div>
                    <div className="text-xs text-muted-foreground">Seat {p.seat} · {p.pickup}</div>
                  </div>
                  <div className="flex items-center gap-1 text-xs"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {p.rating}</div>
                  <Button size="icon" variant="outline" className="h-8 w-8"><Phone className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="outline" className="h-8 w-8"><MessageSquare className="h-3.5 w-3.5" /></Button>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="space-y-4">
          <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="text-sm font-semibold">Today's schedule</div>
            <div className="mt-4 space-y-2">
              {TODAY.map((t) => {
                const on = t.id === active.id;
                return (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => setActive(t)}
                    className={`w-full rounded-2xl border p-4 text-left transition-all ${on ? "border-primary bg-emerald-soft shadow-glow" : "border-border/60 bg-card hover:border-primary/40"}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold">{t.time}</div>
                      {t.status === "current" ? (
                        <Badge className="bg-primary text-primary-foreground animate-pulse">Live</Badge>
                      ) : (
                        <Badge variant="outline">Upcoming</Badge>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{t.from} → {t.to}</div>
                    <div className="mt-2 text-[11px] text-muted-foreground">{t.pax}/{t.seats} seats · ₹{t.pax * t.price}</div>
                  </button>
                );
              })}
            </div>
          </div>
          <WeeklySchedule />
        </motion.div>
      </motion.div>
    </SectionPage>
  );
}