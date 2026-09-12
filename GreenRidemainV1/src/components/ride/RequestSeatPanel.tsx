import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { apiRequest, type PassengerRide } from "@/lib/ride-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
export function RequestSeatPanel({ ride }: { ride: PassengerRide }) {
  const [seats, setSeats] = useState(1),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [submitted, setSubmitted] = useState(false);
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/rides/${ride._id}/requests`, "POST", { seatsRequested: seats });
      setSubmitted(true);
      setConfirm(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to submit request.");
    } finally {
      setBusy(false);
    }
  }
  if (submitted)
    return (
      <div role="status" className="rounded-2xl border p-5">
        <p>Request pending. Seats are reserved only after the driver accepts.</p>
        <Link to="/student/bookings" className="text-primary underline">
          View my requests and bookings
        </Link>
      </div>
    );
  const valid =
    Number.isInteger(seats) &&
    seats >= 1 &&
    seats <= Math.min(8, ride.availableSeats - ride.bookedSeats);
  return (
    <section className="mt-5 space-y-4 rounded-2xl border p-5">
      <h2 className="font-semibold">Request seats</h2>
      <p className="text-sm text-muted-foreground">
        Your request uses the pickup and destination listed on this ride.
      </p>
      <label className="grid max-w-48 gap-2">
        Seats
        <Input
          type="number"
          min={1}
          max={Math.min(8, ride.availableSeats - ride.bookedSeats)}
          step={1}
          value={seats}
          disabled={busy}
          onChange={(e) => setSeats(Number(e.target.value))}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button disabled={busy || !valid} onClick={() => setConfirm(true)}>
        Request ride
      </Button>
      <AlertDialog
        open={confirm}
        onOpenChange={(open) => {
          if (!busy) setConfirm(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Request {seats} seat(s) from {ride.driverId.fullName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {ride.source.address} → {ride.destination.address}. The driver must accept before your
              booking is confirmed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {busy ? "Submitting…" : "Confirm request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
