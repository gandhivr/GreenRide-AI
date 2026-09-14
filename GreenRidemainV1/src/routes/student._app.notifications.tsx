import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyNotifications } from "@/components/realtime/EmptyStates";
import { Bell, CheckCircle2, AlertTriangle, ShieldAlert, Check } from "lucide-react";
import { apiRequest } from "@/lib/ride-api";

export interface BackendNotification {
  _id: string;
  type: string;
  title: string;
  message: string;
  priority: string;
  isRead: boolean;
  actionUrl?: string;
  createdAt: string;
}

export const Route = createFileRoute("/student/_app/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  const [notifications, setNotifications] = useState<BackendNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ notifications: BackendNotification[]; pagination: { unreadCount: number } }>("/notifications");
      if (res?.notifications) {
        setNotifications(res.notifications);
        setUnreadCount(res.pagination?.unreadCount || 0);
      }
    } catch (err) {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const markAllRead = async () => {
    try {
      await apiRequest("/notifications/read-all", "PATCH");
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      // Fallback
    }
  };

  const markSingleRead = async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, "PATCH");
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      // Fallback
    }
  };

  return (
    <SectionPage
      title="Notifications"
      subtitle="Real-time ride updates, security alerts, and system notifications."
      action={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <Bell className="h-3.5 w-3.5 text-primary" /> {unreadCount} unread
          </Badge>
          <Button size="sm" variant="outline" onClick={markAllRead}>
            <Check className="mr-1.5 h-3.5 w-3.5" /> Mark All Read
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="py-12 text-center text-xs text-muted-foreground animate-pulse">Loading notifications…</div>
      ) : notifications.length === 0 ? (
        <EmptyNotifications />
      ) : (
        <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
          <AnimatePresence initial={false}>
            {notifications.map((n, i) => (
              <motion.div
                key={n._id}
                layout
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                className={`flex items-start justify-between gap-4 p-5 ${
                  i < notifications.length - 1 ? "border-b border-border/60" : ""
                } ${!n.isRead ? "bg-emerald-soft/30" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 grid h-9 w-9 place-items-center rounded-2xl bg-primary/10 text-primary">
                    {n.priority === "urgent" || n.priority === "high" ? (
                      <ShieldAlert className="h-4 w-4 text-destructive" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{n.title}</div>
                    <div className="text-xs text-muted-foreground leading-relaxed">{n.message}</div>
                    <div className="mt-1 text-[10px] text-muted-foreground">{new Date(n.createdAt).toLocaleString()}</div>
                  </div>
                </div>
                {!n.isRead && (
                  <Button size="sm" variant="ghost" className="text-xs" onClick={() => markSingleRead(n._id)}>
                    Mark Read
                  </Button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </SectionPage>
  );
}
