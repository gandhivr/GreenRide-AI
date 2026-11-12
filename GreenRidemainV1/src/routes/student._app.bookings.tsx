import { createFileRoute, Link } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { BookingWorkspace } from "@/components/ride/BookingWorkspace";
import { Button } from "@/components/ui/button";
import { Car, Search } from "lucide-react";

export const Route = createFileRoute("/student/_app/bookings")({
  component: () => (
    <SectionPage
      title="Ride Activity & Bookings"
      subtitle="Track live trips, review upcoming carpools, and manage your campus ride requests."
      action={
        <Link to="/student/find">
          <Button size="sm" className="rounded-xl bg-brand-gradient text-brand-foreground font-bold shadow-glow">
            <Search className="mr-1.5 h-3.5 w-3.5" /> Find a Ride
          </Button>
        </Link>
      }
    >
      <BookingWorkspace />
    </SectionPage>
  ),
});
