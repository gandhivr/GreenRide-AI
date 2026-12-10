import {BookingWorkspace} from '@/components/ride/BookingWorkspace';
import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RIDES } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RideReplay } from "@/components/ride/RideReplay";

import { Star, Leaf, Download, MapPin, Navigation, Clock, XCircle, CheckCircle2, CalendarClock, PlayCircle } from "lucide-react";
import { fadeUp, stagger } from "@/components/student/motion";

export const Route = createFileRoute("/student/_app/history")({
  component: BookingWorkspace,
});

type Kind = "upcoming" | "completed" | "cancelled" | "rejected";

function History() {
  const [replay, setReplay] = useState<null | { from: string; to: string; driver: string }>(null);
  const rows = RIDES.concat(RIDES).map((r, i) => {
    const kind: Kind = i < 2 ? "upcoming" : i < 5 ? "completed" : i < 6 ? "cancelled" : "rejected";
    return { ...r, kind, key: `${r.id}-${i}` };
  });

  return (
    <SectionPage
      title="Ride history"
      subtitle="Every trip you've taken, and the CO₂ you helped save."
      action={
        <Button variant="outline" size="sm">
          <Download className="mr-1 h-4 w-4" /> Download summary
        </Button>
      }
    >
      <Tabs defaultValue="all">
        <TabsList className="rounded-2xl">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
        </TabsList>

        {["all", "upcoming", "completed", "cancelled", "rejected"].map((tab) => (
          <TabsContent key={tab} value={tab} className="mt-6">
            <motion.ol variants={stagger(0.05)} initial="hidden" animate="show" className="relative space-y-4 pl-8">
              <span className="absolute left-3 top-3 bottom-3 w-px bg-border" aria-hidden />
              {rows
                .filter((r) => tab === "all" || r.kind === tab)
                .map((r) => (
                  <motion.li variants={fadeUp} key={r.key} className="relative">
                    <KindDot kind={r.kind} />
                    <div className="grid gap-3 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant md:grid-cols-[auto_1fr_auto]">
                      <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{r.avatar}</div>
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-semibold">{r.driver}</div>
                          <KindBadge kind={r.kind} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1"><MapPin className="h-3 w-3 text-primary" /> {r.from}</span>
                          <span className="flex items-center gap-1"><Navigation className="h-3 w-3 text-info" /> {r.to}</span>
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {r.date} · {r.time}</span>
                          <span className="flex items-center gap-1 text-primary"><Leaf className="h-3 w-3" /> CO₂ estimate in your carbon log</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 md:justify-end">
                        {r.kind === "completed" && (
                          <div className="flex items-center gap-0.5 text-xs">
                            {Array.from({ length: 5 }).map((_, s) => (
                              <Star key={s} className={`h-3 w-3 ${s < Math.round(r.rating) ? "fill-yellow-400 text-yellow-400" : "text-muted"}`} />
                            ))}
                          </div>
                        )}
                        {r.kind === "completed" && (
                          <Button size="sm" variant="outline" onClick={() => setReplay({ from: r.from, to: r.to, driver: r.driver })}>
                            <PlayCircle className="mr-1 h-4 w-4" /> Replay
                          </Button>
                        )}
                        <Button size="sm" variant="outline">Details</Button>
                        {r.kind !== "cancelled" && r.kind !== "rejected" && (
                          <Button size="sm" className="bg-brand-gradient text-brand-foreground">Rebook</Button>
                        )}
                      </div>
                    </div>
                  </motion.li>
                ))}
            </motion.ol>
          </TabsContent>
        ))}
      </Tabs>

      <Dialog open={!!replay} onOpenChange={(o) => !o && setReplay(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Ride replay · {replay?.driver}</DialogTitle></DialogHeader>
          {replay && <RideReplay from={replay.from} to={replay.to} />}
        </DialogContent>
      </Dialog>
    </SectionPage>
  );
}

function KindDot({ kind }: { kind: Kind }) {
  const map: Record<Kind, { cls: string; icon: React.ReactNode }> = {
    upcoming: { cls: "bg-brand-gradient text-white", icon: <CalendarClock className="h-3.5 w-3.5" /> },
    completed: { cls: "bg-primary text-primary-foreground", icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
    cancelled: { cls: "bg-muted text-muted-foreground", icon: <XCircle className="h-3.5 w-3.5" /> },
    rejected: { cls: "bg-destructive text-destructive-foreground", icon: <XCircle className="h-3.5 w-3.5" /> },
  };
  return (
    <span className={`absolute -left-8 top-3 grid h-6 w-6 place-items-center rounded-full ring-4 ring-background ${map[kind].cls}`}>
      {map[kind].icon}
    </span>
  );
}

function KindBadge({ kind }: { kind: Kind }) {
  const map: Record<Kind, string> = {
    upcoming: "bg-emerald-soft text-primary hover:bg-emerald-soft",
    completed: "bg-secondary text-foreground hover:bg-secondary",
    cancelled: "bg-muted text-muted-foreground hover:bg-muted",
    rejected: "bg-destructive/15 text-destructive hover:bg-destructive/15",
  };
  return <Badge className={map[kind]}>{kind[0].toUpperCase() + kind.slice(1)}</Badge>;
}