import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RIDES } from "@/lib/greenride-data";
import { MapPin, Navigation, Clock, XCircle, MessageSquare, Phone, ArrowRight, Ticket, Car } from "lucide-react";
import { BookingStatusTimeline, type BookingStatus } from "@/components/student/BookingStatusTimeline";
import { fadeUp, stagger } from "@/components/student/motion";

const STATUS_MAP: BookingStatus[] = ["confirmed", "waiting", "accepted", "rejected"];

export const Route = createFileRoute("/student/_app/bookings")({
  component: Bookings,
});

function Bookings() {
  const bookings = RIDES.map((r, i) => ({ ...r, status: STATUS_MAP[i % STATUS_MAP.length] }));

  const groups = {
    active: bookings.filter((b) => b.status !== "rejected" && b.status !== "cancelled"),
    past: bookings.slice(1, 3),
    cancelled: bookings.filter((b) => b.status === "rejected" || b.status === "cancelled"),
  };

  return (
    <SectionPage
      title="My bookings"
      subtitle="Track every ride from request to drop-off — with live status."
      action={<Link to="/student/find"><Button className="bg-brand-gradient text-brand-foreground shadow-glow"><Ticket className="mr-1 h-4 w-4" /> Book a new ride</Button></Link>}
    >
      <Tabs defaultValue="active">
        <TabsList className="rounded-2xl">
          <TabsTrigger value="active">Active ({groups.active.length})</TabsTrigger>
          <TabsTrigger value="past">Past</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled ({groups.cancelled.length})</TabsTrigger>
        </TabsList>

        {(["active", "past", "cancelled"] as const).map((k) => (
          <TabsContent key={k} value={k} className="mt-6">
            <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="space-y-4">
              {(k === "active" ? groups.active : k === "past" ? groups.past : groups.cancelled).map((b) => (
                <motion.div
                  variants={fadeUp}
                  key={b.id + b.status}
                  className="grid gap-6 rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:grid-cols-[1.4fr_1fr]"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{b.avatar}</div>
                      <div>
                        <div className="text-sm font-semibold">{b.driver} · {b.vehicle}</div>
                        <div className="text-xs text-muted-foreground">{b.plate}</div>
                      </div>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-2xl bg-secondary/40 p-3">
                        <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground"><MapPin className="h-3 w-3 text-primary" /> Pickup</div>
                        <div className="mt-0.5 font-medium">{b.from}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> {b.time}</div>
                      </div>
                      <div className="rounded-2xl bg-secondary/40 p-3">
                        <div className="flex items-center gap-1 text-[11px] uppercase tracking-widest text-muted-foreground"><Navigation className="h-3 w-3 text-info" /> Drop</div>
                        <div className="mt-0.5 font-medium">{b.to}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1"><Car className="h-3 w-3" /> {b.distance}</div>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link to="/student/ride/$id" params={{ id: b.id }}>
                        <Button size="sm" className="bg-brand-gradient text-brand-foreground">Track live <ArrowRight className="ml-1 h-3.5 w-3.5" /></Button>
                      </Link>
                      <Button size="sm" variant="outline"><MessageSquare className="mr-1 h-3.5 w-3.5" /> Message</Button>
                      <Button size="sm" variant="outline"><Phone className="mr-1 h-3.5 w-3.5" /> Call</Button>
                      <Button size="sm" variant="outline" className="text-destructive"><XCircle className="mr-1 h-3.5 w-3.5" /> Cancel</Button>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-border/60 bg-secondary/30 p-4">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Status timeline</div>
                    <BookingStatusTimeline status={b.status} />
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </TabsContent>
        ))}
      </Tabs>
    </SectionPage>
  );
}

function StatusBadge({ status }: { status: BookingStatus }) {
  const map: Record<BookingStatus, string> = {
    confirmed: "bg-emerald-soft text-primary hover:bg-emerald-soft",
    accepted: "bg-emerald-soft text-primary hover:bg-emerald-soft",
    waiting: "bg-warning/15 text-warning hover:bg-warning/15",
    requested: "bg-warning/15 text-warning hover:bg-warning/15",
    rejected: "bg-destructive/15 text-destructive hover:bg-destructive/15",
    cancelled: "bg-muted text-muted-foreground hover:bg-muted",
  };
  return <Badge className={`ml-auto ${map[status]}`}>{status[0].toUpperCase() + status.slice(1)}</Badge>;
}