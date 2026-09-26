import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/ride-api";
import { verifyBoardingCode } from "@/lib/api/boarding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
interface Passenger {
  _id: string;
  passengerId: { fullName: string } | null;
  seatsBooked: number;
  bookingStatus: string;
  OTPVerified: boolean;
}
export function PassengerManifest({ rideId }: { rideId: string }) {
  const [rows, setRows] = useState<Passenger[]>([]),
    [error, setError] = useState(""),
    [code, setCode] = useState(""),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    apiRequest<{ bookings: Passenger[] }>(`/rides/${rideId}/bookings`)
      .then((r) => {
        if (live) setRows(r.bookings);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [rideId, version]);
  async function verify() {
    setBusy(true);
    setError("");
    try {
      await verifyBoardingCode(selected, code);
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
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!rows.length && <p>No confirmed passengers.</p>}
      {rows.map((p) => (
        <div key={p._id} className="rounded-xl border p-3">
          <p>
            {p.passengerId?.fullName || "Passenger"} · {p.seatsBooked} seats ·{" "}
            {p.OTPVerified ? "Boarded" : p.bookingStatus}
          </p>
          {p.bookingStatus === "confirmed" && !p.OTPVerified && (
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
      ))}
      {selected && (
        <div className="space-y-2">
          <label>
            Passenger boarding code
            <Input
              aria-label="Passenger boarding code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <Button disabled={busy || !/^\d{6}$/.test(code)} onClick={() => void verify()}>
            {busy ? "Verifying…" : "Confirm boarding"}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => setSelected("")}>
            Close
          </Button>
        </div>
      )}
    </section>
  );
}
