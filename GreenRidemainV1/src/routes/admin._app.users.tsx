import {LiveUsers} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { LEADERS } from "@/lib/greenride-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, MoreHorizontal } from "lucide-react";

export const Route = createFileRoute("/admin/_app/users")({
  component: () => true ? <LiveUsers/> : (
    <SectionPage title="Manage users" subtitle="Search, filter, and moderate all users on the platform." action={
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="w-64 rounded-full pl-9" placeholder="Search users…" /></div>
    }>
      <div className="flex flex-wrap gap-2 text-xs">
        {["All", "Students", "Drivers", "Admins", "Banned"].map((t, i) => (
          <button key={t} className={`rounded-full border px-3 py-1 ${i === 0 ? "border-primary/30 bg-emerald-soft text-primary" : "border-border/60 bg-secondary/40"}`}>{t}</button>
        ))}
      </div>
      <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
        <div className="grid grid-cols-[1fr_120px_120px_100px_60px] border-b border-border/60 bg-secondary/40 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          <div>User</div><div>Role</div><div>Trust</div><div>Status</div><div></div>
        </div>
        {LEADERS.concat(LEADERS).map((u, i) => (
          <div key={i} className="grid grid-cols-[1fr_120px_120px_100px_60px] items-center border-b border-border/60 px-5 py-4 text-sm last:border-b-0">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">{u.avatar}</div>
              <div><div className="font-semibold">{u.name}</div><div className="text-xs text-muted-foreground">{u.college}</div></div>
            </div>
            <div><Badge variant="outline">{i % 3 === 0 ? "Driver" : "Student"}</Badge></div>
            <div className="font-semibold">{90 + (i % 10)}</div>
            <div><Badge className={i % 5 === 0 ? "bg-warning/15 text-warning hover:bg-warning/15" : "bg-emerald-soft text-primary hover:bg-emerald-soft"}>{i % 5 === 0 ? "Under review" : "Active"}</Badge></div>
            <Button size="icon" variant="ghost"><MoreHorizontal className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
    </SectionPage>
  ),
});
