import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SectionPage } from "@/components/role/SectionPage";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyMessages } from "@/components/realtime/EmptyStates";
import {
  Send, Search, MapPin, Image as ImageIcon, Smile, Check, CheckCheck,
  Car, Timer, Paperclip,
} from "lucide-react";

export const Route = createFileRoute("/student/_app/messages")({
  component: MessagesPage,
});

type Msg = {
  id: string;
  who: "me" | "them";
  kind?: "text" | "location" | "image" | "ride";
  text?: string;
  seen?: boolean;
  time: string;
};

const THREADS = [
  { id: "t1", name: "Aditi Sharma", last: "See you at 8:15!", t: "2m", unread: 1, online: true },
  { id: "t2", name: "Rohan Verma", last: "Sure, I'll wait.", t: "1h", unread: 0, online: true },
  { id: "t3", name: "Priya Nair", last: "Thanks for the ride ⭐", t: "yday", unread: 0, online: false },
  { id: "t4", name: "Kabir Menon", last: "Helmet available.", t: "2d", unread: 0, online: false },
];

const INITIAL: Msg[] = [
  { id: "m1", who: "them", kind: "text", text: "Hey Ananya! I'll be at North Gate at 8:12.", seen: true, time: "8:10" },
  { id: "m2", who: "me", kind: "text", text: "Perfect. I'll be at the pillar near the guard.", seen: true, time: "8:10" },
  { id: "m3", who: "them", kind: "ride", time: "8:11" },
  { id: "m4", who: "them", kind: "text", text: "Tesla Model 3, white. See you at 8:15!", seen: true, time: "8:11" },
];

