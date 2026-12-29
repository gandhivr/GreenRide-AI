import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RideChat } from "@/components/realtime/RideChat";

export const Route = createFileRoute("/student/_app/messages")({
  // ?ride=<id> opens the chat of that ride (the Chat button on the ride's page).
  validateSearch: (search: Record<string, unknown>): { ride?: string } => ({
    ride: typeof search.ride === "string" ? search.ride : undefined,
  }),
  component: StudentMessagesPage,
});

function StudentMessagesPage() {
  const { ride } = Route.useSearch();
  return (
    <SectionPage
      title="Messages"
      subtitle="Private ride chat with your campus drivers and fellow passengers."
    >
      <RideChat roleFilter="passenger" initialRideId={ride} />
    </SectionPage>
  );
}
