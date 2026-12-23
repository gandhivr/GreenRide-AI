import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { io, Socket } from "socket.io-client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyMessages } from "@/components/realtime/EmptyStates";
import { API_BASE_URL, apiRequest } from "@/lib/ride-api";
import { Send, Search, Lock, AlertCircle } from "lucide-react";

export interface ChatMessage {
  _id: string;
  rideId: string;
  sender: {
    _id: string;
    fullName: string;
    role: string;
    email?: string;
  };
  message: string;
  messageType: string;
  seen: boolean;
  createdAt: string;
}

export interface RideThread {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  role: "driver" | "passenger";
}

export interface RideChatProps {
  roleFilter?: "driver" | "passenger" | "admin";
  initialRideId?: string;
  readOnlyOverride?: boolean;
}

const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, "");

export function RideChat({ roleFilter, initialRideId, readOnlyOverride }: RideChatProps) {
  const [threads, setThreads] = useState<RideThread[]>([]);
  const [activeThread, setActiveThread] = useState<RideThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialRideId));

  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const currentUserId = useRef<string | null>(null);

  // Load User Info and Threads (Rides & Bookings)
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const token = localStorage.getItem("accessToken");
        if (!token) return;

        // Fetch authenticated user info
        const userRes = await apiRequest<{ user: { _id: string; fullName: string } }>("/auth/me");
        if (userRes?.user) {
          currentUserId.current = userRes.user._id;
        }

        const loadedThreads: RideThread[] = [];

        // If specific ride requested directly (e.g. from live tracking or SOS audit)
        if (initialRideId) {
          try {
            const rideRes = await apiRequest<{ ride: any }>(`/rides/${initialRideId}`);
            const r = rideRes?.ride;
            if (r) {
              const directThread: RideThread = {
                id: r._id,
                title: `${r.source?.address || "Pickup"} → ${r.destination?.address || "Drop"}`,
                subtitle: `Ride #${r._id.slice(-6).toUpperCase()} · ${r.rideStatus}`,
                status: r.rideStatus,
                role: roleFilter === "driver" ? "driver" : "passenger",
              };
              loadedThreads.push(directThread);
              setActiveThread(directThread);
              setMobileShowThread(true);
            }
          } catch (e) {
            // direct ride fetch fallback
          }
        }

        // 1. Fetch hosted rides (for driver role or general)
        if (!roleFilter || roleFilter === "driver") {
          try {
            const ridesRes = await apiRequest<any>("/rides/my");
            const ridesList = Array.isArray(ridesRes)
              ? ridesRes
              : Array.isArray(ridesRes?.rides)
              ? ridesRes.rides
              : [];

            ridesList.forEach((r: any) => {
              if (!loadedThreads.some((t) => t.id === r._id)) {
                loadedThreads.push({
                  id: r._id,
                  title: `${r.source?.address || "Pickup"} → ${r.destination?.address || "Drop"}`,
                  subtitle: `Driver Ride · ${new Date(r.departureTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
                  status: r.rideStatus,
                  role: "driver",
                });
              }
            });
          } catch (e) {
            // ignore if not a driver
          }
        }

        // 2. Fetch bookings (for passenger role or general)
        if (!roleFilter || roleFilter === "passenger") {
          try {
            const bookingsData = await apiRequest<any>("/bookings/my");
            const bookingsList = Array.isArray(bookingsData)
              ? bookingsData
              : Array.isArray(bookingsData?.bookings)
              ? bookingsData.bookings
              : [];

            bookingsList.forEach((b: any) => {
              const ride = b.rideId || {};
              const rideId = typeof ride === "string" ? ride : ride._id || b.rideId;
              if (rideId && !loadedThreads.some((t) => t.id === rideId)) {
                loadedThreads.push({
                  id: rideId,
                  title: ride.source?.address ? `${ride.source.address} → ${ride.destination?.address || "Campus"}` : `Booked Ride #${b.seatNumber || 1}`,
                  subtitle: `Passenger · Booking ${b.bookingStatus}`,
                  status: b.bookingStatus,
                  role: "passenger",
                });
              }
            });
          } catch (e) {
            // ignore passenger load failure
          }
        }

        setThreads(loadedThreads);
        if (loadedThreads.length > 0 && !activeThread) {
          setActiveThread(loadedThreads[0]);
        }
      } catch (err: any) {
        setErrorMsg(err.message || "Failed to load chat threads");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [roleFilter, initialRideId]);

  // Handle active thread selection, fetching history & Socket connection
  useEffect(() => {
    if (!activeThread) return;

    const token = localStorage.getItem("accessToken");
    if (!token) return;

    setErrorMsg(null);
    setMessages([]);

    // 1. Fetch REST chat history
    apiRequest<{ messages: ChatMessage[]; isReadOnly: boolean }>(`/rides/${activeThread.id}/messages`)
      .then((data) => {
        setMessages(data.messages || []);
        setIsReadOnly(readOnlyOverride || data.isReadOnly || false);
      })
      .catch((err) => {
        setErrorMsg(err.message || "Could not load messages for this ride.");
      });

    // 2. Connect Socket.io
    const socket = io(SOCKET_URL, {
      auth: { token },
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join_room", { rideId: activeThread.id });
    });

    socket.on("chat_error", (err: { message: string }) => {
      setErrorMsg(err.message);
    });

    socket.on("new_message", (msg: ChatMessage) => {
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
    });

    socket.on("user_typing", ({ userName, isTyping }: { userName: string; isTyping: boolean }) => {
      setTypingUser(isTyping ? userName : null);
    });

    return () => {
      socket.disconnect();
    };
  }, [activeThread, readOnlyOverride]);

  // Scroll to bottom on new messages
  useEffect(() => {
    listRef.current?.scrollTo({ top: 999999, behavior: "smooth" });
  }, [messages]);

  const sendMessage = () => {
    if (!draft.trim() || !activeThread || !socketRef.current) return;
    if (isReadOnly || readOnlyOverride) {
      setErrorMsg("Chat is closed for this ride.");
      return;
    }

    socketRef.current.emit("send_message", {
      rideId: activeThread.id,
      message: draft.trim(),
    });

    setDraft("");
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center rounded-3xl border border-border/60 bg-card">
        <div className="text-sm text-muted-foreground animate-pulse">Connecting to GreenRide Chat…</div>
      </div>
    );
  }

  if (threads.length === 0) {
    return (
      <div className="rounded-3xl border border-border/60 bg-card p-12 text-center">
        <EmptyMessages />
        <h4 className="mt-4 text-base font-semibold text-foreground">No Active Ride Chats</h4>
        <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
          Private in-ride chat activates when you book a seat or offer a ride on campus. Messages are end-to-end isolated for ride participants.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <a href="/student/find">
            <Button size="sm" className="bg-brand-gradient text-brand-foreground rounded-xl">
              Find a Ride
            </Button>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant md:grid md:grid-cols-[300px_1fr]">
      {/* Sidebar: Thread List (Hidden on mobile if a thread is open) */}
      <aside className={`border-b border-border/60 md:border-b-0 md:border-r ${mobileShowThread ? "hidden md:block" : "block"}`}>
        <div className="p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search active rides…" className="pl-9 text-xs rounded-xl" />
          </div>
        </div>
        <div className="max-h-[520px] divide-y divide-border overflow-y-auto">
          {threads.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setActiveThread(t);
                setMobileShowThread(true);
              }}
              className={`flex w-full items-center gap-3 p-3 text-left transition-colors min-h-[48px] ${
                activeThread?.id === t.id ? "bg-emerald-soft" : "hover:bg-secondary/40"
              }`}
            >
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white uppercase">
                {t.title.slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{t.title}</div>
                <div className="truncate text-xs text-muted-foreground">{t.subtitle}</div>
              </div>
              <Badge variant="outline" className="capitalize text-[10px]">
                {t.status}
              </Badge>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Chat Panel (Shown on mobile if thread active) */}
      <div className={`flex min-h-[500px] flex-col ${!mobileShowThread ? "hidden md:flex" : "flex"}`}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/60 p-3 sm:p-4 bg-muted/20">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setMobileShowThread(false)}
              className="md:hidden h-8 px-2 text-xs"
            >
              ← All Chats
            </Button>
            <div>
              <div className="text-sm font-semibold truncate max-w-[200px] sm:max-w-md">{activeThread?.title}</div>
              <div className="text-[11px] text-muted-foreground">{activeThread?.subtitle}</div>
            </div>
          </div>
          {isReadOnly && (
            <Badge variant="secondary" className="gap-1 text-xs">
              <Lock className="h-3 w-3" /> Read-Only
            </Badge>
          )}
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="flex items-center gap-2 bg-destructive/10 p-3 text-xs text-destructive border-b border-destructive/20">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Message Log */}
        <div
          ref={listRef}
          className="flex-1 space-y-3 overflow-y-auto p-6"
          style={{ backgroundImage: "radial-gradient(circle at 20% 10%, rgba(16,185,129,0.05), transparent 50%)" }}
        >
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No messages yet in this ride chat. Say hello!
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((m) => {
                const isMe = m.sender?._id === currentUserId.current;
                const senderName = m.sender?.fullName || "User";
                const formattedTime = new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

                return (
                  <motion.div
                    key={m._id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                  >
                    <div className={`max-w-xs space-y-1 ${isMe ? "items-end text-right" : "items-start text-left"}`}>
                      {!isMe && <div className="text-[10px] font-medium text-muted-foreground px-1">{senderName}</div>}
                      <div
                        className={`rounded-2xl px-4 py-2 text-sm shadow-sm ${
                          isMe ? "bg-brand-gradient text-brand-foreground" : "bg-secondary text-foreground"
                        }`}
                      >
                        {m.message}
                      </div>
                      <div className="text-[10px] text-muted-foreground px-1">{formattedTime}</div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}

          {/* Typing Indicator */}
          {typingUser && (
            <div className="text-xs text-muted-foreground italic animate-pulse">
              {typingUser} is typing…
            </div>
          )}
        </div>

        {/* Composer Input */}
        <div className="border-t border-border/60 p-3">
          <div className="flex items-center gap-2">
            <Input
              value={draft}
              disabled={isReadOnly || readOnlyOverride}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder={isReadOnly || readOnlyOverride ? "Chat closed for completed/cancelled ride" : "Type a message…"}
              className="rounded-2xl flex-1"
            />
            <Button
              disabled={isReadOnly || readOnlyOverride || !draft.trim()}
              onClick={sendMessage}
              size="icon"
              aria-label="Send message"
              className="rounded-2xl bg-brand-gradient text-brand-foreground"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
