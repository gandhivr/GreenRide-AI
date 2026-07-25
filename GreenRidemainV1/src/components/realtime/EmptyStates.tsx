import { motion } from "framer-motion";
import { MessageSquare, Bell, Car, MapPin, Ticket, History } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Reusable premium empty state with soft illustration. */
export function EmptyState({
  icon: Icon, title, desc, action, illustration,
}: {
  icon: LucideIcon;
  title: string;
  desc: string;
  action?: ReactNode;
  illustration?: "orbit" | "route" | "waves";
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="relative overflow-hidden rounded-3xl border border-dashed border-border/70 bg-card/60 p-10 text-center shadow-elegant"
    >
      <Illustration variant={illustration ?? "orbit"} />

      <div className="relative grid place-items-center gap-4">
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
          className="grid h-16 w-16 place-items-center rounded-3xl bg-brand-gradient text-white shadow-glow"
        >
          <Icon className="h-7 w-7" />
        </motion.div>
        <div>
          <div className="text-base font-semibold">{title}</div>
          <div className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{desc}</div>
        </div>
        {action}
      </div>
    </motion.div>
  );
}

function Illustration({ variant }: { variant: "orbit" | "route" | "waves" }) {
  if (variant === "route") {
    return (
      <svg viewBox="0 0 400 120" className="pointer-events-none absolute inset-x-0 top-2 h-24 w-full opacity-40">
        <defs>
          <linearGradient id="empRoute" x1="0" x2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.path
          d="M 20 90 C 100 30, 200 120, 300 40 S 380 30, 380 30"
          fill="none" stroke="url(#empRoute)" strokeWidth="3" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2, repeat: Infinity, repeatType: "reverse" }}
        />
      </svg>
    );
  }
  if (variant === "waves") {
    return (
      <svg viewBox="0 0 400 120" className="pointer-events-none absolute inset-x-0 top-2 h-24 w-full opacity-30">
        {[0, 1, 2].map((i) => (
          <motion.path
            key={i}
            d={`M 0 ${60 + i * 8} Q 100 ${40 + i * 8}, 200 ${60 + i * 8} T 400 ${60 + i * 8}`}
            fill="none" stroke="#10b981" strokeWidth="2"
            animate={{ x: [-10, 10, -10] }} transition={{ duration: 4 + i, repeat: Infinity }}
          />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 200" className="pointer-events-none absolute inset-0 mx-auto my-auto h-full w-full max-w-[200px] opacity-25">
      {[36, 60, 84].map((r, i) => (
        <motion.circle
          key={r} cx="100" cy="100" r={r} fill="none" stroke="#10b981" strokeWidth="1" strokeDasharray="3 6"
          animate={{ rotate: i % 2 ? -360 : 360 }} transition={{ duration: 24 + i * 8, repeat: Infinity, ease: "linear" }}
          style={{ transformOrigin: "100px 100px" }}
        />
      ))}
    </svg>
  );
}

/* Convenience presets kept API-compatible with earlier usage. */
export const EmptyMessages = () => (
  <EmptyState icon={MessageSquare} illustration="waves"
    title="No messages yet" desc="Start a conversation once your ride is matched." />
);
export const EmptyNotifications = () => (
  <EmptyState icon={Bell} illustration="orbit"
    title="You're all caught up" desc="New ride updates and alerts will land here." />
);
export const EmptyRide = () => (
  <EmptyState icon={Car} illustration="route"
    title="No active ride" desc="Book or offer a ride to see it here." />
);
export const EmptyTracking = () => (
  <EmptyState icon={MapPin} illustration="route"
    title="Nothing to track right now" desc="Once a driver accepts, live tracking activates automatically." />
);
export const EmptyBookings = () => (
  <EmptyState icon={Ticket} illustration="orbit"
    title="No bookings yet" desc="Book a ride and it'll appear here with live status." />
);
export const EmptyHistory = () => (
  <EmptyState icon={History} illustration="waves"
    title="No past rides" desc="Your ride history and CO₂ savings will collect here." />
);
