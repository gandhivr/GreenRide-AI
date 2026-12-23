import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Bell,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Car,
  Check,
  Trash2,
  ExternalLink,
  Award,
  Clock,
  Navigation
} from "lucide-react";
import { useNotifications } from "@/lib/useNotifications";

export const Route = createFileRoute("/student/_app/notifications")({
  component: StudentNotificationsPage,
});

const CATEGORIES = [
  { id: "all", label: "All Notifications" },
  { id: "rides", label: "Ride Updates" },
  { id: "safety", label: "Safety Alerts" },
  { id: "rewards", label: "Green Points" },
  { id: "campus", label: "Campus" },
];

function StudentNotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, markAllRead, markSingleRead, deleteNotification } =
    useNotifications();
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const filtered = notifications.filter((n) => {
    if (activeCategory === "all") return true;
    if (activeCategory === "rides") {
      return (
        n.category === "ride" ||
        n.type?.includes("RIDE") ||
        n.title.toLowerCase().includes("ride") ||
        n.title.toLowerCase().includes("driver") ||
        n.title.toLowerCase().includes("booking")
      );
    }
    if (activeCategory === "safety") {
      return (
        n.category === "safety" ||
        n.priority === "urgent" ||
        n.title.toLowerCase().includes("sos") ||
        n.title.toLowerCase().includes("safety") ||
        n.title.toLowerCase().includes("emergency")
      );
    }
    if (activeCategory === "campus") {
      return n.category?.toUpperCase() === "SYSTEM" || n.type === "ANNOUNCEMENT";
    }
    if (activeCategory === "rewards") {
      return (
        n.category === "green_points" ||
        n.title.toLowerCase().includes("point") ||
        n.title.toLowerCase().includes("badge") ||
        n.title.toLowerCase().includes("streak") ||
        n.title.toLowerCase().includes("carbon")
      );
    }
    return true;
  });

  return (
    <SectionPage
      title="Notifications"
      subtitle="Real-time corridor updates, driver arrivals, and safety announcements."
      action={
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <Badge variant="outline" className="gap-1 border-primary/40 bg-emerald-soft text-primary font-bold">
              <Bell className="h-3.5 w-3.5 text-primary" /> {unreadCount} unread
            </Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={markAllRead}
            disabled={unreadCount === 0}
            className="rounded-xl text-xs font-semibold"
          >
            <Check className="mr-1.5 h-3.5 w-3.5" /> Mark All Read
          </Button>
        </div>
      }
    >
      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2 pb-1">
        {CATEGORIES.map((cat) => {
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all touch-manipulation ${
                isSelected
                  ? "bg-primary text-white shadow-xs"
                  : "bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-muted-foreground animate-pulse">
          Loading notifications…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-border/60 bg-card p-12 text-center shadow-xs">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary mb-3">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="text-base font-bold text-foreground">You're All Caught Up</h3>
          <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
            No unread notifications in this category. Real-time ride updates and campus announcements will stream here automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant divide-y divide-border/60">
          <AnimatePresence initial={false}>
            {filtered.map((n) => {
              const isUrgent =
                n.priority === "urgent" ||
                n.priority === "high" ||
                n.category === "safety" ||
                n.title.toLowerCase().includes("emergency");
              const isReward =
                n.title.toLowerCase().includes("point") ||
                n.title.toLowerCase().includes("badge");

              return (
                <motion.div
                  key={n._id}
                  layout
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className={`flex items-start justify-between gap-4 p-4 sm:p-5 transition-colors ${
                    !n.isRead ? "bg-emerald-soft/25 dark:bg-emerald-500/10" : ""
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div
                      className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                        isUrgent
                          ? "bg-destructive/15 text-destructive"
                          : isReward
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-primary/10 text-primary"
                      }`}
                    >
                      {isUrgent ? (
                        <ShieldAlert className="h-5 w-5" />
                      ) : isReward ? (
                        <Award className="h-5 w-5" />
                      ) : (
                        <CheckCircle2 className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-foreground">{n.title}</span>
                        {!n.isRead && (
                          <span className="h-2 w-2 rounded-full bg-primary" />
                        )}
                        {isUrgent && (
                          <Badge className="bg-destructive text-white text-[9px] uppercase font-bold px-1.5 py-0.2">
                            Urgent
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed break-words">
                        {n.message}
                      </p>

                      <div className="flex items-center gap-3 pt-1 text-[10px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span>·</span>
                        <span>{new Date(n.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {n.actionUrl && n.actionUrl.startsWith("/") && !n.actionUrl.startsWith("//") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigate({ to: n.actionUrl as any })}
                        className="rounded-xl text-xs gap-1 font-semibold text-primary hover:bg-primary/10"
                      >
                        <span>View</span>
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    )}

                    {!n.isRead && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => markSingleRead(n._id)}
                        className="rounded-xl text-xs hover:bg-secondary text-muted-foreground"
                        aria-label="Mark Read"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                    )}

                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteNotification(n._id)}
                      className="h-8 w-8 rounded-xl text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10"
                      aria-label="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </SectionPage>
  );
}
