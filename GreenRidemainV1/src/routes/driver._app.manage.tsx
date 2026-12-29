import {PassengerManifest} from '@/components/driver/PassengerManifest';
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RideEditor } from "@/components/driver/RideEditor";
import { campusDateTime, rideRequest, rideStatusLabel, type DriverRide } from "@/lib/ride-api";
import { startRide, completeRide, cancelRide as apiCancelRide, verifyBoardingCode } from "@/lib/api/boarding";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Navigation, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/driver/_app/manage")({ component: ManageRides });

function ManageRides() {
  const [rides, setRides] = useState<DriverRide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<DriverRide | null>(null);
  const [cancel, setCancel] = useState<DriverRide | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // Boarding OTP Modal State
  const [boardingBookingId, setBoardingBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [otpError, setOtpError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await rideRequest<{ rides: DriverRide[] }>("/my");
      setRides(data.rides);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load rides.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setLoading(false);
      return;
    }
    void load();
  }, []);

  async function handleStartRide(rideId: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await startRide(rideId);
      setMessage("Ride started! Have a safe green journey.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start ride.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteRide(rideId: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await completeRide(rideId);
      setMessage("Ride completed successfully! Rewards issued.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to complete ride.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (!boardingBookingId || !otpInput.trim()) return;
    setBusy(true);
    setOtpError("");
    try {
      await verifyBoardingCode(boardingBookingId, otpInput.trim());
      setMessage("Passenger boarding verified successfully!");
      setBoardingBookingId(null);
      setOtpInput("");
      await load();
    } catch (e) {
      setOtpError(e instanceof Error ? e.message : "OTP verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelRide() {
    if (!cancel) return;
    setBusy(true);
    setError("");
    try {
      await apiCancelRide(cancel._id);
      setCancel(null);
      setMessage("Ride cancelled. Passengers notified.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to cancel ride.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionPage
      title="My rides"
      subtitle="View, execute, and manage your published rides."
      action={
        <Link to="/driver/offer">
          <Button>Offer a ride</Button>
        </Link>
      }
    >
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-destructive">
          {error}{" "}
          <Button variant="outline" size="sm" onClick={load}>
            Retry
          </Button>
        </p>
      )}
      {message && (
        <p role="status" className="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-emerald-600 font-medium">
          {message}
        </p>
      )}
      {editing ? (
        <RideEditor
          key={editing._id}
          ride={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setMessage("Ride updated.");
            void load();
          }}
        />
      ) : (
        <>
          <label className="mb-5 flex items-center gap-3 font-medium">
            Filter by status
            <select
              className="rounded-md border bg-background p-2"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {["all", "published", "active", "ongoing", "cancelled", "completed", "expired"].map(
                (s) => (
                  <option key={s} value={s}>
                    {s === "all" ? "All rides" : rideStatusLabel(s)}
                  </option>
                ),
              )}
            </select>
          </label>
          {loading ? (
            <p role="status">Loading your rides…</p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {rides
                .filter(
                  (r) =>
                    status === "all" ||
                    (status === "published"
                      ? ["upcoming", "scheduled"].includes(r.rideStatus)
                      : r.rideStatus === status),
                )
                .map((r) => {
                  const upcoming = ["upcoming", "scheduled"].includes(r.rideStatus);
                  const ongoing = ["ongoing", "active"].includes(r.rideStatus);
                  return (
                    <article key={r._id} className="space-y-4 rounded-3xl border bg-card p-6 shadow-sm overflow-hidden">
                      <div className="flex items-center justify-between">
                        <Badge>{rideStatusLabel(r.rideStatus)}</Badge>
                        <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 bg-emerald-500/10 font-bold text-xs">Free Campus Carpool</Badge>
                      </div>
                      <h2 className="font-semibold text-lg break-words">
                        {r.source.address} → {r.destination.address}
                      </h2>
                      <p className="text-sm text-muted-foreground">{campusDateTime(r.departureTime)}</p>
                      <p className="text-sm">
                        {Math.max(0, r.availableSeats - r.bookedSeats)} seats remaining ·{" "}
                        <strong>{r.bookedSeats} booked</strong>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {r.vehicleId
                          ? `${r.vehicleId.company} ${r.vehicleId.model}`
                          : "Vehicle unavailable"}
                      </p>

                      <PassengerManifest rideId={r._id}/>
                      <div className="flex flex-wrap gap-2 pt-2">
                        {upcoming && (
                          <Button disabled={busy} onClick={() => void handleStartRide(r._id)} className="flex items-center gap-1.5">
                            <Navigation className="h-4 w-4" /> Start Ride
                          </Button>
                        )}
                        {ongoing && (
                          <Button disabled={busy} className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5" onClick={() => void handleCompleteRide(r._id)}>
                            <CheckCircle2 className="h-4 w-4" /> Complete Ride
                          </Button>
                        )}
                        {upcoming && r.bookedSeats === 0 && (
                          <Button variant="outline" onClick={() => setEditing(r)}>
                            Edit
                          </Button>
                        )}
                        {(upcoming || ongoing) && (
                          <Button variant="destructive" onClick={() => setCancel(r)}>
                            Cancel ride
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              {!rides.length && <p className="text-muted-foreground">No rides yet. Publish your first ride to get started.</p>}
            </div>
          )}
        </>
      )}

      {/* Boarding Code Verification Modal */}
      <Dialog open={!!boardingBookingId} onOpenChange={(open) => !open && setBoardingBookingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify Passenger Boarding Code</DialogTitle>
            <DialogDescription>
              Enter the 6-digit numeric boarding code shown by the passenger to confirm physical boarding.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {otpError && <p className="text-sm text-destructive font-medium">{otpError}</p>}
            <Input
              placeholder="123456"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
              className="text-center text-2xl tracking-widest font-mono"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBoardingBookingId(null)}>Cancel</Button>
            <Button disabled={busy || otpInput.length !== 6} onClick={() => void handleVerifyOtp()}>
              {busy ? "Verifying..." : "Confirm Boarding"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Ride Alert Dialog */}
      <AlertDialog
        open={!!cancel}
        onOpenChange={(open) => {
          if (!open && !busy) setCancel(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this ride?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancel?.source.address} → {cancel?.destination.address}.
              {cancel && cancel.bookedSeats > 0 && (
                <span className="block mt-2 font-semibold text-destructive">
                  Warning: This ride has {cancel.bookedSeats} booked passenger(s). Cancelling will cancel their bookings and send in-app notifications.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep ride</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void handleCancelRide();
              }}
            >
              {busy ? "Cancelling…" : "Cancel ride"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SectionPage>
  );
}

