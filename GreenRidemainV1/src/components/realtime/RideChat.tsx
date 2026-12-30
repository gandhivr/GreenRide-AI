import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { io, Socket } from "socket.io-client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyMessages } from "@/components/realtime/EmptyStates";
import {
  driverThreads,
  passengerThreads,
  type ChatBooking,
  type RideThread,
} from "@/lib/chat-threads";
import { API_BASE_URL, apiRequest, type DriverRide } from "@/lib/ride-api";
import { currentToken, retryWhenRefused } from "@/lib/live/live-socket";
import { Send, Search, Lock, AlertCircle } from "lucide-react";
import { toast } from "sonner";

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

export interface RideChatProps {
  roleFilter?: "driver" | "passenger" | "admin";
  /** Opens the chat of this ride instead of the list. */
  initialRideId?: string;
  readOnlyOverride?: boolean;
}

const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, "");

export function RideChat({ roleFilter, initialRideId, readOnlyOverride }: RideChatProps) {
  const [threads, setThreads] = useState<RideThread[]>([]);
  const [activeThread, setActiveThread] = useState<RideThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialRideId));

  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const currentUserId = useRef<string | null>(null);
  const lastSent = useRef("");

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

        const listOf = async <T,>(path: string, key: string): Promise<T[]> => {
          const data = await apiRequest<T[] | Record<string, T[]>>(path).catch((err) => {
            if (roleFilter) throw err;
            return []; // both lists were asked for, and a student has no hosted rides
          });
          return Array.isArray(data) ? data : (data?.[key] ?? []);
        };
        const [rides, bookings] = await Promise.all([
          roleFilter === "passenger" ? [] : listOf<DriverRide>("/rides/my", "rides"),
          roleFilter === "driver" ? [] : listOf<ChatBooking>("/bookings/my?limit=100", "bookings"),
        ]);
        const list = driverThreads(rides, initialRideId);
        for (const t of passengerThreads(bookings))
          if (!list.some((own) => own.id === t.id)) list.push(t);

        const wanted = list.find((t) => t.id === initialRideId);
        if (initialRideId && !wanted)
          toast.info("This chat is not open yet", {
            description: "You can write to each other as soon as the driver has accepted your request.",
          });
        setThreads(list);
        setActiveThread(wanted ?? list[0] ?? null);
        setMobileShowThread(Boolean(wanted));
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
    setIsReadOnly(activeThread.closed);

    // 1. Fetch REST chat history
    let open = true;
    const loadHistory = () =>
      apiRequest<{ messages: ChatMessage[]; isReadOnly: boolean }>(`/rides/${activeThread.id}/messages`)
        .then((data) => {
          if (!open) return; // another chat was opened in the meantime
          const history = data.messages || [];
          // Keep what arrived over the live connection while the history was on its way.
          setMessages((shown) => [
            ...history,
            ...shown.filter((m) => !history.some((h) => h._id === m._id)),
          ]);
          setIsReadOnly(activeThread.closed || readOnlyOverride || data.isReadOnly || false);
        })
        .catch((err) => {
          // Who cancelled may no longer read the messages. "Closed" already says so.
          if (open && !(activeThread.closed && err.status === 403))
            setErrorMsg(err.message || "Could not load messages for this ride.");
        });
    void loadHistory();
    if (activeThread.closed)
      return () => {
        open = false; // the server lets nobody into the room of a ride that is over
      };

    // 2. Connect Socket.io
    const socket = io(SOCKET_URL, { auth: currentToken });
    const stopRetry = retryWhenRefused(socket);
    socketRef.current = socket;

    // Messages sent while this phone had no connection are not repeated: read the history again.
    let missed = false;
    const onLost = () => {
      missed = true;
    };
    socket.on("disconnect", onLost);
    socket.on("connect_error", onLost);
    socket.on("connect", () => {
      socket.emit("join_room", { rideId: activeThread.id });
      if (missed) {
        setErrorMsg(null);
        void loadHistory();
      }
      missed = false;
    });

    socket.on("chat_error", (err: { message: string }) => {
      setErrorMsg(err.message);
      // Refused: put the text back so it is not lost (unless something new is being typed).
      const refused = lastSent.current;
      lastSent.current = "";
      if (refused) setDraft((current) => current || refused);
    });

    socket.on("new_message", (msg: ChatMessage) => {
      if (msg.sender?._id === currentUserId.current) lastSent.current = "";
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
    });

    socket.on("user_typing", ({ userName, isTyping }: { userName: string; isTyping: boolean }) => {
      setTypingUser(isTyping ? userName : null);
    });

    return () => {
      open = false;
      stopRetry();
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

    if (!socketRef.current.connected) {
      setErrorMsg("Not connected, so your message was not sent. Please try again in a moment.");
      return;
    }

    setErrorMsg(null);
    lastSent.current = draft.trim();
    socketRef.current.emit("send_message", {
      rideId: activeThread.id,
      message: lastSent.current,
    });

    setDraft("");
  };

  const search = query.trim().toLowerCase();
  const shownThreads = threads.filter((t) =>
    `${t.title} ${t.subtitle}`.toLowerCase().includes(search),
  );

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
        <h4 className="mt-4 text-base font-semibold text-foreground">
          {errorMsg ? "Could not load your chats" : "No Active Ride Chats"}
        </h4>
        <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
          {errorMsg ??
            (roleFilter === "driver"
              ? "The chat of a ride opens when a student has booked a seat. Only the people on that ride can read the messages."
              : "The chat of a ride opens when your seat is booked. Only the people on that ride can read the messages.")}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <a href={roleFilter === "driver" ? "/driver/offer" : "/student/find"}>
            <Button size="sm" className="bg-brand-gradient text-brand-foreground rounded-xl">
              {roleFilter === "driver" ? "Offer a Ride" : "Find a Ride"}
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
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your chats…"
              aria-label="Search your chats"
              className="pl-9 text-xs rounded-xl"
            />
          </div>
        </div>
        <div className="max-h-[520px] divide-y divide-border overflow-y-auto">
          {shownThreads.length === 0 && (
            <p className="p-4 text-center text-xs text-muted-foreground">
              No chat matches your search.
            </p>
          )}
          {shownThreads.map((t) => (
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
        <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3 sm:p-4 bg-muted/20">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setMobileShowThread(false)}
              className="md:hidden h-8 shrink-0 px-2 text-xs"
            >
              ← All Chats
            </Button>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{activeThread?.title}</div>
              <div className="truncate text-[11px] text-muted-foreground">{activeThread?.subtitle}</div>
            </div>
          </div>
          {isReadOnly && (
            <Badge variant="secondary" className="shrink-0 gap-1 whitespace-nowrap text-xs">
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
              {isReadOnly ? "This chat is closed." : "No messages yet in this ride chat. Say hello!"}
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
              placeholder={isReadOnly || readOnlyOverride ? "Chat closed" : "Type a message…"}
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
