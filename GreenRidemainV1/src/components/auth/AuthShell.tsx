import { Link } from "@tanstack/react-router";
import { Leaf, Mail, Lock, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ReactNode } from "react";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-background md:grid-cols-2">
      <div className="relative hidden overflow-hidden md:block">
        <div className="absolute inset-0 bg-hero" />
        <div className="relative z-10 flex h-full flex-col justify-between p-10">
          <Link to="/" className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
              <Leaf className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold">GreenRide.AI</span>
          </Link>
          <div className="max-w-md">
            <div className="rounded-3xl glass p-6 shadow-elegant">
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <ShieldCheck className="h-4 w-4" /> Verified student network
              </div>
              <p className="mt-3 text-2xl font-black leading-tight">
                "GreenRide is how our campus moves. Safer rides, smaller footprint."
              </p>
              <div className="mt-4 flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">AI</div>
                <div>
                  <div className="text-sm font-semibold">Campus mobility</div>
                  <div className="text-xs text-muted-foreground">Illustrative student experience</div>
                </div>
              </div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground">© {new Date().getFullYear()} GreenRide AI</div>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 pt-[calc(1.5rem+var(--sat,3.25rem))] pb-[calc(3rem+var(--sab,3.75rem))] md:p-12">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 flex items-center gap-2 md:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold">GreenRide.AI</span>
          </Link>
          <h1 className="text-3xl font-black tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

export function LoginForm() {
  return (
    <form className="space-y-4">
      <div>
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">College email</Label>
        <div className="relative mt-1.5">
          <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="ananya@iit.ac.in" />
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">Password</Label>
          <Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot?</Link>
        </div>
        <div className="relative mt-1.5">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" type="password" placeholder="••••••••" />
        </div>
      </div>
      <Link to="/app">
        <Button className="mt-2 w-full bg-brand-gradient text-brand-foreground shadow-glow">
          Sign in <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </Link>
      <div className="relative my-4 text-center text-xs text-muted-foreground">
        <div className="absolute inset-x-0 top-1/2 -z-10 h-px bg-border" />
        <span className="bg-background px-3">or</span>
      </div>
      <Button variant="outline" className="w-full">Continue with College SSO</Button>
    </form>
  );
}
