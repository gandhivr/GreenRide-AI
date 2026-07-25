import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { RIDES } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Star, Leaf, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/app/history")({
  component: History,
});

function History() {
  return (
    <div className="space-y-8">
      <PageHeader title="Ride history" subtitle="Every trip, receipt and CO₂ record." action={<Button variant="outline"><Download className="mr-1 h-4 w-4" /> Export</Button>} />

      <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50 text-xs uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-5 py-3 text-left">Ride</th>
              <th className="px-5 py-3 text-left">Route</th>
              <th className="px-5 py-3 text-left">Date</th>
              <th className="px-5 py-3 text-right">CO₂ saved</th>
              <th className="px-5 py-3 text-right">Fare</th>
              <th className="px-5 py-3 text-right">Rating</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {[...RIDES, ...RIDES].map((r, i) => (
              <tr key={i} className="hover:bg-secondary/30">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{r.avatar}</div>
                    <div>
                      <div className="font-medium">{r.driver}</div>
                      <div className="text-xs text-muted-foreground">{r.vehicle}</div>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3">
                  <div className="text-xs">{r.from}</div>
                  <div className="text-xs text-muted-foreground">→ {r.to}</div>
                </td>
                <td className="px-5 py-3 text-xs">{r.date} · {r.time}</td>
                <td className="px-5 py-3 text-right">
                  <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft"><Leaf className="mr-1 h-3 w-3" /> 1.2 kg</Badge>
                </td>
                <td className="px-5 py-3 text-right font-bold">₹{r.price}</td>
                <td className="px-5 py-3 text-right">
                  <span className="inline-flex items-center gap-1 text-xs"><Star className="h-3 w-3 fill-primary text-primary" /> {r.rating}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
