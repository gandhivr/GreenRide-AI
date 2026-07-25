import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RouteCommunity } from "@/components/community/RouteCommunity";
import { Badge } from "@/components/ui/badge";
import { Users } from "lucide-react";

export const Route = createFileRoute("/student/_app/community")({
  component: () => (
    <SectionPage
      title="Route community"
      subtitle="Join neighbors on your route, chat live, and start rides together."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Users className="h-3 w-3" /> 3 communities</Badge>}
    >
      <RouteCommunity name="Gota ↔ LJ Community" drivers={12} students={84} />
      <RouteCommunity name="Bopal ↔ Nirma Community" drivers={7} students={52} />
      <RouteCommunity name="SG Highway ↔ MIT Community" drivers={9} students={61} />
    </SectionPage>
  ),
});
