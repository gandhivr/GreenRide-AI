import { createFileRoute } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LiveMap } from "@/components/realtime/LiveMap";
import { ShieldAlert, Phone, MapPin, Users, HeartPulse, Building2, Share2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/student/_app/sos")({
  component: SOSPage,
});

function SOSPage() {
  const [armed, setArmed] = useState(false);
  const [holding, setHolding] = useState(false);

  const trigger = () => {
    setArmed(true);
    toast.error("SOS activated", { description: "Campus security & your emergency contacts have been notified." });
  };

  return (
    <SectionPage
      title="Emergency SOS"
      subtitle="One tap notifies campus security, emergency contacts, and shares your live ride details."
      action={<Badge variant="outline" className="border-destructive/40 text-destructive">Always available</Badge>}
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        {/* Big button */}
        <div className="grid place-items-center rounded-3xl border border-border/60 bg-card p-8 shadow-elegant">
          <motion.button
            onPointerDown={() => setHolding(true)}
            onPointerUp={() => setHolding(false)}
            onPointerLeave={() => setHolding(false)}
            onClick={trigger}
            whileTap={{ scale: 0.95 }}
            className="relative grid h-64 w-64 place-items-center rounded-full text-white shadow-[0_30px_80px_-20px_rgba(239,68,68,0.6)]"
            style={{ background: "radial-gradient(circle at 30% 30%, #f87171, #dc2626 60%, #991b1b)" }}
          >
            {[0, 0.4, 0.8].map((d) => (
              <motion.span
                key={d}
                className="absolute inset-0 rounded-full border-2 border-red-400"
                animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0, 0.6] }}
                transition={{ duration: 1.8, repeat: Infinity, delay: d }}
              />
            ))}
            <motion.span
              animate={{ scale: holding ? [1, 1.1, 1] : 1 }}
              transition={{ duration: 0.6, repeat: holding ? Infinity : 0 }}
              className="relative grid place-items-center gap-2"
            >
              <ShieldAlert className="h-14 w-14" />
              <span className="text-2xl font-black tracking-widest">SOS</span>
              <span className="text-xs font-medium text-white/80">Hold or tap</span>
            </motion.span>
          </motion.button>

          <AnimatePresence>
            {armed && (
              <motion.div
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mt-6 flex items-center gap-2 rounded-full bg-destructive/10 px-4 py-2 text-xs font-semibold text-destructive"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-destructive" />
                SOS active · security notified · location shared
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <ContactRow icon={Building2} name="MIT Campus Security" phone="080 4444 1100" tone="brand" />
          <ContactRow icon={Users} name="Emergency contact — Mom" phone="+91 98456 12345" />
          <ContactRow icon={Users} name="Emergency contact — Roommate" phone="+91 90000 22219" />
          <ContactRow icon={Phone} name="Police" phone="100" tone="danger" />
          <ContactRow icon={HeartPulse} name="Medical / Ambulance" phone="108" tone="danger" />

          <div className="rounded-3xl border border-border/60 bg-card p-4 shadow-elegant">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-sm font-semibold">Live location & ride details</div>
              <Button size="sm" variant="outline" className="rounded-xl">
                <Share2 className="mr-2 h-3.5 w-3.5" /> Share
              </Button>
            </div>
            <div className="h-52"><LiveMap progress={0.45} from="North Gate" to="Main Campus" /></div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-secondary/60 p-3">
                <div className="text-muted-foreground">Driver</div>
                <div className="font-semibold">Aditi Sharma · KA-01-EV-2043</div>
              </div>
              <div className="rounded-2xl bg-secondary/60 p-3">
                <div className="text-muted-foreground">Ride</div>
                <div className="font-semibold">R1 · ETA 4 min</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SectionPage>
  );
}

function ContactRow({ icon: Icon, name, phone, tone }: { icon: any; name: string; phone: string; tone?: "brand" | "danger" }) {
  const toneCls = tone === "brand"
    ? "bg-brand-gradient text-white"
    : tone === "danger"
      ? "bg-destructive/10 text-destructive"
      : "bg-emerald-soft text-primary";
  return (
    <motion.div
      whileHover={{ y: -2 }}
      className="flex items-center gap-3 rounded-3xl border border-border/60 bg-card p-4 shadow-elegant"
    >
      <div className={`grid h-10 w-10 place-items-center rounded-2xl ${toneCls}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1">
        <div className="text-sm font-semibold">{name}</div>
        <div className="text-xs text-muted-foreground">{phone}</div>
      </div>
      <Button size="sm" className="rounded-xl bg-brand-gradient text-brand-foreground">
        <Phone className="mr-1.5 h-3.5 w-3.5" /> Call
      </Button>
    </motion.div>
  );
}
