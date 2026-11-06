import { RequestSeatPanel } from "@/components/ride/RequestSeatPanel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { rideRequest, campusDateTime, type PassengerRide } from "@/lib/ride-api";
export const Route = createFileRoute("/student/_app/ride/$id")({ component: RideDetails });
function RideDetails() {
  const { id } = Route.useParams();
  const [ride, setRide] = useState<PassengerRide | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    setRide(null);
    rideRequest<{ ride: PassengerRide }>(`/${encodeURIComponent(id)}`)
      .then((data) => {
        if (live) setRide(data.ride);
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [id, retry]);
  return (
    <SectionPage
      title="Ride details"
      subtitle="Review the ride and request seats. Your booking is confirmed only after driver acceptance."
      action={
        <Link to="/student/find">
          <Button variant="outline">Back to search</Button>
        </Link>
      }
    >
      {loading && <p role="status">Loading ride…</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}{" "}
          <Button variant="outline" onClick={() => setRetry((r) => r + 1)}>
            Retry
          </Button>
        </p>
      )}
      {ride && <RequestSeatPanel key={ride._id} ride={ride} />}
      {ride && (
        <article className="space-y-4 rounded-3xl border bg-card p-6">
          <h2 className="text-xl font-semibold">
            {ride.source.address} → {ride.destination.address}
          </h2>
          <p>Driver: {ride.driverId.fullName}</p>
          <div><h3 className="font-semibold">Intermediate stops</h3>{ride.intermediateStops?.length ? <ol className="list-decimal pl-5">{ride.intermediateStops.map((stop,index)=><li key={index}>{stop.name}</li>)}</ol> : <p>Direct ride</p>}</div>
          <p>{campusDateTime(ride.departureTime)} IST</p>
          <p>
            {Math.max(0, ride.availableSeats - ride.bookedSeats)} seats remaining · <span className="font-bold text-emerald-600">Free Campus Ride (₹0)</span>
          </p>
          <p>
            Vehicle: {ride.vehicleId?.company} {ride.vehicleId?.model}
          </p>
          <p>
            Luggage: {ride.allowLuggage ? "Allowed" : "Not available"} · Helmet:{" "}
            {ride.helmetAvailable ? "Available" : "Not provided"}
          </p>
          <p className="text-sm text-muted-foreground">
            Availability can change. Viewing a ride does not reserve a seat.
          </p>
        </article>
      )}
    </SectionPage>
  );
}
