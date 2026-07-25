import { useRef } from "react";
import { motion } from "framer-motion";
import { Award, Download, Leaf, Trees, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/premium/GlassCard";

export function GreenCertificate({
  name = "Ananya Iyer",
  co2 = 150,
  trees = 7,
}: { name?: string; co2?: number; trees?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  const download = () => {
    const svg = buildSvg({ name, co2, trees });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `greenride-certificate-${name.replace(/\s+/g, "-").toLowerCase()}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <GlassCard className="relative overflow-hidden">
      <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
      <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />

      <div className="relative flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-primary">Green Certificate</div>
          <h3 className="mt-1 text-xl font-black">Your certified impact</h3>
        </div>
        <Button onClick={download} className="gap-2 bg-brand-gradient text-brand-foreground shadow-glow">
          <Download className="h-4 w-4" /> Download
        </Button>
      </div>

      <motion.div
        ref={ref}
        initial={{ opacity: 0, scale: 0.97 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative mt-6 overflow-hidden rounded-3xl border-2 border-primary/30 bg-gradient-to-br from-emerald-soft via-white to-sky-100 p-8 text-foreground shadow-elegant dark:from-emerald-soft/40 dark:via-card dark:to-sky-500/10"
      >
        <div className="pointer-events-none absolute inset-0 opacity-40 [background:repeating-linear-gradient(45deg,transparent_0_18px,color-mix(in_oklab,var(--color-primary)_8%,transparent)_18px_19px)]" />
        <div className="pointer-events-none absolute -right-10 top-6 rotate-12 text-[10px] font-black uppercase tracking-[0.4em] text-primary/40">
          Certified · GreenRide.AI
        </div>

        <div className="relative flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Certificate of Impact</div>
            <div className="text-sm font-bold text-primary">GreenRide.AI · 2026</div>
          </div>
        </div>

        <div className="relative mt-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1 text-xs font-semibold text-primary backdrop-blur dark:bg-white/[0.06]">
            <Sparkles className="h-3.5 w-3.5" /> Congratulations
          </div>
          <h2 className="mt-4 font-serif text-3xl font-black tracking-tight md:text-4xl">{name}</h2>
          <p className="mt-2 text-sm text-muted-foreground">You reduced</p>
          <div className="mt-2 text-5xl font-black text-primary md:text-6xl">
            {co2} kg CO<sub>2</sub>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Equivalent to planting</p>
          <div className="mt-1 flex items-center justify-center gap-2 text-2xl font-black">
            <Trees className="h-6 w-6 text-primary" /> {trees} Trees
          </div>
        </div>

        <div className="relative mt-8 flex items-end justify-between">
          <div>
            <div className="h-px w-40 bg-foreground/40" />
            <div className="mt-1 text-[10px] uppercase tracking-widest text-muted-foreground">Issued · Jul 2026</div>
          </div>
          <div className="grid h-14 w-14 place-items-center rounded-full border-2 border-primary/40 bg-white/60 text-primary backdrop-blur dark:bg-white/[0.06]">
            <Leaf className="h-6 w-6" />
          </div>
          <div className="text-right">
            <div className="h-px w-40 bg-foreground/40" />
            <div className="mt-1 text-[10px] uppercase tracking-widest text-muted-foreground">GreenRide.AI Verified</div>
          </div>
        </div>
      </motion.div>
    </GlassCard>
  );
}

function buildSvg({ name, co2, trees }: { name: string; co2: number; trees: number }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d1fae5"/>
      <stop offset="0.5" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#e0f2fe"/>
    </linearGradient>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#10b981"/>
      <stop offset="1" stop-color="#0ea5e9"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#bg)"/>
  <rect x="30" y="30" width="1140" height="740" rx="32" fill="none" stroke="url(#brand)" stroke-width="4"/>
  <text x="600" y="140" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#059669" letter-spacing="6">GREENRIDE.AI · CERTIFICATE OF IMPACT</text>
  <text x="600" y="230" text-anchor="middle" font-family="Inter, sans-serif" font-size="22" fill="#475569">Congratulations</text>
  <text x="600" y="320" text-anchor="middle" font-family="Georgia, serif" font-size="72" font-weight="900" fill="#0f172a">${escapeXml(name)}</text>
  <text x="600" y="380" text-anchor="middle" font-family="Inter, sans-serif" font-size="22" fill="#475569">You reduced</text>
  <text x="600" y="490" text-anchor="middle" font-family="Inter, sans-serif" font-size="110" font-weight="900" fill="url(#brand)">${co2} kg CO₂</text>
  <text x="600" y="560" text-anchor="middle" font-family="Inter, sans-serif" font-size="22" fill="#475569">Equivalent to planting ${trees} Trees</text>
  <text x="180" y="720" font-family="Inter, sans-serif" font-size="14" fill="#64748b">Issued · Jul 2026</text>
  <text x="1020" y="720" text-anchor="end" font-family="Inter, sans-serif" font-size="14" fill="#64748b">GreenRide.AI Verified</text>
</svg>`;
}

function escapeXml(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]!));
}
