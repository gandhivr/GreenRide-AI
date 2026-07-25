import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RIDES } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pencil, XCircle, Users, Clock } from "lucide-react";

export const Route = createFileRoute("/driver/_app/manage")({
  component: () => (
    <SectionPage title="Manage rides" subtitle="Edit, cancel, or duplicate rides you've published.">
      <div className="grid gap-4 lg:grid-cols-2">
        {RIDES.map((r, i) => (
          <div key={r.id} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">{r.date} · {r.time}</div>
                <div className="mt-1 text-lg font-bold">{r.from} → {r.to}</div>
              </div>
              <Badge className={i % 2 === 0 ? "bg-emerald-soft text-primary hover:bg-emerald-soft" : "bg-warning/15 text-warning hover:bg-warning/15"}>
                {i % 2 === 0 ? "Published" : "Filling up"}
              </Badge>
            </div>
            <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {r.seats} seats · {Math.max(1, r.seats - 1)} booked</span>
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {r.eta} ETA</span>
              <span>₹{r.price}/seat</span>
            </div>
            <div className="mt-5 flex gap-2">
              <Button size="sm" variant="outline"><Pencil className="mr-1 h-3 w-3" /> Edit</Button>
              <Button size="sm" variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10"><XCircle className="mr-1 h-3 w-3" /> Cancel</Button>
              <Button size="sm" className="ml-auto bg-brand-gradient text-brand-foreground">View passengers</Button>
            </div>
          </div>
        ))}
      </div>
    </SectionPage>
  ),
});
