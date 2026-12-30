/**
 * What a ride request's card shows on the student's bookings page and the driver's requests page
 * (pure, unit-tested).
 *
 * A broadcast (the student asked all nearby drivers) has no ride until a driver accepts it, so it is
 * shown by its own places. It used to read "Ride unavailable" and had no buttons.
 */
interface Place {
  address?: string;
}

export interface RequestCardInput {
  requestStatus: string;
  effectiveStatus: string;
  rideId?: {
    source: Place;
    destination: Place;
    availableSeats: number;
    bookedSeats: number;
  } | null;
  pickupPoint?: Place;
  dropPoint?: Place;
  seatsRequested: number;
  /** When the student wants to travel (missing on old requests). */
  departureTime?: string;
}

export interface RequestCard {
  title: string;
  label: string;
  /** Set only for a request without a ride; a ride has its own departure time. */
  wantedTime: string | null;
  buttons: "accept_reject" | "cancel" | "none";
  acceptBlocked: boolean;
}

const short = (place?: Place) => (place?.address || "").split(",")[0].trim();

export function requestCard(r: RequestCardInput, driver: boolean): RequestCard {
  const status = r.effectiveStatus;
  const ride = r.rideId;
  const pickup = short(r.pickupPoint);
  const drop = short(r.dropPoint);
  const broadcasting = status === "broadcasting";
  const open = broadcasting || status === "pending";

  let title = "Ride unavailable";
  if (ride) title = `${ride.source.address} → ${ride.destination.address}`;
  else if (pickup && drop) title = `${pickup} → ${drop}`;

  let label = status;
  if (broadcasting) label = "Asking nearby drivers";
  else if (!ride && status === "rejected") label = "declined";

  return {
    title,
    label,
    wantedTime: (!ride && r.departureTime) || null,
    buttons: !open ? "none" : driver ? "accept_reject" : "cancel",
    // For a broadcast the server picks the driver's fitting ride, so only it can say no.
    acceptBlocked: ride ? ride.availableSeats - ride.bookedSeats < r.seatsRequested : !broadcasting,
  };
}

/** The server's answer when a driver accepts a broadcast without a ride that fits it. */
export const needsRideFirst = (status: number | undefined, message: string) =>
  status === 404 && /publish a ride/i.test(message);

/**
 * The travel time sent with a broadcast. A chosen time is Ahmedabad time (IST); today without a time
 * means now. null: a later day needs a time, or drivers would be told that the student travels now.
 */
export function broadcastWhen(date: string, time: string, now = Date.now()): string | null {
  if (date && time) return new Date(`${date}T${time}:00+05:30`).toISOString();
  const today = new Date(now + 330 * 60 * 1000).toISOString().slice(0, 10);
  return date > today ? null : new Date(now).toISOString();
}
