import {LiveHeatmap} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Sunrise,
  Sunset,
  Flame,
  MapPin,
  Filter,
  Layers,
  Navigation2,
  Search,
  TrendingUp,
  TrendingDown,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Slot = "morning" | "evening" | "all";
type Layer = "density" | "pickup" | "drop";

const COLS = 14;
const ROWS = 9;

function generateGrid(seed: number, bias: "pickup" | "drop" | "density") {
  const size = COLS * ROWS;
  const biasOffset = bias === "pickup" ? 2 : bias === "drop" ? 7 : 0;
  return Array.from({ length: size }, (_, i) => {
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    const v =
      (Math.sin((x + seed) / 2.6) +
        Math.cos((y + seed + biasOffset) / 2.1) +
        Math.sin((x * y + seed) / 9) +
        3) /
      6;
    return Math.max(0.04, Math.min(1, v));
  });
}

const PICKUPS = [
  { n: "North Gate", d: "382 rides today", pct: 92, trend: "+18%", up: true },
  { n: "Metro Station", d: "294 rides today", pct: 84, trend: "+12%", up: true },
  { n: "Hostel A Junction", d: "241 rides today", pct: 74, trend: "+6%", up: true },
  { n: "Sports Complex", d: "188 rides today", pct: 58, trend: "-3%", up: false },
];

const DROPS = [
  { n: "Main Academic Block", d: "412 drops today", pct: 96, trend: "+22%", up: true },
  { n: "Central Library", d: "318 drops today", pct: 82, trend: "+14%", up: true },
  { n: "Lecture Halls · East", d: "267 drops today", pct: 71, trend: "+8%", up: true },
  { n: "Innovation Lab", d: "154 drops today", pct: 48, trend: "-2%", up: false },
];

export const Route = createFileRoute("/admin/_app/heatmap")({
  component: LiveHeatmap,
});

