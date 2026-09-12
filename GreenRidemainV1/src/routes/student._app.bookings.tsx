import { createFileRoute, Link } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { BookingWorkspace } from "@/components/ride/BookingWorkspace";
export const Route = createFileRoute("/student/_app/bookings")({
  component: () => (
    <SectionPage
      title="My requests and bookings"
      subtitle="A pending request does not reserve seats. Refresh to see the driver’s decision."
      action={
        <Link to="/student/find" className="text-primary underline">
          Find another ride
        </Link>
      }
    >
      <BookingWorkspace />
    </SectionPage>
  ),
});
