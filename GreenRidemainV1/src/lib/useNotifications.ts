import { useState, useEffect, useCallback } from "react";
import { apiRequest, API_BASE_URL } from "./ride-api";
import { io, Socket } from "socket.io-client";
import { toast } from "sonner";
import { AFFILIATION_UPDATED_EVENT } from "./campus-model";
import { announceRidesUpdated } from "./ride-events";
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

/** Pop-ups about a ride's progress, in plain words. */
const RIDE_STATUS_TEXT: Record<string, string> = {
  driver_en_route: "The driver is on the way",
  driver_arrived: "The driver has arrived",
  ongoing: "The ride has started",
  completed: "The ride is complete",
  cancelled: "The ride was cancelled",
};

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  const loadList = useCallback(async (quiet: boolean) => {
    try {
      if (!quiet) setLoading(true);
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
  const fetchNotifications = useCallback(() => loadList(false), [loadList]);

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

    // Messages sent while the phone was offline or locked are not repeated. Read everything again:
    // at once, but not more often than every 5 seconds.
    let lastCatchUp = -Infinity;
    let catchUpTimer: ReturnType<typeof setTimeout> | undefined;
    const catchUp = () => {
      clearTimeout(catchUpTimer);
      catchUpTimer = setTimeout(
        () => {
          lastCatchUp = performance.now();
          announceRidesUpdated();
          void loadList(true);
        },
        Math.max(0, lastCatchUp + 5000 - performance.now()),
      );
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") catchUp();
    };
    document.addEventListener("visibilitychange", onVisible);

    let socket: Socket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    try {
      const socketUrl = API_BASE_URL.replace(/\/api\/?$/, "");
      const s = io(socketUrl, {
        // Read on every attempt: the token is replaced every 15 minutes.
        auth: (cb) => cb({ token: localStorage.getItem("accessToken") ?? "" }),
        transports: ["websocket", "polling"],
      });
      socket = s;

      let missed = false;
      let retryMs = 5000;
      s.on("disconnect", () => {
        missed = true;
      });
      s.on("connect", () => {
        if (missed) catchUp();
        missed = false;
        retryMs = 5000;
      });
      s.on("connect_error", () => {
        missed = true;
        if (s.active) return; // no connection: the client goes on trying by itself
        // Refused, usually because the token has just expired: the requests of catchUp renew it.
        catchUp();
        retry = setTimeout(() => s.connect(), retryMs);
        retryMs = Math.min(retryMs * 2, 60_000);
      });

      socket.on("new_notification", (notif: AppNotification) => {
        if (!notif || isHiddenSosNotification(notif)) return;
        setUnreadCount((prev) => prev + 1);
        // Booking messages arrive without an id. Read the list again, so that the new entry can be
        // marked as read or removed.
        if (notif._id) setNotifications((prev) => [notif, ...prev]);
        else void loadList(true);
        // The menu and the notifications page both listen: the same id makes one pop-up of the two.
        toast.info(notif.title || "New Notification", {
          id: notif._id || `${notif.title}|${notif.createdAt}`,
          description: notif.message,
        });
        if (/RIDE|BOOKING/.test(notif.type ?? "")) announceRidesUpdated();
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

      // The server sends new_notification with each of these, and that one shows the pop-up and counts
      // as unread. Counting these too showed one request as two.
      for (const event of [
        "new_ride_request",
        "ride_accepted",
        "request_assigned",
        "request_claimed",
        "request_cancelled",
      ]) {
        socket.on(event, announceRidesUpdated);
      }

      socket.on("ride_status_updated", (data: { rideId?: string; status?: string } | undefined) => {
        if (data?.status) {
          const text = RIDE_STATUS_TEXT[data.status];
          toast.info(text ?? `Ride update: ${data.status.replace(/_/g, " ")}`, {
            id: `ride-${data.rideId}-${data.status}`,
          });
        }
        announceRidesUpdated();
      });
    } catch {
      // Socket fallback
    }

    return () => {
      clearTimeout(catchUpTimer);
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
      if (socket) {
        socket.disconnect();
      }
    };
  }, [fetchNotifications, loadList]);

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

