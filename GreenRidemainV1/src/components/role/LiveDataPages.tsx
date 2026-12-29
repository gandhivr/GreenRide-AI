import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { apiRequest, campusDateTime, getDriverRides, type DriverRide } from "@/lib/ride-api";
import { SectionPage } from "@/components/role/SectionPage";
import { Button } from "@/components/ui/button";
import { GeoMap } from "@/components/map/GeoMap";
import { ApiRequestError } from "@/lib/ride-api";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { useMember } from "@/components/role/RoleLayout";
export function LiveVehicles() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState("");
  useEffect(() => {
    apiRequest("/driver/verification/details")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <SectionPage title="Your vehicle" subtitle="Vehicle submitted with your driver verification.">
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p>Loading vehicle…</p>
      ) : data.vehicle ? (
        <article className="space-y-3 rounded-2xl border p-5">
          <h2>
            {data.vehicle.company} {data.vehicle.model}
          </h2>
          <p>{data.vehicle.registrationNumber}</p>
          <p>
            {data.vehicle.seatCapacity} seats · {data.vehicle.fuelType}
          </p>
          <p>Verification: {data.vehicle.verificationStatus}</p>
          <p>RC verification: {data.vehicle.rcVerificationStatus}</p>
        </article>
      ) : (
        <p>No vehicle submitted.</p>
      )}
      {data && data.vehicle?.verificationStatus !== "approved" && (
        <Link to="/driver/vehicle" className="underline">
          Continue vehicle verification
        </Link>
      )}
    </SectionPage>
  );
}
export function LiveDriverHistory() {
  const [rides, setRides] = useState<DriverRide[] | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    getDriverRides()
      .then(setRides)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <SectionPage title="Hosted ride history" subtitle="Rides from your account.">
      {error ? (
        <p role="alert">{error}</p>
      ) : !rides ? (
        <p>Loading rides…</p>
      ) : !rides.length ? (
        <p>No hosted rides yet.</p>
      ) : (
        rides.map((r) => (
          <article key={r._id} className="mb-3 rounded-xl border p-4">
            <h2>
              {r.source.address} → {r.destination.address}
            </h2>
            <p>
              {campusDateTime(r.departureTime)} · {r.rideStatus} · {r.bookedSeats} booked
            </p>
          </article>
        ))
      )}
    </SectionPage>
  );
}
export function LiveUsers() {
  const [data, setData] = useState<any>(null),
    [page, setPage] = useState(1),
    [error, setError] = useState("");
  useEffect(() => {
    setData(null);
    apiRequest(`/admin/users?page=${page}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [page]);
  return (
    <SectionPage title="Campus users" subtitle="Current accounts and account status.">
      {error && <p role="alert">{error}</p>}
      {!data ? (
        <p>Loading users…</p>
      ) : (
        <>
          {data.users.map((u: any) => (
            <div key={u._id} className="mb-2 rounded-xl border p-4">
              {u.fullName} · {u.role} · {u.accountStatus} ·{" "}
              {u.isVerified ? "Email verified" : "Unverified"}
            </div>
          ))}
          <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="mx-4">Page {page}</span>
          <Button disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </>
      )}
    </SectionPage>
  );
}
export function LiveHeatmap() {
  const member = useMember();
  const [points, setPoints] = useState<{ lat: number; lng: number; count: number }[] | null>(null),
    [error, setError] = useState(""),
    [forbidden, setForbidden] = useState(false);
  useEffect(() => {
    apiRequest<{ points: { lat: number; lng: number; count: number }[] }>("/admin/heatmap")
      .then((r) => setPoints(r.points))
      .catch((e) => {
        if (e instanceof ApiRequestError && e.status === 403) setForbidden(true);
        else setError(e.message);
      });
  }, []);
  return (
    <SectionPage
      title="Campus pickup density"
      subtitle="Where rides start, in cells of about 1 km. Areas with fewer than 3 rides are hidden so no one's home can be picked out."
    >
      {forbidden ? (
        <ForbiddenState role={member?.effectiveAdminRole} title="Pickup heatmap is for Safety Operators and System Admins" />
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !points ? (
        <p>Loading pickup density…</p>
      ) : !points.length ? (
        <p>No recorded ride coordinates yet.</p>
      ) : (
        <GeoMap density={points} className="h-96 w-full rounded-2xl" />
      )}
    </SectionPage>
  );
}
export function LiveSettings() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(localStorage.getItem("greenride-theme") === "dark"), []);
  return (
    <SectionPage title="Settings" subtitle="Display preferences for this browser.">
      <Button
        onClick={() => {
          const next = !dark;
          setDark(next);
          localStorage.setItem("greenride-theme", next ? "dark" : "light");
          document.documentElement.classList.toggle("dark", next);
        }}
      >
        {dark ? "Use light theme" : "Use dark theme"}
      </Button>
      <p className="mt-4">Account editing and additional preferences are not available yet.</p>
    </SectionPage>
  );
}
export function ComingSoon() {
  return (
    <SectionPage title="Coming soon" subtitle="This feature is not available yet.">
      <p>No live activity or statistics are displayed for this feature.</p>
    </SectionPage>
  );
}
