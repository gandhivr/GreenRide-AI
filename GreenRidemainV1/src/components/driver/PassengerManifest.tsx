import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/ride-api";
import { verifyBoardingCode } from "@/lib/api/boarding";
import { useRidesUpdated } from "@/lib/ride-events";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PassengerIdBadge } from "@/components/ride/PassengerIdBadge";
interface Passenger {
  _id: string;
  passengerId: { fullName: string; studentVerification?: { status?: string } } | null;
  seatsBooked: number;
  bookingStatus: string;
  OTPVerified?: boolean;
  otpVerified?: boolean;
  /** The passenger's own pickup; sent only while they are booked and not yet on board (N63). */
  pickupLocation?: { address?: string } | null;
}
export function PassengerManifest({ rideId }: { rideId: string }) {
  const [rows, setRows] = useState<Passenger[]>([]),
    [error, setError] = useState(""),
    [loadError, setLoadError] = useState(""),
    [code, setCode] = useState(""),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    apiRequest<{ bookings: Passenger[] }>(`/rides/${rideId}/bookings`)
      .then((r) => {
        if (!live) return;
        setRows(r.bookings);
        setLoadError("");
      })
      .catch((e) => {
        if (live) setLoadError(e.message);
      });
    return () => {
      live = false;
    };
  }, [rideId, version]);
  // Someone booked or cancelled while the list is open.
  useRidesUpdated(() => setVersion((v) => v + 1));
  async function verify(targetCode?: string) {
    const codeToVerify = targetCode || code;
    if (!selected || !/^\d{6}$/.test(codeToVerify)) return;
    setBusy(true);
    setError("");
    try {
      await verifyBoardingCode(selected, codeToVerify);
      setSelected("");
      setCode("");
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to verify");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Passengers</h3>
      {(error || loadError) && (
        <p role="alert" className="text-destructive">
          {error || loadError}
        </p>
      )}
      {!rows.length && <p>No confirmed passengers.</p>}
      {rows.map((p) => {
        const isBoarded = Boolean(p.OTPVerified || p.otpVerified);
        return (
        <div key={p._id} className="rounded-xl border p-3">
          <p>
            {p.passengerId?.fullName || "Passenger"}
            <PassengerIdBadge status={p.passengerId?.studentVerification?.status} /> ·{" "}
            {p.seatsBooked} seats · {isBoarded ? "Boarded" : p.bookingStatus}
          </p>
          {p.pickupLocation?.address && (
            <p className="text-xs text-muted-foreground">Pickup: {p.pickupLocation.address}</p>
          )}
          {p.bookingStatus === "confirmed" && !isBoarded && (
            <Button
              variant="outline"
              onClick={() => {
                setSelected(p._id);
                setCode("");
              }}
            >
              Verify boarding for {p.passengerId?.fullName || "passenger"}
            </Button>
          )}
        </div>
        );
      })}
      {selected && (
        <div className="space-y-2 rounded-2xl border border-primary/20 bg-secondary/30 p-3">
          <label className="text-xs font-semibold text-foreground block">
            Passenger boarding code (6 digits)
            <Input
              aria-label="Passenger boarding code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              placeholder="e.g. 123456"
              autoFocus
              className="text-center font-mono text-lg tracking-widest font-bold mt-1"
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(val);
                if (val.length === 6) {
                  void verify(val);
                }
              }}
            />
          </label>
          <p className="text-[10px] text-muted-foreground">
            Auto-verifies once 6 digits are entered
          </p>
          <div className="flex gap-2">
            <Button disabled={busy || !/^\d{6}$/.test(code)} onClick={() => void verify()}>
              {busy ? "Verifying…" : "Confirm boarding"}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setSelected("")}>
              Close
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
