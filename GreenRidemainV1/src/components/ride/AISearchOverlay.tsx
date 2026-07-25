import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, ShieldCheck, Leaf, Zap } from "lucide-react";

const LINES = [
  "Scanning nearby verified drivers…",
  "Matching gender & safety preferences…",
  "Optimizing for lowest CO₂ per seat…",
  "Ranking by trust score and ETA…",
];

export function AISearchOverlay({ open }: { open: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 grid place-items-center bg-background/80 backdrop-blur"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.98, opacity: 0 }}
            className="relative w-[min(92vw,440px)] overflow-hidden rounded-3xl border border-border/60 bg-card p-8 text-center shadow-elegant"
          >
            {/* Radar pulse */}
            <div className="relative mx-auto grid h-32 w-32 place-items-center">
              {[0, 0.6, 1.2].map((d) => (
                <motion.span
                  key={d}
                  className="absolute inset-0 rounded-full border-2 border-primary/40"
                  animate={{ scale: [0.6, 1.4], opacity: [0.6, 0] }}
                  transition={{ duration: 2, repeat: Infinity, delay: d }}
                />
              ))}
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "conic-gradient(from 0deg, transparent 0deg, rgba(16,185,129,0.35) 60deg, transparent 120deg)",
                  maskImage: "radial-gradient(circle, black 55%, transparent 60%)",
                  WebkitMaskImage: "radial-gradient(circle, black 55%, transparent 60%)",
                }}
              />
              <div className="relative grid h-16 w-16 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
                <Sparkles className="h-7 w-7" />
              </div>
            </div>

            <div className="mt-6 text-lg font-bold">GreenRide AI is finding matches</div>
            <RotatingLines />

            <div className="mt-6 grid grid-cols-3 gap-2 text-[11px]">
              <Chip icon={<ShieldCheck className="h-3 w-3" />} label="Verified" />
              <Chip icon={<Leaf className="h-3 w-3" />} label="Green" />
              <Chip icon={<Zap className="h-3 w-3" />} label="Fastest ETA" />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Chip({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center justify-center gap-1 rounded-full border border-border/60 bg-secondary/50 px-2 py-1">
      {icon} {label}
    </div>
  );
}

function RotatingLines() {
  return (
    <div className="mt-2 h-5 overflow-hidden">
      <motion.div
        animate={{ y: [0, -20, -40, -60, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
        className="flex flex-col text-sm text-muted-foreground"
      >
        {LINES.map((l) => <span key={l} className="h-5 leading-5">{l}</span>)}
        <span className="h-5 leading-5">{LINES[0]}</span>
      </motion.div>
    </div>
  );
}
