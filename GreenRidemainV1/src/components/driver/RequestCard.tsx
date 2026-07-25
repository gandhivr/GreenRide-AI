import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, X, Star, MapPin, Navigation, Sparkles, ShieldCheck, Ruler } from "lucide-react";
import { fadeUp } from "@/components/student/motion";

export type RequestItem = {
  id: string;
  name: string;
  avatar: string;
  photoHue: number;
  college: string;
  from: string;
  to: string;
  distanceKm: number;
  trust: number;
  aiMatch: number;
  rating: number;
  time: string;
  note?: string;
};

export function RequestCard({ r, onAccept, onReject }: { r: RequestItem; onAccept?: () => void; onReject?: () => void }) {
  return (
    <motion.div
      variants={fadeUp}
      className="rounded-3xl border border-border/60 bg-card p-5 shadow-elegant transition-all hover:-translate-y-0.5 hover:shadow-glow"
    >
      <div className="flex flex-wrap items-start gap-4">
        <div
          className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-sm font-bold text-white shadow-glow"
          style={{ background: `conic-gradient(from 210deg, oklch(0.7 0.17 ${r.photoHue}), oklch(0.55 0.17 ${(r.photoHue + 40) % 360}))` }}
        >
          {r.avatar}
          <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-primary text-[10px] text-white ring-2 ring-card">
            <ShieldCheck className="h-3 w-3" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-sm font-semibold">{r.name}</div>
            <Badge variant="outline" className="border-border/60 bg-secondary/40 text-[10px]">{r.college}</Badge>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {r.rating.toFixed(1)}
            </div>
          </div>
          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
            <div className="flex items-center gap-2"><MapPin className="h-3 w-3 text-primary" /> {r.from}</div>
            <div className="flex items-center gap-2"><Navigation className="h-3 w-3 text-info" /> {r.to}</div>
          </div>
          {r.note && <div className="mt-2 rounded-xl bg-secondary/40 px-3 py-2 text-xs italic text-muted-foreground">"{r.note}"</div>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">
            <Sparkles className="mr-1 h-3 w-3" /> {r.aiMatch}% match
          </Badge>
          <Badge variant="outline" className="border-primary/30 text-primary">Trust {r.trust}</Badge>
          <div className="text-[11px] text-muted-foreground flex items-center gap-1"><Ruler className="h-3 w-3" /> {r.distanceKm} km</div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
        <div className="text-xs text-muted-foreground">Requested pickup · <span className="font-semibold text-foreground">{r.time}</span></div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="border-destructive/30 text-destructive hover:bg-destructive/10" onClick={onReject}>
            <X className="mr-1 h-3.5 w-3.5" /> Reject
          </Button>
          <Button size="sm" className="bg-brand-gradient text-brand-foreground shadow-glow" onClick={onAccept}>
            <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Accept
          </Button>
        </div>
      </div>
    </motion.div>
  );
}