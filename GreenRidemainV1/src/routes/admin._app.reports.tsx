import {AnalyticsPage} from './admin._app.analytics';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RIDES } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, Download } from "lucide-react";

export const Route = createFileRoute("/admin/_app/reports")({
  component: () => true ? <AnalyticsPage/> : (
    <SectionPage title="Ride reports" subtitle="Detailed ride logs available for audit and export." action={<Button variant="outline"><Download className="mr-1 h-4 w-4" /> Export CSV</Button>}>
      <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
        <div className="grid grid-cols-[1fr_1fr_140px_120px_100px] border-b border-border/60 bg-secondary/40 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          <div>Driver</div><div>Route</div><div>Time</div><div>Status</div><div>Action</div>
        </div>
        {RIDES.concat(RIDES, RIDES).map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_140px_120px_100px] items-center border-b border-border/60 px-5 py-4 text-sm last:border-b-0">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-brand-gradient text-[10px] font-bold text-white">{r.avatar}</div>
              <div>{r.driver}</div>
            </div>
            <div className="text-xs">{r.from} → {r.to}</div>
            <div className="text-xs">{r.date} · {r.time}</div>
            <div><Badge className={i % 4 === 0 ? "bg-warning/15 text-warning hover:bg-warning/15" : "bg-emerald-soft text-primary hover:bg-emerald-soft"}>{i % 4 === 0 ? "Flagged" : "Completed"}</Badge></div>
            <Button size="sm" variant="ghost"><FileText className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
    </SectionPage>
  ),
});
