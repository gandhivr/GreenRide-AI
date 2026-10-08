import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { apiRequest, campusDateTime, type PassengerRide } from "@/lib/ride-api";
import { getBoardingCredential, cancelBooking, submitRideRating } from "@/lib/api/boarding";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Radio, Compass, Car } from "lucide-react";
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
  rideId: PassengerRide | null;
  passengerId: { fullName: string };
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

  // Boarding OTP Modal
  const [otpBookingId, setOtpBookingId] = useState<string | null>(null);
  const [currentOtp, setCurrentOtp] = useState<string | null>(null);
  const [otpExpiresAt, setOtpExpiresAt] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  // Cancellation Modal
  const [cancelBookingTarget, setCancelBookingTarget] = useState<BookingView | null>(null);

  // Rating Modal
  const [rateBookingTarget, setRateBookingTarget] = useState<BookingView | null>(null);
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    Promise.all([
      apiRequest<Page<RequestView>>(`/ride-requests/${driver ? "incoming" : "my"}?page=${page}`),
      driver
        ? Promise.resolve(null)
        : apiRequest<Page<BookingView>>(`/bookings/my?page=${bookingPage}`),
      apiRequest<{ notifications: Notice[] }>("/ride-requests/notifications/my"),
    ])
      .then(([r, b, n]) => {
        if (live) {
          setRequests(r.requests || []);
          setPages(r.pages);
          setBookings(b?.bookings || []);
          setBookingPages(b?.pages || 0);
          setNotices(n.notifications);
        }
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
  }, [driver, page, bookingPage, refresh]);

  async function act(id: string, action: string) {
    setBusy(id);
    setError("");
    try {
      await apiRequest(`/ride-requests/${id}/${action}`, "PATCH");
      setMessage(
        action === "accept"
          ? "Booking confirmed. Seats have been allocated."
          : action === "reject"
            ? "Request rejected. No seats were allocated."
            : "Pending request cancelled.",
      );
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update request.");
    } finally {
      setBusy("");
    }
  }

  async function handleShowOtp(bookingId: string) {
    setOtpBookingId(bookingId);
    setOtpLoading(true);
    setError("");
    try {
      const data = await getBoardingCredential(bookingId);
      setCurrentOtp(data.otp);
      setOtpExpiresAt(data.expiresAt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to generate boarding code.");
      setOtpBookingId(null);
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleCancelPassengerBooking() {
    if (!cancelBookingTarget) return;
    setBusy(cancelBookingTarget._id);
    setError("");
    try {
      await cancelBooking(cancelBookingTarget._id);
      setMessage("Booking cancelled. Seat restored.");
      setCancelBookingTarget(null);
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to cancel booking.");
    } finally {
      setBusy("");
    }
  }

  async function handleRatingSubmit() {
    if (!rateBookingTarget) return;
    setBusy(rateBookingTarget._id);
    setError("");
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
      setError(e instanceof Error ? e.message : "Rating submission failed.");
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
        <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-emerald-600 font-medium">
          {message}
        </p>
      )}
      {loading ? (
        <p role="status">Loading requests…</p>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="font-semibold text-lg">{driver ? "Incoming requests" : "My requests"}</h2>
            {!requests.length && <p className="text-muted-foreground">No requests yet.</p>}
            {requests.map((r) => (
              <article className="space-y-3 rounded-3xl border bg-card p-5 shadow-sm" key={r._id}>
                <Badge>{r.effectiveStatus}</Badge>
                <h3 className="font-semibold text-base">
                  {r.rideId
                    ? `${r.rideId.source.address} → ${r.rideId.destination.address}`
                    : "Ride unavailable"}
                </h3>
                <p className="text-sm">
                  {driver ? r.passengerId?.fullName : r.rideId?.driverId?.fullName} ·{" "}
                  {r.seatsRequested} seat(s)
                </p>
                <p className="text-xs text-muted-foreground">Requested {campusDateTime(r.requestTime)} IST</p>
                {r.rideId && <p className="text-xs text-muted-foreground">Departure {campusDateTime(r.rideId.departureTime)} IST</p>}
                {r.effectiveStatus === "pending" && (
                  <div className="flex gap-3 pt-2">
                    {driver ? (
                      <>
                        <Button
                          disabled={
                            !!busy ||
                            !r.rideId ||
                            r.rideId.availableSeats - r.rideId.bookedSeats < r.seatsRequested
                          }
                          onClick={() => void act(r._id, "accept")}
                        >
                          {busy === r._id ? "Processing…" : "Accept"}
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!!busy}
                          onClick={() => void act(r._id, "reject")}
                        >
                          Reject
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        disabled={!!busy}
                        onClick={() => void act(r._id, "cancel")}
                      >
                        Cancel pending request
                      </Button>
                    )}
                  </div>
                )}
                {r.effectiveStatus === "accepted" && !driver && r.rideId && (
                  <div className="pt-2">
                    <Link to="/student/track/$id" params={{ id: r.rideId._id }}>
                      <Button className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm">
                        <Radio className="h-4 w-4 animate-pulse" /> Live Tracking 🛰️
                      </Button>
                    </Link>
                  </div>
                )}
                {r.effectiveStatus === "rejected" && !driver && (
                  <Link to="/student/find" className="text-primary underline text-sm font-medium">
                    Find another ride
                  </Link>
                )}
              </article>
            ))}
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
                    When you search and book a ride, your confirmed trips, boarding codes, and live tracking will appear here.
                  </p>
                  <Link to="/student/find">
                    <Button size="sm" className="rounded-2xl bg-brand-gradient text-brand-foreground font-semibold text-xs mt-1 shadow-glow">
                      Find a Ride Now
                    </Button>
                  </Link>
                </div>
              )}
              {bookings.map((b) => {
                const isConfirmed = b.bookingStatus === "confirmed";
                const isCompleted = b.bookingStatus === "completed";
                const isOngoing = b.bookingStatus === "ongoing";
                return (
                  <article key={b._id} className="space-y-3 rounded-3xl border bg-card p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <Badge>{b.bookingStatus}</Badge>
                      {isCompleted && (
                        <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-full">
                          +20 Green Points · Estimated ~1.2 kg CO₂ saved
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
                    {b.rideId && <p className="text-xs text-muted-foreground">{campusDateTime(b.rideId.departureTime)} IST</p>}

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {isConfirmed && (
                        <>
                          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => void handleShowOtp(b._id)}>
                            Boarding Code 🔑
                          </Button>
                          {b.rideId && (
                            <Link to="/student/track/$id" params={{ id: b.rideId._id }}>
                              <Button className="bg-brand-gradient text-brand-foreground flex items-center gap-1.5 shadow-glow">
                                <Radio className="h-4 w-4 animate-pulse" /> Live Tracking 🛰️
                              </Button>
                            </Link>
                          )}
                          <Button variant="destructive" onClick={() => setCancelBookingTarget(b)}>
                            Cancel Booking
                          </Button>
                        </>
                      )}
                      {isOngoing && (
                        <>
                          <span className="text-xs font-medium text-emerald-600 bg-emerald-50 p-2 rounded-lg">
                            Passenger Boarded ✅ Ride is ongoing.
                          </span>
                          {b.rideId && (
                            <Link to="/student/track/$id" params={{ id: b.rideId._id }}>
                              <Button className="bg-brand-gradient text-brand-foreground flex items-center gap-1.5 shadow-glow">
                                <Radio className="h-4 w-4 animate-pulse" /> Live Tracking 🛰️
                              </Button>
                            </Link>
                          )}
                        </>
                      )}
                      {isCompleted && (
                        <Button variant="outline" onClick={() => setRateBookingTarget(b)}>
                          Rate Driver ⭐
                        </Button>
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
            {!notices.length && <p className="text-muted-foreground text-sm">No recent notifications.</p>}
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
              <p className="text-muted-foreground animate-pulse">Generating boarding code…</p>
            ) : (
              <>
                <div className="mx-auto w-fit rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/30 px-8 py-4">
                  <span className="text-4xl font-mono font-bold tracking-widest text-emerald-600">
                    {currentOtp || "******"}
                  </span>
                </div>
                {otpExpiresAt && (
                  <p className="text-xs text-muted-foreground">
                    Code expires at: {new Date(otpExpiresAt).toLocaleTimeString()}
                  </p>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => otpBookingId && void handleShowOtp(otpBookingId)}
                  className="text-xs text-muted-foreground underline"
                >
                  Regenerate Code
                </Button>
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
      <AlertDialog open={!!cancelBookingTarget} onOpenChange={(open) => !open && setCancelBookingTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel confirmed booking?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel your booking for{" "}
              {cancelBookingTarget?.rideId?.source?.address} → {cancelBookingTarget?.rideId?.destination?.address}?
              Your seat will be returned to available capacity. (Must be at least 15 min before departure).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!busy}>Keep booking</AlertDialogCancel>
            <AlertDialogAction
              disabled={!!busy}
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
      <Dialog open={!!rateBookingTarget} onOpenChange={(open) => !open && setRateBookingTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rate your driver</DialogTitle>
            <DialogDescription>
              How was your ride with {rateBookingTarget?.driverId?.fullName}?
            </DialogDescription>
          </DialogHeader>
          {ratingSubmitted ? (
            <p className="py-4 text-center font-medium text-emerald-600">Thank you for rating! ✅</p>
          ) : (
            <div className="space-y-4 py-2">
              <div className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingStars(star)}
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
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRateBookingTarget(null)}>Close</Button>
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

