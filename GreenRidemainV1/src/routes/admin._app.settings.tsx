import {LiveSettings} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin/_app/settings")({
  component: () => true ? <LiveSettings/> : (
    <SectionPage title="Admin settings" subtitle="Platform-wide configuration and operator preferences.">
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="text-sm font-semibold">Platform</div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {[["Platform fee (%)", "6"], ["Min. trust to drive", "70"], ["Auto-approve threshold", "85"], ["SOS response SLA (min)", "2"]].map(([l, v]) => (
              <div key={l}><Label className="text-xs uppercase tracking-wider text-muted-foreground">{l}</Label><Input className="mt-1.5 h-11 rounded-2xl" defaultValue={v} /></div>
            ))}
          </div>
        </div>
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Toggles</div>
          <div className="mt-4 space-y-3">
            {[["New sign-ups", true], ["Driver onboarding", true], ["Public leaderboard", true], ["Announcements", true]].map(([l, v]) => (
              <div key={l as string} className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-sm">{l as string}</div>
                <Switch defaultChecked={v as boolean} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline">Cancel</Button>
        <Button className="bg-brand-gradient text-brand-foreground shadow-glow">Save changes</Button>
      </div>
    </SectionPage>
  ),
});