function MessagesPage() {
  const [active, setActive] = useState(THREADS[0]);
  const [messages, setMessages] = useState<Msg[]>(INITIAL);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(true);
  const [autoDelete, setAutoDelete] = useState(true);
  const [ttl, setTtl] = useState(24 * 60 * 60); // seconds
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setTyping((v) => !v), 4500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!autoDelete) return;
    const t = setInterval(() => setTtl((s) => Math.max(0, s - 60)), 60_000);
    return () => clearInterval(t);
  }, [autoDelete]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 999999, behavior: "smooth" });
  }, [messages]);

  const send = (m?: Partial<Msg>) => {
    const text = (m?.text ?? draft).trim();
    if (!m?.kind && !text) return;
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), who: "me", kind: m?.kind ?? "text", text, seen: false, time: "now" },
    ]);
    setDraft("");
    setTimeout(() => {
      setMessages((prev) => prev.map((x) => (x.who === "me" ? { ...x, seen: true } : x)));
    }, 900);
  };

  const ttlLabel = useMemo(() => {
    const h = Math.floor(ttl / 3600);
    const m = Math.floor((ttl % 3600) / 60);
    return `${h}h ${m}m`;
  }, [ttl]);

  return (
    <SectionPage
      title="Messages"
      subtitle="Premium chat with typing, seen and auto-delete after ride."
      action={<Badge variant="outline" className="gap-1"><Timer className="h-3 w-3" /> Auto-delete {ttlLabel}</Badge>}
    >
      <div className="grid gap-0 overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant md:grid-cols-[300px_1fr]">
        {/* Thread list */}
        <aside className="border-b border-border/60 md:border-b-0 md:border-r">
          <div className="p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search chats…" className="pl-9" />
            </div>
          </div>
          <div className="max-h-[520px] divide-y divide-border overflow-y-auto">
            {THREADS.length === 0 ? (
              <div className="p-6"><EmptyMessages /></div>
            ) : THREADS.map((t) => (
              <motion.button
                key={t.id}
                whileHover={{ x: 3 }}
                onClick={() => setActive(t)}
                className={`flex w-full items-center gap-3 p-3 text-left transition-colors ${active.id === t.id ? "bg-emerald-soft" : "hover:bg-secondary/40"}`}
              >
                <div className="relative">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
                    {t.name.split(" ").map((n) => n[0]).join("")}
                  </div>
                  {t.online && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <div className="truncate text-sm font-semibold">{t.name}</div>
                    <div className="text-[10px] text-muted-foreground">{t.t}</div>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{t.last}</div>
                </div>
                {t.unread > 0 && (
                  <motion.span
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="grid h-5 w-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground"
                  >
                    {t.unread}
                  </motion.span>
                )}
              </motion.button>
            ))}
          </div>
        </aside>

        {/* Chat */}
        <div className="flex min-h-[560px] flex-col">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border/60 p-4">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
                  {active.name.split(" ").map((n) => n[0]).join("")}
                </div>
                {active.online && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-emerald-500" />}
              </div>
              <div>
                <div className="text-sm font-semibold">{active.name}</div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <motion.span
                    animate={{ opacity: [1, 0.4, 1] }}
                    transition={{ duration: 1.6, repeat: Infinity }}
                    className={`h-1.5 w-1.5 rounded-full ${active.online ? "bg-emerald-500" : "bg-muted-foreground"}`}
                  />
                  {active.online ? (typing ? "typing…" : "Online now") : "Last seen 1h ago"}
                </div>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={autoDelete}
                onChange={(e) => setAutoDelete(e.target.checked)}
                className="accent-emerald-600"
              />
              Auto-delete after ride
            </label>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-6" style={{ backgroundImage: "radial-gradient(circle at 20% 10%, rgba(16,185,129,0.05), transparent 50%)" }}>
            {messages.length === 0 ? (
              <EmptyMessages />
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((m) => (
                  <motion.div
                    key={m.id}
                    layout
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className={`flex ${m.who === "me" ? "justify-end" : "justify-start"}`}
                  >
                    <div className={`max-w-xs space-y-1 ${m.who === "me" ? "items-end" : "items-start"}`}>
                      <MessageBubble m={m} />
                      <div className={`flex items-center gap-1 text-[10px] text-muted-foreground ${m.who === "me" ? "justify-end" : ""}`}>
                        <span>{m.time}</span>
                        {m.who === "me" && (m.seen ? <CheckCheck className="h-3 w-3 text-emerald-500" /> : <Check className="h-3 w-3" />)}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}

            {/* Typing indicator */}
            <AnimatePresence>
              {typing && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex justify-start"
                >
                  <div className="flex items-center gap-1 rounded-2xl bg-secondary px-3 py-2">
                    {[0, 0.15, 0.3].map((d) => (
                      <motion.span
                        key={d}
                        className="block h-1.5 w-1.5 rounded-full bg-muted-foreground"
                        animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: d }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Composer */}
          <div className="border-t border-border/60 p-3">
            <div className="mb-2 flex items-center gap-2">
              <QuickAction icon={MapPin} label="Location" onClick={() => send({ kind: "location", text: "📍 Shared live location" })} />
              <QuickAction icon={ImageIcon} label="Image" onClick={() => send({ kind: "image", text: "photo.jpg" })} />
              <QuickAction icon={Car} label="Ride card" onClick={() => send({ kind: "ride" })} />
              <QuickAction icon={Paperclip} label="File" />
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && send()}
                  placeholder="Type a message…"
                  className="rounded-2xl pr-10"
                />
                <Smile className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              </div>
              <Button onClick={() => send()} size="icon" className="rounded-2xl bg-brand-gradient text-brand-foreground">
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </SectionPage>
  );
}

function QuickAction({ icon: Icon, label, onClick }: { icon: any; label: string; onClick?: () => void }) {
  return (
    <motion.button
      whileHover={{ y: -1 }} whileTap={{ scale: 0.96 }}
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-full border border-border bg-secondary/40 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
    >
      <Icon className="h-3.5 w-3.5" /> {label}
    </motion.button>
  );
}

function MessageBubble({ m }: { m: Msg }) {
  const mine = m.who === "me";
  const base = `rounded-2xl px-4 py-2 text-sm shadow-sm ${mine ? "bg-brand-gradient text-brand-foreground" : "bg-secondary text-foreground"}`;

  if (m.kind === "location") {
    return (
      <div className={`${base} min-w-[220px]`}>
        <div className="mb-2 flex items-center gap-2 text-xs opacity-90">
          <MapPin className="h-3.5 w-3.5" /> Live location
        </div>
        <div className="h-24 rounded-xl bg-white/20"
          style={{ backgroundImage: "repeating-linear-gradient(45deg,rgba(255,255,255,0.15) 0 8px,transparent 8px 16px)" }} />
        <div className="mt-2 text-[11px] opacity-80">Updated just now</div>
      </div>
    );
  }
  if (m.kind === "image") {
    return (
      <div className={base}>
        <div className="mb-1 flex items-center gap-2 text-xs opacity-90">
          <ImageIcon className="h-3.5 w-3.5" /> {m.text}
        </div>
        <div className="h-32 w-48 rounded-xl bg-white/20"
          style={{ background: "linear-gradient(135deg,#a7f3d0,#6ee7b7,#34d399)" }} />
      </div>
    );
  }
  if (m.kind === "ride") {
    return (
      <div className="min-w-[240px] rounded-2xl border border-border/60 bg-card p-3 text-foreground shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
          <Car className="h-3.5 w-3.5" /> Ride card
        </div>
        <div className="mt-2 text-sm font-semibold">North Gate → Main Campus</div>
        <div className="text-xs text-muted-foreground">Tesla Model 3 · 08:15 · ₹22</div>
        <div className="mt-2 flex gap-2">
          <Button size="sm" className="h-7 rounded-lg bg-brand-gradient text-brand-foreground">View</Button>
          <Button size="sm" variant="outline" className="h-7 rounded-lg">Track</Button>
        </div>
      </div>
    );
  }
  return <div className={base}>{m.text}</div>;
}
