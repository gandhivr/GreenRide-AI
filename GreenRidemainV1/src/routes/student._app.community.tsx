import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Users, Clock } from "lucide-react";
import { GlassCard } from "@/components/premium/GlassCard";

export const Route = createFileRoute("/student/_app/community")({
  component: () => (
    <SectionPage
      title="Route Community"
      subtitle="Connect with verified LJ University riders on your regular commuting route."
      action={
        <Badge variant="outline" className="gap-1 text-primary border-primary/30">
          <Clock className="h-3.5 w-3.5" /> Coming Soon
        </Badge>
      }
    >
      <GlassCard className="py-16 text-center space-y-3">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-soft text-primary">
          <Users className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-bold text-foreground">Campus Communities & Events</h3>
        <p className="max-w-md mx-auto text-xs text-muted-foreground leading-relaxed">
          Route-specific group pooling and university event travel groups will be enabled in the next GreenRide campus update. Use "Find a Ride" or "Offer a Ride" to match with commuters directly.
        </p>
      </GlassCard>
    </SectionPage>
  ),
});
