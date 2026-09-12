import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { BookingWorkspace } from "@/components/ride/BookingWorkspace";
export const Route = createFileRoute("/driver/_app/requests")({
  component: () => (
    <SectionPage
      title="Incoming requests"
      subtitle="Review passengers on your rides. Acceptance confirms a booking only when seats remain."
    >
      <BookingWorkspace driver />
    </SectionPage>
  ),
});
