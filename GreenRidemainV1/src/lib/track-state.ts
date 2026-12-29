/**
 * What the student's tracking page says about one ride. Pure, so every case is unit-tested.
 * The booking decides first, then the request, then the ride.
 */
export type TrackState =
  | "loading"
  | "waiting"
  | "declined"
  | "expired"
  | "confirmed"
  | "ongoing"
  | "completed"
  | "not_boarded"
  | "cancelled"
  | "none";

export interface TrackInput {
  /** False until the first answers are in. */
  loaded: boolean;
  /** GET /rides/:id/location; only a student with a booking or an open request gets an answer. */
  tracking?: { status?: string; bookingStatus?: string; rideStatus?: string } | null;
  /** This ride's entry in GET /bookings/my. */
  booking?: {
    bookingStatus: string;
    /** "ride_expired" when the driver never started the ride. An older server does not send it. */
    cancellationReason?: string | null;
    otpVerified?: boolean;
    rideId?: { rideStatus?: string } | null;
  } | null;
  /** This ride's newest entry in GET /ride-requests/my. */
  request?: {
    requestStatus: string;
    effectiveStatus?: string;
    rideId?: { rideStatus?: string } | null;
  } | null;
}

const ENDED_BOOKING: Record<string, TrackState> = {
  completed: "completed",
  no_show: "not_boarded",
  cancelled: "cancelled",
};
const ENDED_RIDE = ["completed", "cancelled", "expired"];

/** The answers can differ in age. A ride never comes back once it has ended, so an ended one wins. */
export function rideStatusOf({ tracking, booking, request }: TrackInput): string | undefined {
  const known = [
    tracking?.rideStatus,
    booking?.rideId?.rideStatus,
    request?.rideId?.rideStatus,
  ].filter((s): s is string => Boolean(s));
  return known.find((s) => ENDED_RIDE.includes(s)) ?? known[0];
}

function bookingStatusOf({ tracking, booking }: TrackInput): string | undefined {
  const live = tracking?.bookingStatus;
  const listed = booking?.bookingStatus;
  if (live && live in ENDED_BOOKING) return live;
  // A cancelled or missed booking stays that way, whatever an older tracking answer says.
  // "completed" in the list is weaker: the server also shows it for unverified bookings.
  if (listed === "cancelled" || listed === "no_show") return listed;
  return live ?? listed;
}

export function trackState(input: TrackInput): TrackState {
  if (!input.loaded) return "loading";
  const { tracking, booking, request } = input;
  const bookingStatus = bookingStatusOf(input);
  const rideStatus = rideStatusOf(input);

  if (bookingStatus) {
    const ended = ENDED_BOOKING[bookingStatus];
    // The server cancels every seat of a ride that expired. Nobody cancelled this booking.
    const reason = booking?.cancellationReason;
    if (ended === "cancelled" && (reason ? reason === "ride_expired" : rideStatus === "expired"))
      return "expired";
    if (ended) return ended;
    if (rideStatus === "cancelled") return "cancelled";
    if (rideStatus === "expired") return "expired";
    if (rideStatus === "completed") return booking?.otpVerified ? "completed" : "not_boarded";
    return bookingStatus === "ongoing" || booking?.otpVerified ? "ongoing" : "confirmed";
  }

  // Only a student with a booking gets a tracking answer that is not "awaiting_driver".
  const hasBooking = Boolean(tracking && tracking.status !== "awaiting_driver");
  if (request && !hasBooking) {
    const status = request.effectiveStatus || request.requestStatus;
    if (status === "rejected") return "declined";
    if (status === "cancelled") return "cancelled";
    if (status === "expired") return "expired";
    if (status === "pending" || status === "broadcasting") {
      if (rideStatus === "cancelled") return "cancelled";
      return rideStatus && ENDED_RIDE.includes(rideStatus) ? "expired" : "waiting";
    }
  }
  if (!request && !tracking) return "none";
  if (tracking?.status === "awaiting_driver" && !request) return "waiting";

  // The seat was given, but the booking itself is not known (yet).
  if (rideStatus === "cancelled") return "cancelled";
  if (rideStatus === "expired") return "expired";
  if (rideStatus === "completed") return "completed";
  return "confirmed";
}

/** The ride can still happen for this student: live map, calls and refreshing make sense. */
export const isLive = (state: TrackState) =>
  state === "waiting" || state === "confirmed" || state === "ongoing";

