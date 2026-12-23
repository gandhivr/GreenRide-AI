import { useState, useEffect, useCallback } from "react";
import { apiRequest, API_BASE_URL } from "./ride-api";
import { io, Socket } from "socket.io-client";
import { toast } from "sonner";
import { AFFILIATION_UPDATED_EVENT } from "./campus-model";
import { SOS_ENABLED } from "./features";

export interface AppNotification {
  _id: string;
  type?: string;
  category?: string;
  title: string;
  message: string;
  priority?: "urgent" | "high" | "medium" | "low";
  isRead: boolean;
  actionUrl?: string;
  createdAt: string;
}

/**
 * SOS is switched off by college decision (9 Dec 2026, lib/features.ts): notifications left over from it
 * (ADMIN_SOS_ALERT, SOS_ALERT, SOS_RESOLVED) are not shown anywhere.
 */
export function isHiddenSosNotification(n: Pick<AppNotification, "type">): boolean {
  return !SOS_ENABLED && /SOS/i.test(n.type ?? "");
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{
        notifications: AppNotification[];
        pagination: { unreadCount: number };
        unreadCount?: number;
      }>("/notifications");

      if (res && Array.isArray(res.notifications)) {
        const hiddenUnread = res.notifications.filter(
          (n) => !n.isRead && isHiddenSosNotification(n),
        ).length;
        setNotifications(res.notifications.filter((n) => !isHiddenSosNotification(n)));
        const count =
          typeof res.unreadCount === "number"
            ? res.unreadCount
            : res.pagination?.unreadCount ??
              res.notifications.filter((n) => !n.isRead).length;
        setUnreadCount(Math.max(0, count - hiddenUnread));
      }
    } catch {
      // Non-blocking failover
    } finally {
      setLoading(false);
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await apiRequest("/notifications/read-all", "PATCH");
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success("All notifications marked as read");
    } catch (err: any) {
      toast.error(err.message || "Failed to mark all as read");
    }
  }, []);

  const markSingleRead = useCallback(async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, "PATCH");
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Non-blocking
    }
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}`, "DELETE");
      let removedUnread = false;
      setNotifications((prev) => {
        const target = prev.find((n) => n._id === id);
        removedUnread = Boolean(target && !target.isRead);
        return prev.filter((n) => n._id !== id);
      });
      if (removedUnread) setUnreadCount((prev) => Math.max(0, prev - 1));
      toast.success("Notification removed");
    } catch (err: any) {
      toast.error(err.message || "Failed to delete notification");
    }
  }, []);

  // Initial fetch and WebSocket listener
  useEffect(() => {
    fetchNotifications();

    const token =
      localStorage.getItem("accessToken") || localStorage.getItem("token");
    if (!token) return;

    let socket: Socket | null = null;
    try {
      const socketUrl = API_BASE_URL.replace(/\/api\/?$/, "");
      socket = io(socketUrl, {
        auth: { token },
        transports: ["websocket", "polling"],
        reconnectionAttempts: 5,
      });

      socket.on("new_notification", (notif: AppNotification) => {
        if (!notif || isHiddenSosNotification(notif)) return;
        setNotifications((prev) => [notif, ...prev]);
        setUnreadCount((prev) => prev + 1);
        toast.info(notif.title || "New Notification", {
          description: notif.message,
        });
      });

      // SOS: staff with the app open are told on screen at once (the reporter is told they were).
      socket.on("sos_alert", (alert: { incidentId?: string; emergencyType?: string }) => {
        if (!SOS_ENABLED) return;
        toast.error("Open SOS alert", {
          description: `A student or driver raised an SOS (${alert?.emergencyType || "other"}). Open the SOS page to acknowledge it.`,
          duration: 20000,
        });
        fetchNotifications();
        if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("greenride:sos_alert"));
      });

      // M5: a reviewer (or the roster) changed this person's campus access. The in-app notification
      // above shows the toast; pages that depend on it (the commute form) update without a reload.
      socket.on("affiliation_updated", (payload: unknown) => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent(AFFILIATION_UPDATED_EVENT, { detail: payload }));
        }
      });

      socket.on("new_ride_request", (data: any) => {
        setUnreadCount((prev) => prev + 1);
        toast.info("New Ride Request Nearby! 🚗", {
          description: "A passenger has requested a seat on your corridor.",
        });
      });

      socket.on("ride_accepted", () => {
        setUnreadCount((prev) => prev + 1);
        toast.success("Ride Confirmed! ✅", {
          description: "Your driver accepted your ride booking.",
        });
      });

      socket.on("ride_status_updated", (data: any) => {
        if (data?.status) {
          toast.info(`Ride Update: ${data.status.replace(/_/g, " ").toUpperCase()}`);
        }
      });
    } catch {
      // Socket fallback
    }

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [fetchNotifications]);

  return {
    notifications,
    unreadCount,
    loading,
    markAllRead,
    markSingleRead,
    deleteNotification,
    refresh: fetchNotifications,
  };
}