function HeatmapPage() {
  const [slot, setSlot] = useState<Slot>("all");
  const [layer, setLayer] = useState<Layer>("density");

  const seed = slot === "morning" ? 3 : slot === "evening" ? 11 : 7;
  const grid = useMemo(() => generateGrid(seed, layer), [seed, layer]);
  const list = layer === "drop" ? DROPS : PICKUPS;
  const listTitle =
    layer === "drop" ? "Popular drop areas" : layer === "pickup" ? "Popular pickup areas" : "Top demand zones";
  const listSubtitle =
    layer === "drop"
      ? "Highest concentration of ride completions"
      : layer === "pickup"
      ? "Highest concentration of ride requests"
      : "Combined pickup + drop density";

  return (
    <SectionPage
      title="Campus heat map"
      subtitle="Live ride demand across campus zones — refreshed every 30 seconds."
      action={
        <Badge
          variant="outline"
          className="gap-1.5 border-primary/30 bg-emerald-soft text-primary"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
          Live · updated 12s ago
        </Badge>
      }
    >
      {/* Filters */}
      <div className="rounded-3xl border border-border/60 bg-card/60 p-4 shadow-elegant backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <Filter className="h-3.5 w-3.5" /> Time window
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { k: "all", label: "All day", icon: <Flame className="h-3.5 w-3.5" /> },
                { k: "morning", label: "Morning rush", icon: <Sunrise className="h-3.5 w-3.5" /> },
                { k: "evening", label: "Evening rush", icon: <Sunset className="h-3.5 w-3.5" /> },
              ] as const
            ).map((t) => (
              <motion.button
                key={t.k}
                onClick={() => setSlot(t.k)}
                whileTap={{ scale: 0.94 }}
                whileHover={{ y: -1 }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  slot === t.k
                    ? "border-primary/40 bg-emerald-soft text-primary shadow-sm"
                    : "border-border/60 bg-secondary/40 hover:bg-secondary"
                }`}
              >
                {t.icon}
                {t.label}
              </motion.button>
            ))}
          </div>

          <div className="mx-2 hidden h-6 w-px bg-border md:block" />

          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <Layers className="h-3.5 w-3.5" /> Layer
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { k: "density", label: "Ride density" },
                { k: "pickup", label: "Pickup areas" },
                { k: "drop", label: "Drop areas" },
              ] as const
            ).map((t) => (
              <motion.button
                key={t.k}
                onClick={() => setLayer(t.k)}
                whileTap={{ scale: 0.94 }}
                whileHover={{ y: -1 }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  layer === t.k
                    ? "border-primary/40 bg-emerald-soft text-primary shadow-sm"
                    : "border-border/60 bg-secondary/40 hover:bg-secondary"
                }`}
              >
                {t.label}
              </motion.button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search zone…"
                className="h-9 w-48 rounded-full pl-8 text-xs"
              />
            </div>
            <Button size="sm" variant="outline" className="rounded-full">
              <Navigation2 className="mr-1 h-3.5 w-3.5" /> Recenter
            </Button>
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Campus grid · {COLS}×{ROWS} zones</div>
            <div className="text-xs text-muted-foreground">
              {slot === "morning" ? "Morning rush (7–10 AM)" : slot === "evening" ? "Evening rush (5–8 PM)" : "Aggregated across day"} ·{" "}
              {layer === "density" ? "Ride density" : layer === "pickup" ? "Pickup demand" : "Drop demand"}
            </div>
          </div>
          <Badge className="bg-emerald-soft text-primary hover:bg-emerald-soft">
            <Sparkles className="mr-1 h-3 w-3" /> AI predicted
          </Badge>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${slot}-${layer}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
          >
            {grid.map((intensity, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  duration: 0.35,
                  delay: (i % COLS) * 0.008 + Math.floor(i / COLS) * 0.015,
                }}
                whileHover={{ scale: 1.18, zIndex: 5 }}
                className="aspect-square rounded-md ring-1 ring-white/40 dark:ring-white/5"
                style={{
                  backgroundColor: `oklch(${0.96 - intensity * 0.42} ${
                    0.04 + intensity * 0.22
                  } ${layer === "drop" ? 220 : layer === "pickup" ? 40 : 155})`,
                }}
                title={`Zone ${i + 1} · ${Math.round(intensity * 100)}%`}
              />
            ))}
          </motion.div>
        </AnimatePresence>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="font-medium">Low demand</span>
          <div className="flex items-center gap-1">
            {[0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((v) => (
              <div
                key={v}
                className="h-3 w-8 rounded-sm"
                style={{
                  backgroundColor: `oklch(${0.96 - v * 0.42} ${
                    0.04 + v * 0.22
                  } ${layer === "drop" ? 220 : layer === "pickup" ? 40 : 155})`,
                }}
              />
            ))}
          </div>
          <span className="font-medium">High demand</span>
        </div>
      </div>

      {/* Zone list */}
      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">{listTitle}</div>
            <div className="text-xs text-muted-foreground">{listSubtitle}</div>
          </div>
          <MapPin className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((z, i) => (
            <motion.div
              key={z.n}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * i }}
              whileHover={{ y: -2 }}
              className="group rounded-2xl border border-border/60 bg-secondary/30 p-4 transition-shadow hover:shadow-elegant"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{z.n}</div>
                  <div className="text-xs text-muted-foreground">{z.d}</div>
                </div>
                <Badge
                  className={
                    z.up
                      ? "bg-emerald-soft text-primary hover:bg-emerald-soft"
                      : "bg-rose-500/10 text-rose-600 hover:bg-rose-500/10"
                  }
                >
                  {z.up ? (
                    <TrendingUp className="mr-1 h-3 w-3" />
                  ) : (
                    <TrendingDown className="mr-1 h-3 w-3" />
                  )}
                  {z.trend}
                </Badge>
              </div>
              <div className="mt-3 h-2 rounded-full bg-secondary">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${z.pct}%` }}
                  transition={{ duration: 1, delay: 0.2 + i * 0.08 }}
                  className="h-full rounded-full bg-brand-gradient"
                />
              </div>
              <div className="mt-1 text-right text-[10px] font-semibold text-muted-foreground">
                {z.pct}%
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </SectionPage>
  );
}
