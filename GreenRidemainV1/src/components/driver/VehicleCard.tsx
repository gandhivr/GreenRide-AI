import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Car, Bike, ShieldCheck, AlertCircle, FileText, Pencil, HardHat } from "lucide-react";
import { fadeUp } from "@/components/student/motion";

export type VehicleItem = {
  id: string;
  name: string;
  plate: string;
  type: "EV Car" | "E-scooter" | "Bike";
  status: "Verified" | "Under review" | "Expired";
  primary?: boolean;
  insurance: string;
  helmet: boolean;
  registration: string;
  hue: number;
};

export function VehicleCard({ v, onEdit, onSetPrimary }: { v: VehicleItem; onEdit?: () => void; onSetPrimary?: () => void }) {
  const Icon = v.type === "EV Car" ? Car : Bike;
  const verified = v.status === "Verified";
  return (
    <motion.div variants={fadeUp} className="group overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant transition-all hover:-translate-y-1 hover:shadow-glow">
      <div
        className="relative h-36 overflow-hidden"
        style={{ background: `linear-gradient(135deg, oklch(0.78 0.14 ${v.hue}), oklch(0.55 0.18 ${(v.hue + 30) % 360}))` }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.35),transparent_60%)]" />
        <Icon className="absolute right-4 bottom-2 h-24 w-24 text-white/90 drop-shadow-lg transition-transform group-hover:scale-110" />
        <div className="absolute left-4 top-4 flex items-center gap-2">
          {v.primary && <Badge className="bg-white/90 text-primary hover:bg-white">Primary</Badge>}
          <Badge className={verified ? "bg-white/90 text-primary" : "bg-white/90 text-warning"}>
            {verified ? <ShieldCheck className="mr-1 h-3 w-3" /> : <AlertCircle className="mr-1 h-3 w-3" />} {v.status}
          </Badge>
        </div>
        <div className="absolute bottom-3 left-4 text-white">
          <div className="text-xs uppercase tracking-widest text-white/80">{v.type}</div>
          <div className="text-xl font-black leading-tight">{v.name}</div>
        </div>
      </div>
      <div className="p-5">
        <div className="rounded-2xl border border-border/60 bg-secondary/40 px-3 py-2 text-center font-mono text-sm font-bold tracking-widest">
          {v.plate}
        </div>
        <div className="mt-4 space-y-2 text-xs">
          <Row icon={<FileText className="h-3.5 w-3.5 text-primary" />} label="Registration" value={v.registration} />
          <Row icon={<ShieldCheck className="h-3.5 w-3.5 text-primary" />} label="Insurance" value={v.insurance} />
          <Row icon={<HardHat className="h-3.5 w-3.5 text-primary" />} label="Helmet on-board" value={v.helmet ? "Yes · 2 helmets" : "Not provided"} />
        </div>
        <div className="mt-5 flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={onEdit}>
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
          {!v.primary && (
            <Button size="sm" className="flex-1 bg-brand-gradient text-brand-foreground" onClick={onSetPrimary}>
              Set primary
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-muted-foreground">{icon} {label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}