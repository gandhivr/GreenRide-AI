import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { RIDES } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, MapPin, Navigation, Star } from "lucide-react";

export const Route = createFileRoute("/app/bookings")({
  component: Bookings,
});

function Bookings() {
  const upcoming = RIDES.slice(0, 2);
  const past = RIDES.slice(2);
  return (
    <div className="space-y-8">
      <PageHeader title="My bookings" subtitle="Your confirmed and past campus rides." />
      <Section title="Upcoming" rides={upcoming} upcoming />
      <Section title="Past rides" rides={past} />
    </div>
  );
}

function Section({ title, rides, upcoming }: { title: string; rides: typeof RIDES; upcoming?: boolean }) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="text-sm font-semibold">{title}</div>
        <Badge variant="outline">{rides.length} rides</Badge>
      </div>
      <div className="space-y-3">
        {rides.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-5 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-sm font-bold text-white">{r.avatar}</div>
            <div className="min-w-[180px] flex-1">
              <div className="font-semibold">{r.driver}</div>
              <div className="text-xs text-muted-foreground">{r.vehicle} · {r.plate}</div>
            </div>
            <div className="hidden text-sm md:block">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3 w-3 text-primary" /> {r.from}</div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Navigation className="h-3 w-3 text-info" /> {r.to}</div>
            </div>
            <div className="text-center">
              <div className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> {r.time}</div>
              <div className="text-sm font-bold">{r.date}</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-black">₹{r.price}</div>
              {upcoming ? (
                <Button size="sm" variant="outline" className="mt-1">Cancel</Button>
              ) : (
                <div className="mt-1 flex items-center gap-1 text-xs text-primary"><Star className="h-3 w-3 fill-primary" /> {r.rating}</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