/** Nothing more will happen, so the page stops asking for live positions. */
export const isEnded = (state: TrackState) =>
  state === "declined" ||
  state === "expired" ||
  state === "completed" ||
  state === "not_boarded" ||
  state === "cancelled";

/** Points and the rating are only for a student known to have been on board. */
export function rodeAlong(input: TrackInput): boolean {
  return trackState(input) === "completed" && Boolean(bookingStatusOf(input));
}

// Same limits as generateBoardingOTP and verifyBoardingOTP on the server.
const BOARDABLE_RIDE = [
  "scheduled",
  "upcoming",
  "driver_en_route",
  "driver_arrived",
  "ongoing",
  "active",
];
const BOARDING_WINDOW_MS = 120 * 60 * 1000;

/** True while the driver can still check this student in with the boarding PIN. */
export function canBoard(
  state: TrackState,
  rideStatus: string | undefined,
  departureTime: string | undefined,
  now: number,
): boolean {
  if (state !== "confirmed") return false;
  if (rideStatus && !BOARDABLE_RIDE.includes(rideStatus)) return false;
  return !departureTime || now < new Date(departureTime).getTime() + BOARDING_WINDOW_MS;
}

/** The boarding PIN as the server sent it. */
export interface BoardingPin {
  otp: string;
  expiresAt: string;
}

/** By this phone's clock, which can be wrong. Only the server knows for certain. */
export const pinRanOut = (pin: BoardingPin, now: number) =>
  !(new Date(pin.expiresAt).getTime() > now);

/** The copy kept on this phone, or null when it has run out or does not say until when it is valid. */
export function savedPin(raw: string | null, now: number): BoardingPin | null {
  try {
    const pin = JSON.parse(raw ?? "null") as BoardingPin | null;
    return pin?.otp && !pinRanOut(pin, now) ? pin : null;
  } catch {
    return null;
  }
}

/**
 * When a driver position reached the server. Live and polled positions both carry the server's own
 * time, so they can be compared; without it, the age counted back from now has to do.
 */
export function positionTime(
  updatedAt: string | undefined,
  secondsAgo: number | undefined,
  now: number,
): number {
  return Date.parse(updatedAt ?? "") || now - (secondsAgo ?? 0) * 1000;
}

export interface CopyContext {
  driverName?: string;
  hasBooking?: boolean;
  rideStatus?: string;
  rodeAlong?: boolean;
}

/** Headline and sentence for each state, used by the map header and the status card. */
export function stateCopy(state: TrackState, ctx: CopyContext): { title: string; text: string } {
  const driver = ctx.driverName || "the driver";
  const Driver = ctx.driverName || "The driver";
  switch (state) {
    case "loading":
      return { title: "Loading your ride", text: "One moment, please." };
    case "waiting":
      return { title: `Waiting for ${driver}`, text: "Your request has not been answered yet." };
    case "confirmed":
      return {
        title: "Your seat is confirmed",
        text: "The driver hasn't shared a live location yet.",
      };
    case "ongoing":
      return {
        title: "You are on board",
        text: "The driver hasn't shared a live location yet.",
      };
    case "declined":
      return {
        title: "Your request was declined",
        text: `${Driver} could not take you on this ride. No seat was booked.`,
      };
    case "expired":
      return ctx.hasBooking
        ? { title: "This ride has expired", text: "The driver did not start it in time." }
        : {
            title: "Your request expired",
            text: `${Driver} did not answer in time. No seat was booked.`,
          };
    case "cancelled":
      if (ctx.rideStatus === "cancelled")
        return { title: "This ride was cancelled", text: "This ride is not going ahead." };
      return ctx.hasBooking
        ? { title: "Your booking was cancelled", text: "You no longer have a seat on this ride." }
        : { title: "Your request was cancelled", text: "No seat was booked for you on this ride." };
    case "not_boarded":
      return {
        title: "This ride is over",
        text: "You were not marked on board with your boarding code, so no points were given for this ride.",
      };
    case "completed":
      return ctx.rodeAlong
        ? { title: "Ride completed", text: "Thanks for riding green." }
        : { title: "This ride is over", text: "The driver has finished this ride." };
    case "none":
      return {
        title: "No ride to track here",
        text: "You have no seat and no open request on this ride.",
      };
  }
}
