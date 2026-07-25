import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyNotifications } from "@/components/realtime/EmptyStates";
import {
  Bell, CheckCircle2, XCircle, AlertTriangle, Car, Megaphone, ShieldAlert,
  Clock, Play, Flag, BellRing,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Tone = "success" | "danger" | "warning" | "info" | "brand";
type NType = "accepted" | "rejected" | "started" | "completed" | "arriving" | "reminder" | "announcement" | "sos";

type Notif = {
  id: string;
  type: NType;
  title: string;
  desc: string;
  time: string;
  read: boolean;
};

const ICONS: Record<NType, LucideIcon> = {
  accepted: CheckCircle2, rejected: XCircle, started: Play, completed: Flag,
  arriving: Car, reminder: Clock, announcement: Megaphone, sos: ShieldAlert,
};
const TONES: Record<NType, Tone> = {
  accepted: "success", rejected: "danger", started: "info", completed: "brand",
  arriving: "info", reminder: "warning", announcement: "brand", sos: "danger",
};
const TONE_CLS: Record<Tone, string> = {
  success: "bg-emerald-soft text-primary",
  info: "bg-sky-100 text-sky-700",
  danger: "bg-destructive/10 text-destructive",
  warning: "bg-amber-100 text-amber-700",
  brand: "bg-brand-gradient text-white",
};

const SEED: Notif[] = [
  { id: "1", type: "accepted", title: "Ride accepted", desc: "Aditi accepted your ride for 08:15 AM.", time: "2m ago", read: false },
  { id: "2", type: "arriving", title: "Driver arriving", desc: "Your driver is 2 min from North Gate.", time: "8m ago", read: false },
  { id: "3", type: "started", title: "Ride started", desc: "You're on your way to Main Campus.", time: "24m ago", read: false },
  { id: "4", type: "completed", title: "Ride completed", desc: "You earned 24 Green Points 🌱", time: "1h ago", read: true },
  { id: "5", type: "reminder", title: "Ride reminder", desc: "Return ride at 5:30 PM from Block A.", time: "2h ago", read: true },
  { id: "6", type: "announcement", title: "Campus announcement", desc: "New EV charging point at South Wing.", time: "yesterday", read: true },
  { id: "7", type: "rejected", title: "Ride rejected", desc: "Rohan couldn't accept the 09:00 AM ride.", time: "yesterday", read: true },
  { id: "8", type: "sos", title: "SOS alert nearby", desc: "Cleared by campus security in 3 min.", time: "yesterday", read: true },
];

export const Route = createFileRoute("/student/_app/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  const [items, setItems] = useState<Notif[]>(SEED);
  const [openDrawer, setOpenDrawer] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread" | "rides" | "alerts">("all");

  const unread = items.filter((n) => !n.read).length;
  const filtered = useMemo(() => {
    if (filter === "unread") return items.filter((n) => !n.read);
    if (filter === "rides") return items.filter((n) => ["accepted", "rejected", "started", "completed", "arriving", "reminder"].includes(n.type));
    if (filter === "alerts") return items.filter((n) => ["sos", "announcement"].includes(n.type));
    return items;
  }, [items, filter]);

  const markAll = () => setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  const dismiss = (id: string) => setItems((prev) => prev.filter((n) => n.id !== id));

  return (
    <SectionPage
      title="Notifications"
      subtitle="Ride updates, reminders and campus alerts — real time."
      action={
        <div className="flex items-center gap-2">
          <UnreadCounter count={unread} />
          <Button size="sm" variant="outline" onClick={() => setOpenDrawer(true)}>
            <BellRing className="mr-2 h-4 w-4" /> Open drawer
          </Button>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {(["all", "unread", "rides", "alerts"] as const).map((f) => (
          <button key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${filter === f ? "bg-brand-gradient text-brand-foreground shadow-elegant" : "border border-border bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {f}
          </button>
        ))}
        <div className="ml-auto">
          <Button size="sm" variant="ghost" onClick={markAll}>Mark all read</Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyNotifications />
      ) : (
        <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
          <AnimatePresence initial={false}>
            {filtered.map((n, i) => {
              const Icon = ICONS[n.type];
              return (
                <motion.div
                  key={n.id}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ delay: i * 0.02 }}
                  className={`group relative flex items-start gap-4 p-5 ${i < filtered.length - 1 ? "border-b border-border/60" : ""} ${!n.read ? "bg-emerald-soft/30" : ""}`}
                >
                  {!n.read && <span className="absolute left-2 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-primary" />}
                  <div className={`grid h-10 w-10 place-items-center rounded-2xl ${TONE_CLS[TONES[n.type]]}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-semibold">{n.title}</div>
                    <div className="text-xs text-muted-foreground">{n.desc}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{n.time}</div>
                  <Button size="sm" variant="ghost" onClick={() => dismiss(n.id)} className="opacity-0 transition-opacity group-hover:opacity-100">
                    Dismiss
                  </Button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Drawer */}
      <AnimatePresence>
        {openDrawer && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setOpenDrawer(false)}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 220, damping: 28 }}
              className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-background shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-border p-4">
                <div className="flex items-center gap-2">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white"><Bell className="h-4 w-4" /></div>
                  <div>
                    <div className="text-sm font-bold">Notifications</div>
                    <div className="text-xs text-muted-foreground">{unread} unread</div>
                  </div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setOpenDrawer(false)}>Close</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                {items.length === 0 ? <EmptyNotifications /> : (
                  <div className="space-y-2">
                    {items.map((n) => {
                      const Icon = ICONS[n.type];
                      return (
                        <motion.div key={n.id} layout
                          className={`flex items-start gap-3 rounded-2xl border border-border/60 p-3 ${!n.read ? "bg-emerald-soft/40" : "bg-card"}`}>
                          <div className={`grid h-8 w-8 place-items-center rounded-xl ${TONE_CLS[TONES[n.type]]}`}>
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex-1">
                            <div className="text-sm font-semibold">{n.title}</div>
                            <div className="text-xs text-muted-foreground">{n.desc}</div>
                          </div>
                          <div className="text-[10px] text-muted-foreground">{n.time}</div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="border-t border-border p-3">
                <Button className="w-full rounded-2xl bg-brand-gradient text-brand-foreground" onClick={markAll}>Mark all as read</Button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </SectionPage>
  );
}

function UnreadCounter({ count }: { count: number }) {
  return (
    <div className="relative">
      <Badge variant="outline" className="gap-1"><Bell className="h-3 w-3" /> {count} unread</Badge>
      {count > 0 && (
        <motion.span
          animate={{ scale: [1, 1.4, 1], opacity: [0.4, 0, 0.4] }}
          transition={{ duration: 1.6, repeat: Infinity }}
          className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-primary"
        />
      )}
    </div>
  );
}
