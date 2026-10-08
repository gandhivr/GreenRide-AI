import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Pencil, Trash2, Send, Eye } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";

const INITIAL_ANN = [
  { id: "1", title: "Semester break — reduced ride frequency", body: "Rides will run at 60% capacity during winter break. Book early.", audience: "All campuses", when: "2 hours ago", status: "live", views: 3128 },
  { id: "2", title: "New EV incentive — 2× green points", body: "Book any EV ride this week and earn double green points.", audience: "LJ Campus", when: "yesterday", status: "live", views: 1842 },
  { id: "3", title: "Safety drill this Friday, 5 PM", body: "Mandatory campus safety drill. Please review the SOS flow.", audience: "Engineering Block", when: "3 days ago", status: "draft", views: 0 },
  { id: "4", title: "Ramp-up: new drivers onboarding", body: "12 new drivers joining next week — expect faster ETAs.", audience: "All campuses", when: "5 days ago", status: "archived", views: 4210 },
];

const STATUS_STYLE: Record<string, string> = {
  live: "bg-emerald-soft text-primary hover:bg-emerald-soft",
  draft: "bg-amber-500/15 text-amber-600 hover:bg-amber-500/15",
  archived: "bg-secondary text-muted-foreground hover:bg-secondary",
};

export const Route = createFileRoute("/admin/_app/announcements")({
  component: AnnouncementsPage,
});

function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState(INITIAL_ANN);
  const [title, setTitle] = useState("");
  const [audience, setAudience] = useState("All campuses");
  const [message, setMessage] = useState("");

  const handlePublish = () => {
    if (!title.trim() || !message.trim()) {
      toast.error("Please fill in title and message");
      return;
    }
    const newAnn = {
      id: Date.now().toString(),
      title: title.trim(),
      body: message.trim(),
      audience: audience.trim() || "All campuses",
      when: "Just now",
      status: "live",
      views: 1,
    };
    setAnnouncements([newAnn, ...announcements]);
    setTitle("");
    setMessage("");
    toast.success("Announcement published!", {
      description: "Broadcast has been sent to selected campus groups.",
    });
  };

  const handleSaveDraft = () => {
    if (!title.trim()) {
      toast.error("Please provide at least a title");
      return;
    }
    const newDraft = {
      id: Date.now().toString(),
      title: title.trim(),
      body: message.trim() || "Draft content pending...",
      audience: audience.trim() || "All campuses",
      when: "Just now",
      status: "draft",
      views: 0,
    };
    setAnnouncements([newDraft, ...announcements]);
    setTitle("");
    setMessage("");
    toast.info("Draft saved");
  };

  const handleDelete = (id: string) => {
    setAnnouncements(announcements.filter((a) => a.id !== id));
    toast.success("Announcement removed");
  };

  return (
    <SectionPage
      title="Announcements"
      subtitle="Broadcast messages to students and drivers across campuses."
      action={
        <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary">
          {announcements.filter((a) => a.status === "live").length} live · {announcements.filter((a) => a.status === "draft").length} draft
        </Badge>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">New announcement</div>
              <div className="text-xs text-muted-foreground">Reaches recipients within seconds</div>
            </div>
            <Badge variant="outline">Composer</Badge>
          </div>
          <div className="mt-4 space-y-4">
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1.5"
                placeholder="e.g. Campus EV Shuttle Route Extension"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Audience</Label>
              <Input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="mt-1.5"
                placeholder="All campuses · Students · Drivers"
              />
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Message</Label>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1.5 min-h-32"
                placeholder="Write a clear, actionable message for students and drivers…"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (!title.trim() && !message.trim()) {
                    toast.info("Nothing to preview yet");
                  } else {
                    toast.info(`Preview: "${title}" - ${message.slice(0, 50)}...`);
                  }
                }}
              >
                <Eye className="mr-1 h-4 w-4" /> Preview
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={handleSaveDraft}>Save draft</Button>
                <Button onClick={handlePublish} className="bg-brand-gradient text-brand-foreground shadow-glow">
                  <Send className="mr-1 h-4 w-4" /> Publish
                </Button>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="space-y-3">
          {announcements.map((a, i) => (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 * i }}
              className="group rounded-3xl border border-border/60 bg-card p-5 shadow-elegant transition-all hover:-translate-y-0.5 hover:shadow-glow"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{a.title}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{a.body}</p>
                </div>
                <Badge className={STATUS_STYLE[a.status]}>{a.status}</Badge>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="text-[11px] text-muted-foreground">{a.audience} · {a.when} · {a.views.toLocaleString()} views</div>
                <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  {a.status === "draft" && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setAnnouncements(announcements.map((item) => item.id === a.id ? { ...item, status: "live" } : item));
                        toast.success("Draft published!");
                      }}
                      className="h-7 bg-brand-gradient text-brand-foreground"
                    >
                      <Send className="mr-1 h-3 w-3" /> Publish
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                    aria-label="Delete"
                    onClick={() => handleDelete(a.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </SectionPage>
  );
}
