import { createFileRoute, Link } from "@tanstack/react-router";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, Mail, Clock } from "lucide-react";

const STEPS = ["Create account", "Vehicle", "License", "Await approval", "Dashboard"];

export const Route = createFileRoute("/driver/pending")({
  component: () => (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={3}
      title="Awaiting driver approval"
      subtitle="Our team is verifying your vehicle papers and driving license against national databases."
      footer={<span className="flex items-center justify-center gap-2 text-xs"><Mail className="h-4 w-4 text-primary" /> Approvals usually complete within 24 hours</span>}
    >
      <div className="rounded-3xl border border-primary/20 bg-emerald-soft p-6">
        <div className="flex items-center gap-3"><Loader2 className="h-5 w-5 animate-spin text-primary" /><div className="text-sm font-semibold">Verification in progress</div></div>
        <Progress value={45} className="mt-4 h-2" />
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>Step 2 of 4 · RC validation</span>
          <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> ~2 hours remaining</span>
        </div>
      </div>
      <div className="mt-6 grid gap-3 text-sm">
        {[["Identity verified", true], ["Vehicle registered", true], ["License validation", false], ["Insurance check", false], ["Final approval", false]].map(([l, d]) => (
          <div key={l as string} className="flex items-center justify-between rounded-2xl border border-border/60 bg-secondary/40 p-3">
            <span>{l as string}</span><span className={d ? "text-primary" : "text-muted-foreground"}>{d ? "✓ Complete" : "Pending"}</span>
          </div>
        ))}
      </div>
      <Link to="/driver/dashboard">
        <Button className="mt-8 w-full bg-brand-gradient text-brand-foreground shadow-glow">Preview dashboard (demo)</Button>
      </Link>
    </StepShell>
  ),
});
