import {ComingSoon} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { CampusEvents } from "@/components/community/CampusEvents";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "lucide-react";

export const Route = createFileRoute("/student/_app/events")({
  component: () => true ? <ComingSoon/> : (
    <SectionPage
      title="Campus events"
      subtitle="Upcoming hackathons, festivals and sports — with suggested drivers ready to take you."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Calendar className="h-3 w-3" /> This week</Badge>}
    >
      <CampusEvents />
    </SectionPage>
  ),
});
