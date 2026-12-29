import { BOOKING_STATE_LABEL, bookingCardState } from "./booking-state";
import { rideWhen, shortPlace, type PickableRide } from "./driver-ride-pick";

/** One entry of the chat list. */
export interface RideThread {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  role: "driver" | "passenger";
  /** The ride or this booking is over: nobody can write here any more. */
  closed: boolean;
}

export interface ChatBooking {
  rideId?: (Partial<PickableRide> & { _id: string }) | string | null;
  bookingStatus?: string;
  driverId?: { fullName?: string } | string | null;
}

/** Rides that did not start. Without a passenger there is nobody to write to. */
const NOT_STARTED = ["scheduled", "upcoming", "expired"];
const OVER = ["completed", "cancelled", "expired"];

type Row = { thread: RideThread; time: number };

/** Rides still to come first, the nearest on top; then the past ones, the latest on top. */
function inOrder(rows: Row[]): RideThread[] {
  return rows
    .sort(
      (a, b) =>
        Number(a.thread.closed) - Number(b.thread.closed) ||
        (a.thread.closed ? b.time - a.time : a.time - b.time),
    )
    .map((r) => r.thread);
}

const titleOf = (ride: Partial<PickableRide>) =>
  `${shortPlace(ride.source?.address)} → ${shortPlace(ride.destination?.address)}`;
const timeOf = (ride: Partial<PickableRide>) => new Date(ride.departureTime ?? 0).getTime();

/**
 * A driver's chats. The weekly routine creates about 28 rides with the same places and times, so each
 * entry needs its date, and rides without a passenger are left out. `wanted` is always kept: the ride
 * whose Chat button was tapped.
 */
export function driverThreads(
  rides: PickableRide[],
  wanted?: string,
  now = Date.now(),
): RideThread[] {
  return inOrder(
    rides
      .filter(
        (r) => r._id === wanted || (r.bookedSeats || 0) > 0 || !NOT_STARTED.includes(r.rideStatus),
      )
      .map((r) => ({
        time: timeOf(r),
        thread: {
          id: r._id,
          title: titleOf(r),
          subtitle: `Your ride · ${rideWhen(r.departureTime, now)}`,
          status: r.rideStatus,
          role: "driver",
          closed: OVER.includes(r.rideStatus),
        },
      })),
  );
}

/** A student's chats: one for each booked ride. */
export function passengerThreads(bookings: ChatBooking[], now = Date.now()): RideThread[] {
  const rows = new Map<string, Row>();
  for (const b of bookings) {
    const ride = typeof b.rideId === "string" ? { _id: b.rideId } : b.rideId;
    if (!ride?._id || rows.has(ride._id)) continue;
    const state = bookingCardState(b.bookingStatus, ride.rideStatus);
    const driver = typeof b.driverId === "object" ? b.driverId?.fullName : undefined;
    rows.set(ride._id, {
      time: timeOf(ride),
      thread: {
        id: ride._id,
        title: ride.source?.address ? titleOf(ride) : "Booked ride",
        subtitle: [driver, ride.departureTime && rideWhen(ride.departureTime, now)]
          .filter(Boolean)
          .join(" · "),
        status: BOOKING_STATE_LABEL[state],
        role: "passenger",
        closed:
          OVER.includes(ride.rideStatus ?? "") || (state !== "confirmed" && state !== "ongoing"),
      },
    });
  }
  return inOrder([...rows.values()]);
}
