import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail } from "lucide-react";

export const Route = createFileRoute("/forgot-password")({
  component: () => (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email a secure reset link to your college account."
      footer={<Link to="/login" className="text-primary hover:underline">Back to sign in</Link>}
    >
      <form className="space-y-4">
        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">College email</Label>
          <div className="relative mt-1.5">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="you@college.edu" />
          </div>
        </div>
        <Button className="w-full bg-brand-gradient text-brand-foreground shadow-glow">Send reset link</Button>
      </form>
    </AuthShell>
  ),
});
