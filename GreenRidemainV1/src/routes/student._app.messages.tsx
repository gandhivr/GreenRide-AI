import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RideChat } from "@/components/realtime/RideChat";

export const Route = createFileRoute("/student/_app/messages")({
  component: StudentMessagesPage,
});

function StudentMessagesPage() {
  return (
    <SectionPage
      title="Messages"
      subtitle="Real-time encrypted ride chat with your campus drivers and fellow passengers."
    >
      <RideChat roleFilter="passenger" />
    </SectionPage>
  );
}
