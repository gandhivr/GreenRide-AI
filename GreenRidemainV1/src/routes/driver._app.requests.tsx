import { createFileRoute } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { RequestCard, type RequestItem } from "@/components/driver/RequestCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { stagger } from "@/components/student/motion";
import { Inbox, Clock, CheckCircle2, X } from "lucide-react";

const REQUESTS: RequestItem[] = [
  { id: "q1", name: "Ananya Iyer", avatar: "AI", photoHue: 158, college: "CS '26", from: "North Gate Hostel", to: "Main Campus — Block A", distanceKm: 3.4, trust: 96, aiMatch: 98, rating: 4.9, time: "08:15 AM", note: "Prefer window seat, small backpack." },
  { id: "q2", name: "Rohan Verma", avatar: "RV", photoHue: 220, college: "ME '25", from: "East Residency", to: "Engineering Block", distanceKm: 2.1, trust: 92, aiMatch: 94, rating: 4.8, time: "08:20 AM" },
  { id: "q3", name: "Priya Nair", avatar: "PN", photoHue: 290, college: "AR '26", from: "Library Lane", to: "Innovation Hub", distanceKm: 4.8, trust: 99, aiMatch: 91, rating: 5.0, time: "08:30 AM", note: "Carrying a laptop bag." },
  { id: "q4", name: "Kabir Menon", avatar: "KM", photoHue: 30, college: "CE '25", from: "South Gate", to: "Sports Complex", distanceKm: 1.6, trust: 88, aiMatch: 86, rating: 4.7, time: "08:45 AM" },
];

export const Route = createFileRoute("/driver/_app/requests")({
  component: Requests,
});

function Requests() {
  const [items, setItems] = useState(REQUESTS);
  const [accepted, setAccepted] = useState<RequestItem[]>([]);
  const [rejected, setRejected] = useState<RequestItem[]>([]);

  const act = (id: string, kind: "accept" | "reject") => {
    const r = items.find((i) => i.id === id);
    if (!r) return;
    setItems(items.filter((i) => i.id !== id));
    if (kind === "accept") setAccepted([r, ...accepted]);
    else setRejected([r, ...rejected]);
  };

  return (
    <SectionPage
      title="Booking requests"
      subtitle="Incoming passenger requests waiting for your response."
      action={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="border-primary/30 bg-emerald-soft text-primary"><Inbox className="mr-1 h-3 w-3" /> {items.length} pending</Badge>
          <Button variant="outline" size="sm"><CheckCircle2 className="mr-1 h-3 w-3" /> Auto-accept AI 95%+</Button>
        </div>
      }
    >
      <Tabs defaultValue="pending" className="space-y-4">
        <TabsList className="rounded-2xl bg-secondary/50 p-1">
          <TabsTrigger value="pending" className="rounded-xl gap-2"><Clock className="h-3 w-3" /> Pending ({items.length})</TabsTrigger>
          <TabsTrigger value="accepted" className="rounded-xl gap-2"><CheckCircle2 className="h-3 w-3" /> Accepted ({accepted.length})</TabsTrigger>
          <TabsTrigger value="rejected" className="rounded-xl gap-2"><X className="h-3 w-3" /> Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending">
          {items.length === 0 ? (
            <Empty text="You're all caught up. New requests will land here." />
          ) : (
            <motion.div variants={stagger()} initial="hidden" animate="show" className="space-y-3">
              {items.map((r) => (
                <RequestCard key={r.id} r={r} onAccept={() => act(r.id, "accept")} onReject={() => act(r.id, "reject")} />
              ))}
            </motion.div>
          )}
        </TabsContent>
        <TabsContent value="accepted">
          {accepted.length === 0 ? <Empty text="No accepted requests yet." /> : (
            <div className="space-y-3">{accepted.map((r) => <RequestCard key={r.id} r={r} />)}</div>
          )}
        </TabsContent>
        <TabsContent value="rejected">
          {rejected.length === 0 ? <Empty text="No rejected requests." /> : (
            <div className="space-y-3">{rejected.map((r) => <RequestCard key={r.id} r={r} />)}</div>
          )}
        </TabsContent>
      </Tabs>
    </SectionPage>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-border/60 bg-card p-10 text-center shadow-sm">
      <Inbox className="mx-auto h-8 w-8 text-muted-foreground" />
      <div className="mt-3 text-sm font-semibold">Nothing here</div>
      <div className="text-xs text-muted-foreground">{text}</div>
    </div>
  );
}