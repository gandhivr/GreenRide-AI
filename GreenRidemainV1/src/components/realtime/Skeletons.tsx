import { motion } from "framer-motion";

const shimmer = {
  animate: { backgroundPosition: ["0% 0%", "100% 0%"] },
  transition: { duration: 1.6, repeat: Infinity, ease: "linear" as const },
};

function Shimmer({ className }: { className?: string }) {
  return (
    <motion.div
      {...shimmer}
      className={`rounded-xl bg-[linear-gradient(90deg,#e5e7eb_0%,#f3f4f6_50%,#e5e7eb_100%)] bg-[length:200%_100%] ${className ?? ""}`}
    />
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
          <div className="flex items-center gap-3">
            <Shimmer className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Shimmer className="h-3 w-2/3" />
              <Shimmer className="h-3 w-1/3" />
            </div>
          </div>
          <Shimmer className="h-24 w-full" />
          <div className="flex gap-2">
            <Shimmer className="h-8 w-20" />
            <Shimmer className="h-8 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonRideCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-4 rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center gap-3">
            <Shimmer className="h-12 w-12 rounded-full" />
            <div className="flex-1 space-y-2">
              <Shimmer className="h-3 w-1/2" />
              <Shimmer className="h-2.5 w-1/3" />
            </div>
            <Shimmer className="h-6 w-20 rounded-full" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Shimmer className="h-14" /><Shimmer className="h-14" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 4 }).map((_, k) => <Shimmer key={k} className="h-12" />)}
          </div>
          <div className="flex items-center justify-between">
            <Shimmer className="h-6 w-20" />
            <Shimmer className="h-10 w-32 rounded-2xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonMap() {
  return (
    <div className="relative h-72 overflow-hidden rounded-3xl border border-border/60 bg-emerald-soft/40 shadow-elegant">
      <Shimmer className="absolute inset-0 rounded-none" />
      <div className="absolute inset-0 grid place-items-center">
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1.4, repeat: Infinity }}
          className="h-10 w-10 rounded-full border-4 border-primary/40 border-t-primary"
        />
      </div>
    </div>
  );
}

export function SkeletonChat({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
      {Array.from({ length: count }).map((_, i) => {
        const mine = i % 2 === 1;
        return (
          <div key={i} className={`flex gap-2 ${mine ? "justify-end" : "justify-start"}`}>
            {!mine && <Shimmer className="h-8 w-8 rounded-full" />}
            <div className="max-w-[70%] space-y-1">
              <Shimmer className={`h-3 ${mine ? "w-32" : "w-40"}`} />
              <Shimmer className={`h-8 rounded-2xl ${mine ? "w-52 bg-emerald-soft" : "w-64"}`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SkeletonAnalytics() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="space-y-3 rounded-3xl border border-border/60 bg-card p-5 shadow-elegant">
          <Shimmer className="h-3 w-1/3" />
          <Shimmer className="h-8 w-1/2" />
          <div className="flex items-end gap-1.5 pt-2 h-16">
            {[0.4, 0.7, 0.5, 0.9, 0.6, 0.8, 0.55].map((h, k) => (
              <div key={k} className="w-4" style={{ height: `${h * 60}px` }}>
                <Shimmer className="h-full w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
