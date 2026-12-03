/**
 * What a passenger's booking card should show (pure, unit-tested).
 *
 * The booking's own status decides first: a cancelled booking on a ride that is still scheduled is
 * cancelled (it used to be shown as "confirmed" with boarding-code, tracking and cancel buttons), and a
 * no-show on a completed ride is a no-show (it used to be shown as completed with points).
 */
export type BookingCardState = "confirmed" | "ongoing" | "completed" | "no_show" | "cancelled";

export function bookingCardState(bookingStatus?: string, rideStatus?: string): BookingCardState {
  if (bookingStatus === "cancelled" || rideStatus === "cancelled") return "cancelled";
  if (bookingStatus === "no_show") return "no_show";
  if (bookingStatus === "completed") return "completed";
  if (bookingStatus === "ongoing") return "ongoing";
  if (rideStatus === "completed") return "completed";
  if (rideStatus === "ongoing" || rideStatus === "active") return "ongoing";
  return "confirmed";
}

export const BOOKING_STATE_LABEL: Record<BookingCardState, string> = {
  confirmed: "confirmed",
  ongoing: "on the ride",
  completed: "completed",
  no_show: "not boarded",
  cancelled: "cancelled",
};

/** Passengers may cancel only up to this many minutes before departure (server rule). */
export const CANCEL_CUTOFF_MINUTES = 15;

/** null when cancelling is still allowed; otherwise the reason to show instead of a dead button. */
export function cancelBlockedReason(departureTime: string | undefined, now = Date.now()): string | null {
  if (!departureTime) return null;
  const minutesLeft = (new Date(departureTime).getTime() - now) / 60000;
  if (minutesLeft < CANCEL_CUTOFF_MINUTES) {
    return `Too close to departure to cancel here (bookings can be cancelled up to ${CANCEL_CUTOFF_MINUTES} minutes before). Message the driver from the ride's tracking page instead.`;
  }
  return null;
}
