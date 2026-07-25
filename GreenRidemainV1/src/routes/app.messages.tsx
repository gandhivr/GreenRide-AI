import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, MapPin, Circle } from "lucide-react";

export const Route = createFileRoute("/app/messages")({
  component: Messages,
});

const threads = [
  { name: "Aditi Sharma", last: "See you at North Gate at 8:15!", time: "2m", unread: 2, avatar: "AS", online: true },
  { name: "Rohan Verma", last: "Cool, I'll grab the helmet.", time: "18m", unread: 0, avatar: "RV", online: true },
  { name: "Priya Nair", last: "Can we shift to 09:15?", time: "1h", unread: 1, avatar: "PN", online: false },
  { name: "Kabir Menon", last: "Thanks for the ride! ⭐️⭐️⭐️⭐️⭐️", time: "1d", unread: 0, avatar: "KM", online: false },
];

const messages = [
  { me: false, text: "Hey! Confirming for tomorrow — North Gate 8:15?", t: "8:02 AM" },
  { me: true, text: "Yes, I'll be there by 8:12.", t: "8:03 AM" },
  { me: false, text: "Perfect. I'll be in the white Model 3 near the fountain.", t: "8:03 AM" },
  { me: true, text: "Got it. Sharing my live location closer to time.", t: "8:04 AM" },
];

function Messages() {
  return (
    <div className="space-y-6">
      <PageHeader title="Messages" subtitle="Ride-scoped chat. Auto-deletes after the ride ends." />

      <div className="grid gap-0 overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant md:grid-cols-[320px_1fr] h-[70vh]">
        <div className="border-r border-border/60">
          <div className="border-b border-border/60 p-4">
            <Input placeholder="Search rides…" className="rounded-xl" />
          </div>
          <div className="divide-y divide-border">
            {threads.map((t, i) => (
              <div key={t.name} className={`flex cursor-pointer items-center gap-3 p-4 hover:bg-secondary/50 ${i === 0 ? "bg-emerald-soft/40" : ""}`}>
                <div className="relative">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{t.avatar}</div>
                  {t.online && <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-primary" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <div className="truncate text-sm font-semibold">{t.name}</div>
                    <div className="text-[10px] text-muted-foreground">{t.time}</div>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{t.last}</div>
                </div>
                {t.unread > 0 && <Badge className="h-5 min-w-5 rounded-full px-1.5 text-[10px]">{t.unread}</Badge>}
              </div>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between border-b border-border/60 p-4">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">AS</div>
              <div>
                <div className="text-sm font-semibold">Aditi Sharma</div>
                <div className="flex items-center gap-1 text-[10px] text-primary"><Circle className="h-2 w-2 fill-primary" /> Online · Ride at 08:15 AM</div>
              </div>
            </div>
            <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">Auto-deletes in 6h</Badge>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.me ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${m.me ? "bg-brand-gradient text-brand-foreground" : "bg-secondary/70"}`}>
                  <div>{m.text}</div>
                  <div className={`mt-1 text-[10px] ${m.me ? "text-white/70" : "text-muted-foreground"}`}>{m.t}</div>
                </div>
              </div>
            ))}
            <div className="flex justify-start">
              <div className="rounded-2xl bg-secondary/70 px-4 py-3 text-sm">
                <div className="flex gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:-.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:-.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" />
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-border/60 p-4">
            <div className="flex items-center gap-2">
              <Button size="icon" variant="ghost"><MapPin className="h-4 w-4" /></Button>
              <Input placeholder="Type a message…" className="rounded-2xl" />
              <Button className="bg-brand-gradient text-brand-foreground"><Send className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
