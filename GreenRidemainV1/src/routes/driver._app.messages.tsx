import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RideChat } from "@/components/realtime/RideChat";

export const Route = createFileRoute("/driver/_app/messages")({
  component: DriverMessagesPage,
});

function DriverMessagesPage() {
  return (
    <SectionPage
      title="Driver Messages"
      subtitle="Real-time in-ride messaging with your booked passengers."
    >
      <RideChat roleFilter="driver" />
    </SectionPage>
  );
}
