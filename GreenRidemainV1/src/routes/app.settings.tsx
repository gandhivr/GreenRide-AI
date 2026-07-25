import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/parts";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/app/settings")({
  component: Settings,
});

function Settings() {
  return (
    <div className="space-y-8">
      <PageHeader title="Settings" subtitle="Preferences, safety and notifications." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant lg:col-span-2">
          <div className="text-sm font-semibold">Account</div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field label="Display name" placeholder="Ananya Iyer" />
            <Field label="Phone" placeholder="+91 98••• 21" />
            <Field label="Emergency contact" placeholder="Mom · +91 98••• 44" />
            <Field label="Home hostel" placeholder="North Gate — Block C" />
          </div>
        </div>

        <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
          <div className="text-sm font-semibold">Safety</div>
          <div className="mt-4 space-y-3">
            {[
              ["Share live ride with contacts", true],
              ["Auto SOS if off-route > 800m", true],
              ["Show only women drivers", false],
              ["Require helmet-provided rides", true],
            ].map(([l, v]) => (
              <div key={l as string} className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
                <div className="text-sm">{l as string}</div>
                <Switch defaultChecked={v as boolean} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-border/60 bg-card p-6 shadow-elegant">
        <div className="text-sm font-semibold">Notifications</div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {["Ride confirmations", "Driver arriving", "Weekly green report", "Leaderboard changes", "Campus announcements", "Marketing emails"].map((n) => (
            <div key={n} className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
              <div className="text-sm">{n}</div>
              <Switch defaultChecked={n !== "Marketing emails"} />
            </div>
          ))}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline">Cancel</Button>
          <Button className="bg-brand-gradient text-brand-foreground shadow-glow">Save changes</Button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, placeholder }: { label: string; placeholder: string }) {
  return (
    <div>
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      <Input className="mt-1.5 h-11 rounded-2xl" placeholder={placeholder} />
    </div>
  );
}
