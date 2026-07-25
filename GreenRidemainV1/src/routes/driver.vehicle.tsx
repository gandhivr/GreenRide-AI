import { createFileRoute, Link } from "@tanstack/react-router";
import { StepShell } from "@/components/auth/StepShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Car, ArrowRight, Upload } from "lucide-react";

const STEPS = ["Create account", "OTP verification", "Vehicle", "License", "Await approval", "Dashboard"];

export const Route = createFileRoute("/driver/vehicle")({
  component: () => (
    <StepShell
      role="Driver"
      steps={STEPS}
      currentStep={2}
      title="Register your vehicle"
      subtitle="Add your vehicle details so passengers know exactly what to expect."
    >
      <form className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Make</Label>
            <div className="relative mt-1.5"><Car className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Tesla" /></div>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Model</Label>
            <Input placeholder="Model 3" />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Year</Label>
            <Input placeholder="2024" />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Colour</Label>
            <Input placeholder="Pearl white" />
          </div>
        </div>
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">License plate</Label>
          <Input className="mt-1.5" placeholder="KA 05 GR 4421" />
        </div>
        <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-border/60 bg-secondary/40 p-4 text-sm hover:border-primary/40">
          <Upload className="h-4 w-4 text-primary" />
          Upload vehicle RC & insurance (PDF or images)
          <input type="file" className="hidden" />
        </label>
        <Link to="/driver/license">
          <Button className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow">Continue to license <ArrowRight className="ml-1 h-4 w-4" /></Button>
        </Link>
      </form>
    </StepShell>
  ),
});
