import { useMemo } from "react";
import { GeoMap, type AvailableDriverMarker } from "@/components/map/GeoMap";
import { SOS_ENABLED } from "@/lib/features";

export type LiveRideRow = {
  id: string;
  status: string;
  departureTime: string;
  driver: { id: string; name: string };
  vehicle: { type: string | null; model: string | null };
  seats: { booked: number; available: number };
  passengerCount: number;
  route: {
    from: string;
    to: string;
    fromCoords: { lat: number; lng: number } | null;
    toCoords: { lat: number; lng: number } | null;
  };
  location: { lat: number; lng: number; precision: "exact" | "coarse" } | null;
  lastGpsAt: string | null;
  gpsAgeSec: number | null;
  sos: { active: boolean; count: number };
};

/** Live ride positions on the shared Leaflet map. Rides without GPS are not plotted. */
export function LiveRidesMap({
  rides,
  selectedId,
  onSelect,
}: {
  rides: LiveRideRow[];
  selectedId?: string | null;
  onSelect: (rideId: string) => void;
}) {
  const markers = useMemo<AvailableDriverMarker[]>(
    () =>
      rides
        .filter((r) => r.location)
        .map((r) => ({
          rideId: r.id,
          driverId: r.driver.id,
          driverName: `${r.driver.name}${SOS_ENABLED && r.sos.active ? " (SOS)" : ""}`,
          vehicleType:
            r.vehicle.type === "two_wheeler" || r.vehicle.type === "ev_scooter" ? "bike" : "car",
          vehicleModel: `${r.vehicle.model ?? "Vehicle"} · ${
            r.location!.precision === "exact" ? "exact position" : "approx. position (~110 m)"
          }`,
          lat: r.location!.lat,
          lng: r.location!.lng,
          availableSeats: r.seats.available,
          source: { address: r.route.from },
          destination: { address: r.route.to },
          rideStatus: r.status,
          isLiveGps: true,
        })),
    [rides],
  );

  const first = markers[0];
  const precision = rides.find((r) => r.location)?.location?.precision;

  return (
    <div className="space-y-2">
      <GeoMap
        className="h-[360px] w-full rounded-2xl"
        zoom={12}
        availableDrivers={markers}
        selectedDriverId={selectedId ?? undefined}
        onSelectDriver={(d) => onSelect(d.rideId)}
        source={first ? undefined : { lat: 23.0225, lng: 72.5714, label: "Ahmedabad" }}
        showRecenterButton={false}
        driverPopupVariant="admin"
      />
      <p className="text-xs text-muted-foreground">
        {markers.length} of {rides.length} rides have live GPS.
        {precision === "coarse" ? " Positions are approximate (~110 m) for your role." : ""}
      </p>
    </div>
  );
}
