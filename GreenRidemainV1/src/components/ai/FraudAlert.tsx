import { motion } from "framer-motion";
import { ShieldAlert, Bot, UserX, CheckCircle2 } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";

const ALERTS = [
  {
    icon: Bot,
    tag: "Spam detection",
    title: "Suspicious ride request blocked",
    body: 'User "N. Kumar" attempted 8 identical booking requests in 40 seconds — auto-throttled.',
    tone: "border-amber-500/30 bg-amber-500/10 text-amber-700",
    dot: "bg-amber-500",
    action: "Under review",
  },
  {
    icon: UserX,
    tag: "Fake booking alert",
    title: "Unverified device flagged",
    body: "A booking on this route was placed from a fresh device without campus ID. Verification required.",
    tone: "border-rose-500/30 bg-rose-500/10 text-rose-700",
    dot: "bg-rose-500",
    action: "Verify",
  },
  {
    icon: CheckCircle2,
    tag: "All clear",
    title: "Your last 12 rides are trusted",
    body: "No anomalies detected in your recent activity. AI trust score is climbing.",
    tone: "border-primary/30 bg-emerald-soft text-primary",
    dot: "bg-primary",
    action: "View trust",
  },
];

export function FraudAlert() {
  return (
    <GlassCard>
      <div className="flex items-center gap-2">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500/15 text-rose-600">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Fraud & Safety AI</div>
          <h3 className="text-lg font-black">Realtime protection</h3>
        </div>
      </div>
      <div className="mt-4 space-y-3">
        {ALERTS.map((a, i) => {
          const Icon = a.icon;
          return (
            <motion.div
              key={a.title}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: 0.05 * i }}
              className={`relative rounded-2xl border p-4 backdrop-blur-md ${a.tone}`}
            >
              <span className={`absolute right-4 top-4 h-2 w-2 animate-pulse rounded-full ${a.dot}`} />
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
                <Icon className="h-3.5 w-3.5" /> {a.tag}
              </div>
              <div className="mt-1 text-sm font-bold text-foreground">{a.title}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{a.body}</div>
              <button className="mt-3 rounded-full border border-current/30 px-3 py-1 text-[11px] font-semibold">
                {a.action}
              </button>
            </motion.div>
          );
        })}
      </div>
    </GlassCard>
  );
}