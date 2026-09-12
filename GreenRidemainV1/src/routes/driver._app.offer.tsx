import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { RideEditor } from "@/components/driver/RideEditor";
export const Route = createFileRoute("/driver/_app/offer")({
  component: () => (
    <SectionPage
      title="Offer a ride"
      subtitle="Choose your route, review the details, and publish."
    >
      <RideEditor />
    </SectionPage>
  ),
});
