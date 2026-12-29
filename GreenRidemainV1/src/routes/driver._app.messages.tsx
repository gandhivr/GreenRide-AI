import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RideChat } from "@/components/realtime/RideChat";

export const Route = createFileRoute("/driver/_app/messages")({
  // ?ride=<id> opens the chat of that ride (the Chat button on the ride's page).
  validateSearch: (search: Record<string, unknown>): { ride?: string } => ({
    ride: typeof search.ride === "string" ? search.ride : undefined,
  }),
  component: DriverMessagesPage,
});

function DriverMessagesPage() {
  const { ride } = Route.useSearch();
  return (
    <SectionPage
      title="Driver Messages"
      subtitle="Real-time in-ride messaging with your booked passengers."
    >
      <RideChat roleFilter="driver" initialRideId={ride} />
    </SectionPage>
  );
}
