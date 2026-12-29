import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { apiRequest, ApiRequestError, campusDateTime, type PassengerRide } from "@/lib/ride-api";
import { BOOKING_STATE_LABEL, bookingCardState, cancelBlockedReason } from "@/lib/booking-state";
import { needsRideFirst, requestCard } from "@/lib/request-card";
import { useRidesUpdated } from "@/lib/ride-events";
import { getBoardingCredential, cancelBooking, submitRideRating } from "@/lib/api/boarding";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PassengerIdBadge } from "@/components/ride/PassengerIdBadge";
import { toast } from "sonner";
import { Radio, Compass, Car, CheckCircle2, KeyRound, Copy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";

interface RequestView {
  _id: string;
  /** Missing on a broadcast (all nearby drivers were asked) until a driver accepts it. */
  rideId?: PassengerRide | null;
  pickupPoint?: { address?: string };
  dropPoint?: { address?: string };
  departureTime?: string;
  expiresAt?: string;
  passengerId: { fullName: string; studentVerification?: { status?: string } };
  seatsRequested: number;
  requestStatus: string;
  effectiveStatus: string;
  requestTime: string;
}

interface BookingView {
  _id: string;
  rideId: PassengerRide | null;
  driverId: { fullName: string };
  seatsBooked: number;
  bookingStatus: string;
  otpVerified?: boolean;
  rated?: boolean;
}

interface Page<T> {
  total: number;
  pages: number;
  page: number;
  requests?: T[];
  bookings?: T[];
}

interface Notice {
  _id: string;
  title: string;
  message: string;
}

export function BookingWorkspace({ driver = false }: { driver?: boolean }) {
  const [requests, setRequests] = useState<RequestView[]>([]);
  const [bookings, setBookings] = useState<BookingView[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingPages, setBookingPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);
  // The broadcast this driver could not accept yet, with the server's reason (shown on its card).
  const [rideNeeded, setRideNeeded] = useState<{ id: string; message: string } | null>(null);
  const lastLoad = useRef(0);
  const listHidden = useRef(false);
  const loadError = useRef("");

  // Boarding OTP Modal
  const [otpBookingId, setOtpBookingId] = useState<string | null>(null);
  const [currentOtp, setCurrentOtp] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [cachedOtps, setCachedOtps] = useState<Record<string, string>>({});

  // Cancellation Modal
  const [cancelBookingTarget, setCancelBookingTarget] = useState<BookingView | null>(null);
  // Shown inside the cancel dialog (the page banner is out of sight while the dialog is open).
  const [cancelError, setCancelError] = useState("");

  // Rating Modal
  const [rateBookingTarget, setRateBookingTarget] = useState<BookingView | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  // Shown inside the rating dialog, for the same reason as cancelError.
  const [ratingError, setRatingError] = useState("");

  /** quiet: the list, the page and open dialogs stay as they are until the new answer is there. */
  async function load(quiet: boolean) {
    const id = ++lastLoad.current;
    if (!quiet) {
      listHidden.current = true;
      setLoading(true);
      setError("");
    }
    try {
      const [r, b, n] = await Promise.all([
        apiRequest<Page<RequestView>>(`/ride-requests/${driver ? "incoming" : "my"}?page=${page}`),
        driver
          ? Promise.resolve(null)
          : apiRequest<Page<BookingView>>(`/bookings/my?page=${bookingPage}`),
        apiRequest<{ notifications: Notice[] }>("/ride-requests/notifications/my"),
      ]);
      // A newer load has started: its answer counts, not this one.
      if (id !== lastLoad.current) return;
      setRequests(r.requests || []);
      setPages(r.pages);
      // The last request of the last page can leave the list (a rejected broadcast does).
      if (page > Math.max(1, r.pages)) setPage(Math.max(1, r.pages));
      setBookings(b?.bookings || []);
      setBookingPages(b?.pages || 0);
      setNotices(n.notifications);
      setError((shown) => (shown === loadError.current ? "" : shown));
    } catch (e) {
      // A quiet refresh that fails leaves the list as it was.
      if (id === lastLoad.current && listHidden.current) {
        loadError.current = e instanceof Error ? e.message : "Unable to load requests.";
        setError(loadError.current);
      }
    } finally {
      if (id === lastLoad.current) {
        listHidden.current = false;
        setLoading(false);
      }
    }
  }

  // For the effects below, which must load the page that is open at that moment.
  const latestLoad = useRef(load);
  useEffect(() => {
    latestLoad.current = load;
  });

  useEffect(() => {
    void latestLoad.current(false);
  }, [driver, page, bookingPage, refresh]);

  useRidesUpdated(() => void load(true));

  // Nobody sends a message when an open broadcast runs out of time, so look again at that moment.
  useEffect(() => {
    const waits = requests
      .filter((r) => r.effectiveStatus === "broadcasting" && r.expiresAt)
      .map((r) => new Date(r.expiresAt!).getTime() - Date.now())
      .filter((ms) => ms > 0);
    if (!waits.length) return;
    const timer = setTimeout(() => void latestLoad.current(true), Math.min(...waits) + 1000);
    return () => clearTimeout(timer);
  }, [requests]);

  async function act(r: RequestView, action: string) {
    const id = r._id;
    setBusy(id);
    setError("");
    setMessage("");
    setRideNeeded(null);
    try {
      await apiRequest(`/ride-requests/${id}/${action}`, "PATCH");
      setMessage(
        action === "accept"
          ? "Booking confirmed. Seats have been allocated."
          : action === "reject"
            ? r.rideId
              ? "Request rejected. No seats were allocated."
              : "Request removed from your list."
            : "Pending request cancelled.",
      );
      setRefresh((n) => n + 1);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unable to update request.";
      const status = e instanceof ApiRequestError ? e.status : undefined;
      if (action === "accept" && needsRideFirst(status, msg)) {
        setRideNeeded({ id, message: msg });
        return;
      }
      setError(msg);
      if (!r.rideId) {
        // Usually expired or taken by another driver: say so where it is seen, and update the list.
        toast.error(msg);
        void load(true);
      }
    } finally {
      setBusy("");
    }
  }

  async function handleShowOtp(bookingId: string, force = false) {
    setOtpBookingId(bookingId);
    setOtpLoading(true);
    setOtpError("");
    setError("");
    try {
      const data = await getBoardingCredential(bookingId, force);
      setCurrentOtp(data.otp);
      setOtpExpiresAt(data.expiresAt);
      setCachedOtps((prev) => ({ ...prev, [bookingId]: data.otp }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unable to retrieve boarding code.";
      setOtpError(msg);
      // Keep modal open so the user sees clear feedback and can retry!
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleCancelPassengerBooking() {
    if (!cancelBookingTarget) return;
    const bookingId = cancelBookingTarget._id;
    setBusy(bookingId);
    setError("");
    setCancelError("");
    try {
      await cancelBooking(bookingId);
      // Show the result at once (the list is also re-fetched below).
      setBookings((list) =>
        list.map((x) => (x._id === bookingId ? { ...x, bookingStatus: "cancelled" } : x)),
      );
      setCancelBookingTarget(null);
      setMessage("Booking cancelled. Your seat was released and the driver was told.");
      toast.success("Booking cancelled");
      setRefresh((n) => n + 1);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unable to cancel booking.";
      setCancelError(msg);
      toast.error(msg);
    } finally {
      setBusy("");
    }
  }

  function openRating(b: BookingView) {
    setRatingStars(5);
    setRatingComment("");
    setRatingError("");
    setRateBookingTarget(b);
  }

  async function handleRatingSubmit() {
    if (!rateBookingTarget) return;
    setBusy(rateBookingTarget._id);
    setRatingError("");
    try {
      await submitRideRating(rateBookingTarget._id, ratingStars, ratingComment);
      setMessage("Thank you! Your driver rating was submitted.");
      setRatingSubmitted(true);
      setTimeout(() => {
        setRateBookingTarget(null);
        setRatingSubmitted(false);
      }, 1500);
      setRefresh((n) => n + 1);
    } catch (e) {
      setRatingError(e instanceof Error ? e.message : "Your rating was not saved.");
    } finally {
      setBusy("");
    }
  }

  const pager = (current: number, total: number, set: (p: number) => void) => (
    <div className="my-4 flex items-center gap-3">
      <Button
        variant="outline"
        disabled={loading || !!busy || current <= 1}
        onClick={() => set(current - 1)}
      >
        Previous
      </Button>
      <span>
        Page {current} of {Math.max(1, total)}
      </span>
      <Button
        variant="outline"
        disabled={loading || !!busy || current >= total}
        onClick={() => set(current + 1)}
      >
        Next
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      <Button
        variant="outline"
        disabled={loading || !!busy}
        onClick={() => setRefresh((n) => n + 1)}
      >
        Refresh status
      </Button>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-destructive"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-emerald-600 font-medium"
        >
          {message}
        </p>
      )}
      {loading ? (
        <p role="status">Loading requests…</p>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="font-semibold text-lg">
              {driver ? "Incoming requests" : "My requests"}
            </h2>
            {!requests.length && <p className="text-muted-foreground">No requests yet.</p>}
            {requests.map((r) => {
              const card = requestCard(r, driver);
              const isRideCompleted =
                r.effectiveStatus === "completed" || r.rideId?.rideStatus === "completed";
              const isRideCancelled =
                r.effectiveStatus === "cancelled" || r.rideId?.rideStatus === "cancelled";
              const canTrack =
                r.effectiveStatus === "accepted" &&
                !driver &&
                r.rideId &&
                !isRideCompleted &&
                !isRideCancelled;

              return (
                <article className="space-y-3 rounded-3xl border bg-card p-5 shadow-sm" key={r._id}>
                  <Badge variant={isRideCompleted ? "secondary" : "default"}>
                    {isRideCompleted ? "completed" : card.label}
                  </Badge>
                  <h3 className="font-semibold text-base">{card.title}</h3>
                  <p className="text-sm">
                    {driver ? r.passengerId?.fullName : r.rideId?.driverId?.fullName}
                    {driver && (
                      <PassengerIdBadge status={r.passengerId?.studentVerification?.status} />
                    )}{" "}
                    {(driver || r.rideId) && "· "}
                    {r.seatsRequested} seat(s)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Requested {campusDateTime(r.requestTime)} IST
                  </p>
                  {r.rideId && (
                    <p className="text-xs text-muted-foreground">
                      Departure {campusDateTime(r.rideId.departureTime)} IST
                    </p>
                  )}
                  {card.wantedTime && (
                    <p className="text-xs text-muted-foreground">
                      Wants to travel {campusDateTime(card.wantedTime)} IST
                    </p>
                  )}
                  {card.buttons !== "none" && (
                    <div className="flex gap-3 pt-2">
                      {card.buttons === "accept_reject" ? (
                        <>
                          <Button
                            disabled={!!busy || card.acceptBlocked}
                            onClick={() => void act(r, "accept")}
                          >
                            {busy === r._id ? "Processing…" : "Accept"}
                          </Button>
                          <Button
                            variant="outline"
                            disabled={!!busy}
                            onClick={() => void act(r, "reject")}
                          >
                            Reject
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          disabled={!!busy}
                          onClick={() => void act(r, "cancel")}
                        >
                          {r.rideId ? "Cancel pending request" : "Cancel request"}
                        </Button>
                      )}
                    </div>
                  )}
                  {rideNeeded?.id === r._id && card.buttons === "accept_reject" && (
                    <div
                      role="alert"
                      className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm"
                    >
                      <p>{rideNeeded.message}</p>
                      <Link to="/driver/offer" className="inline-block">
                        <Button size="sm">Publish a ride</Button>
                      </Link>
                    </div>
                  )}
                  {driver &&
                    r.effectiveStatus === "accepted" &&
                    r.rideId &&
                    !isRideCompleted &&
                    !isRideCancelled && (
                      <div className="pt-2">
                        {/* Straight from an accepted request to the ride: boarding codes, start, complete. */}
                        <Link to="/driver/today" search={{ ride: r.rideId._id }}>
                          <Button className="flex items-center gap-1.5">
                            <Radio className="h-4 w-4" /> Open this ride (boarding, start)
                          </Button>
                        </Link>
                      </div>
                    )}
                  {canTrack && (
                    <div className="pt-2">
                      <Link to="/student/track/$id" params={{ id: r.rideId!._id }}>
                        <Button className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm">
                          <Radio className="h-4 w-4 animate-pulse" /> Live Tracking
                        </Button>
                      </Link>
                    </div>
                  )}
                  {isRideCompleted && !driver && (
                    <div className="pt-2 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-3 py-2 rounded-xl border border-emerald-500/20">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> Trip Completed
                      · Archived in Past Rides
                    </div>
                  )}
                  {r.effectiveStatus === "rejected" && !driver && (
                    <Link to="/student/find" className="text-primary underline text-sm font-medium">
                      Find another ride
                    </Link>
                  )}
                </article>
              );
            })}
            {pages > 1 && pager(page, pages, setPage)}
          </section>
          {!driver && (
            <section className="space-y-4">
              <h2 className="font-semibold text-lg">My confirmed bookings</h2>
              {!bookings.length && (
                <div className="rounded-3xl border border-border/70 bg-card p-6 text-center space-y-3">
                  <div className="h-10 w-10 mx-auto rounded-full bg-secondary flex items-center justify-center text-muted-foreground">
                    <Compass className="h-5 w-5 text-primary" />
                  </div>
                  <div className="font-bold text-sm">No confirmed bookings yet</div>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    When you search and book a ride, your confirmed trips, boarding codes, and live
                    tracking will appear here.
                  </p>
                  <Link to="/student/find">
                    <Button
                      size="sm"
                      className="rounded-2xl bg-brand-gradient text-brand-foreground font-semibold text-xs mt-1 shadow-glow"
                    >
                      Find a Ride Now
                    </Button>
                  </Link>
                </div>
              )}
              {bookings.map((b) => {
                // The booking's own status decides first (a cancelled booking on a scheduled ride
                // is cancelled; a no-show on a completed ride is a no-show).
                const state = bookingCardState(b.bookingStatus, b.rideId?.rideStatus);
                const isCompleted = state === "completed";
                const isOngoing = state === "ongoing";
                const isConfirmed = state === "confirmed";
                const boardingCode = cachedOtps[b._id];

                return (
                  <article
                    key={b._id}
                    className="space-y-3 rounded-3xl border bg-card p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <Badge
                        variant={
                          state === "cancelled" || state === "no_show"
                            ? "outline"
                            : isCompleted
                              ? "secondary"
                              : "default"
                        }
                      >
                        {BOOKING_STATE_LABEL[state]}
                      </Badge>
                      {isCompleted && (
                        <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-full">
                          Green Points added for this ride (see Community)
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-base">
                      {b.rideId
                        ? `${b.rideId.source.address} → ${b.rideId.destination.address}`
                        : "Ride unavailable"}
                    </p>
                    <p className="text-sm">
                      Driver: {b.driverId?.fullName} · {b.seatsBooked} seat(s) confirmed
                    </p>
                    {b.rideId && (
                      <p className="text-xs text-muted-foreground">
                        {campusDateTime(b.rideId.departureTime)} IST
                      </p>
                    )}

                    {/* Prominent Boarding Pass Banner if confirmed */}
                    {isConfirmed && boardingCode && (
                      <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
                        <div>
                          <span className="text-[10px] uppercase font-black tracking-widest text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <KeyRound className="h-3.5 w-3.5" /> Boarding Pass OTP
                          </span>
                          <p className="text-xs text-muted-foreground">
                            Show code to Captain {b.driverId?.fullName} to board
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-mono font-black tracking-widest text-emerald-600 dark:text-emerald-400">
                            {boardingCode}
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-emerald-600"
                            onClick={() => {
                              navigator.clipboard?.writeText(boardingCode);
                              toast.success("Boarding code copied!");
                            }}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {state === "cancelled" && (
                        <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                          <span>This booking is cancelled. Nothing more to do.</span>
                          <Link to="/student/find">
                            <Button variant="outline" size="sm">
                              Find another ride
                            </Button>
                          </Link>
                        </div>
                      )}
                      {state === "no_show" && (
                        <p className="text-sm text-muted-foreground">
                          You were not verified on board with the boarding code, so no points were
                          given for this ride.
                        </p>
                      )}
                      {isConfirmed && (
                        <>
                          <Button
                            className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
                            onClick={() => void handleShowOtp(b._id)}
                          >
                            <KeyRound className="h-4 w-4" />{" "}
                            {boardingCode ? "Boarding Pass" : "Show Boarding Code"}
                          </Button>
                          {b.rideId && (
                            <Link to="/student/track/$id" params={{ id: b.rideId._id }}>
                              <Button className="bg-brand-gradient text-brand-foreground flex items-center gap-1.5 shadow-glow">
                                <Radio className="h-4 w-4 animate-pulse" /> Live Tracking
                              </Button>
                            </Link>
                          )}
                          <Button
                            variant="destructive"
                            onClick={() => {
                              setCancelError("");
                              setCancelBookingTarget(b);
                            }}
                          >
                            Cancel Booking
                          </Button>
                        </>
                      )}
                      {isOngoing && (
                        <>
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 rounded-lg flex items-center gap-1.5 border border-emerald-500/20">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />{" "}
                            Passenger Boarded · Ride is ongoing
                          </span>
                          {b.rideId && (
                            <Link to="/student/track/$id" params={{ id: b.rideId._id }}>
                              <Button className="bg-brand-gradient text-brand-foreground flex items-center gap-1.5 shadow-glow">
                                <Radio className="h-4 w-4 animate-pulse" /> Live Tracking
                              </Button>
                            </Link>
                          )}
                        </>
                      )}
                      {isCompleted && (
                        <div className="flex items-center gap-3 w-full justify-between pt-1">
                          <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> Completed
                            Ride · Trip Archived
                          </div>
                          {b.rated ? (
                            <span className="text-xs text-muted-foreground">
                              You rated this driver
                            </span>
                          ) : (
                            <Button variant="outline" size="sm" onClick={() => openRating(b)}>
                              Rate Driver ⭐
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              {bookingPages > 1 && pager(bookingPage, bookingPages, setBookingPage)}
            </section>
          )}
          <section className="space-y-3">
            <h2 className="font-semibold text-lg">Recent ride notifications</h2>
            {!notices.length && (
              <p className="text-muted-foreground text-sm">No recent notifications.</p>
            )}
            {notices.map((n) => (
              <div key={n._id} className="rounded-xl border p-3 bg-muted/30">
                <p className="font-medium text-sm">{n.title}</p>
                <p className="text-xs text-muted-foreground">{n.message}</p>
              </div>
            ))}
          </section>
        </>
      )}

      {/* Passenger Boarding OTP Modal */}
      <Dialog open={!!otpBookingId} onOpenChange={(open) => !open && setOtpBookingId(null)}>
        <DialogContent className="text-center">
          <DialogHeader>
            <DialogTitle>Your Boarding Code</DialogTitle>
            <DialogDescription>
              Show this 6-digit boarding code to your driver when boarding the vehicle.
            </DialogDescription>
          </DialogHeader>
          <div className="py-6 space-y-4">
            {otpLoading ? (
              <p className="text-muted-foreground animate-pulse">Retrieving boarding code…</p>
            ) : otpError ? (
              <div className="p-4 rounded-2xl bg-destructive/10 border border-destructive/20 space-y-3">
                <p className="text-sm font-semibold text-destructive">{otpError}</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => otpBookingId && void handleShowOtp(otpBookingId, true)}
                  className="text-xs"
                >
                  Retry Code Retrieval
                </Button>
              </div>
            ) : (
              <>
                <div className="mx-auto w-fit rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/30 px-8 py-4">
                  <span className="text-4xl font-mono font-bold tracking-widest text-emerald-600">
                    {currentOtp || "******"}
                  </span>
                </div>
                {currentOtp && (
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(currentOtp);
                        toast.success("Boarding code copied to clipboard!");
                      }}
                      className="text-xs gap-1.5 mx-auto"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy Code
                    </Button>
                  </div>
                )}
                {otpExpiresAt && (
                  <p className="text-xs text-muted-foreground">
                    Code expires at: {new Date(otpExpiresAt).toLocaleTimeString()}
                  </p>
                )}
                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => otpBookingId && void handleShowOtp(otpBookingId, true)}
                    className="text-xs text-muted-foreground underline"
                  >
                    Regenerate Code
                  </Button>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={() => setOtpBookingId(null)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Booking Alert Dialog */}
      <AlertDialog
        open={!!cancelBookingTarget}
        onOpenChange={(open) => {
          if (!open) {
            setCancelBookingTarget(null);
            setCancelError("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel confirmed booking?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel your booking for{" "}
              {cancelBookingTarget?.rideId?.source?.address} →{" "}
              {cancelBookingTarget?.rideId?.destination?.address}? Your seat will be returned to
              available capacity. (Must be at least 15 min before departure).
            </AlertDialogDescription>
          </AlertDialogHeader>
          {(() => {
            const blocked = cancelBlockedReason(cancelBookingTarget?.rideId?.departureTime);
            const text = cancelError || blocked;
            return text ? (
              <p
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                {text}
              </p>
            ) : null;
          })()}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!busy}>Keep booking</AlertDialogCancel>
            <AlertDialogAction
              disabled={!!busy || !!cancelBlockedReason(cancelBookingTarget?.rideId?.departureTime)}
              onClick={(e) => {
                e.preventDefault();
                void handleCancelPassengerBooking();
              }}
            >
              {busy ? "Cancelling…" : "Confirm Cancel"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Rate Driver Dialog */}
      <Dialog
        open={!!rateBookingTarget}
        onOpenChange={(open) => !open && setRateBookingTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rate your driver</DialogTitle>
            <DialogDescription>
              How was your ride with {rateBookingTarget?.driverId?.fullName}?
            </DialogDescription>
          </DialogHeader>
          {ratingSubmitted ? (
            <p className="py-4 text-center font-medium text-emerald-600 flex items-center justify-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Thank you for your feedback!
            </p>
          ) : (
            <div className="space-y-4 py-2">
              <div className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingStars(star)}
                    aria-label={`${star} star`}
                    aria-pressed={star === ratingStars}
                    className={`text-3xl transition-transform hover:scale-110 ${star <= ratingStars ? "text-amber-400" : "text-gray-300"}`}
                  >
                    ★
                  </button>
                ))}
              </div>
              <Textarea
                placeholder="Optional feedback about safety, comfort, or eco-driving..."
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                maxLength={500}
              />
              {ratingError && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {ratingError}
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRateBookingTarget(null)}>
              Close
            </Button>
            {!ratingSubmitted && (
              <Button disabled={!!busy} onClick={() => void handleRatingSubmit()}>
                {busy ? "Submitting..." : "Submit Rating"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
