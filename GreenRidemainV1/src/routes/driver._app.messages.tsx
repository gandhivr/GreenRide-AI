import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send } from "lucide-react";

export const Route = createFileRoute("/driver/_app/messages")({
  component: () => (
    <SectionPage title="Messages" subtitle="Chat with your passengers.">
      <div className="grid gap-0 overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant md:grid-cols-[280px_1fr]">
        <aside className="divide-y divide-border border-r border-border/60">
          {["Ananya Iyer", "Rohan Verma", "Priya Nair"].map((n, i) => (
            <button key={n} className={`flex w-full items-center gap-3 p-3 text-left hover:bg-secondary/40 ${i === 0 ? "bg-emerald-soft" : ""}`}>
              <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{n.split(" ").map(x => x[0]).join("")}</div>
              <div className="flex-1"><div className="text-sm font-semibold">{n}</div><div className="text-xs text-muted-foreground">See you at 8:15!</div></div>
            </button>
          ))}
        </aside>
        <div className="flex flex-col">
          <div className="flex-1 space-y-3 p-6">
            {[["them", "Hi Aditi, can I bring a small backpack?"], ["me", "Of course, plenty of space!"], ["them", "Thanks 🙏"]].map(([who, msg], i) => (
              <div key={i} className={`flex ${who === "me" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-xs rounded-2xl px-4 py-2 text-sm ${who === "me" ? "bg-brand-gradient text-brand-foreground" : "bg-secondary text-foreground"}`}>{msg}</div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 border-t border-border/60 p-3">
            <Input placeholder="Reply…" className="rounded-2xl" />
            <Button size="icon" className="bg-brand-gradient text-brand-foreground"><Send className="h-4 w-4" /></Button>
          </div>
        </div>
      </div>
    </SectionPage>
  ),
});
