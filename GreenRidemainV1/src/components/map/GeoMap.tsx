import { useEffect, useState } from "react";
import "leaflet/dist/leaflet.css";

export interface GeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface GeoMapProps {
  density?: { lat: number; lng: number; count: number }[];
  source?: GeoPoint;
  destination?: GeoPoint;
  driverLocation?: GeoPoint;
  passengerLocations?: GeoPoint[];
  routeCoordinates?: [number, number][]; // [lat, lng] road polyline points from Geoapify
  className?: string;
  zoom?: number;
}

export function GeoMap({
  source,
  destination,
  driverLocation,
  passengerLocations,
  routeCoordinates,
  density,
  className = "h-64 w-full rounded-2xl",
  zoom = 13,
}: GeoMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setMounted(true);
    Promise.all([import("leaflet"), import("react-leaflet")])
      .then(([leafletModule, reactLeafletModule]) => {
        if (!live) return;
        // Fix default marker icon paths in Leaflet
        delete (leafletModule.default.Icon.Default.prototype as any)._getIconUrl;
        leafletModule.default.Icon.Default.mergeOptions({
          iconRetinaUrl:
            "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
          iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
          shadowUrl:
            "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
        });

        setLInstance(leafletModule.default);
        setReactLeaflet(reactLeafletModule);
      })
      .catch(() => {
        if (live) setError("Map could not load. Route details remain available.");
      });
    return () => {
      live = false;
    };
  }, []);

  if (!mounted || !LInstance || !ReactLeaflet) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-secondary/40 text-xs text-muted-foreground animate-pulse`}
      >
        {error || "Loading Geographic OpenStreetMap…"}
      </div>
    );
  }

  const { MapContainer, TileLayer, Marker, Popup, CircleMarker, Polyline, useMap } = ReactLeaflet;

  // Determine center point
  const defaultCenter: [number, number] = driverLocation
    ? [driverLocation.lat, driverLocation.lng]
    : source
      ? [source.lat, source.lng]
      : destination
        ? [destination.lat, destination.lng]
        : density?.length
          ? [density[0].lat, density[0].lng]
          : [23.0000, 72.5030]; // Default LJ Campus SG Highway coordinates

  function BoundsController() {
    const map = useMap();
    useEffect(() => {
      if (!map) return;
      try {
        if (routeCoordinates && routeCoordinates.length > 1) {
          map.fitBounds(routeCoordinates, { padding: [35, 35], maxZoom: 16 });
        } else {
          const pts: [number, number][] = [];
          if (source) pts.push([source.lat, source.lng]);
          if (destination) pts.push([destination.lat, destination.lng]);
          if (driverLocation) pts.push([driverLocation.lat, driverLocation.lng]);
          if (pts.length >= 2) {
            map.fitBounds(pts, { padding: [35, 35], maxZoom: 16 });
          }
        }
      } catch {
        // Ignore fitBounds calculation edge cases
      }
    }, [map]);
    return null;
  }

  return (
    <div className={`${className} overflow-hidden border border-border/60 shadow-sm relative z-0`}>
      {error && (
        <p role="status" className="absolute left-2 right-2 top-2 z-[500] rounded bg-background p-2 text-xs">
          {error}
        </p>
      )}
      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%", zIndex: 1 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            tileerror: () =>
              setError("Some map tiles are unavailable. Check your connection; marker coordinates are unchanged."),
          }}
        />

        {/* Real road route polyline from Geoapify */}
        {routeCoordinates && routeCoordinates.length > 1 && (
          <Polyline
            positions={routeCoordinates}
            pathOptions={{
              color: "#10b981",
              weight: 5,
              opacity: 0.85,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
        )}

        {density?.map((p, i) => (
          <CircleMarker
            key={i}
            center={[p.lat, p.lng]}
            radius={Math.min(30, 5 + Math.sqrt(p.count) * 3)}
          >
            <Popup>{p.count} ride(s) from this point</Popup>
          </CircleMarker>
        ))}

        {source && (
          <Marker position={[source.lat, source.lng]}>
            <Popup>
              <div className="text-xs font-bold text-emerald-600">
                Pickup: {source.label || "Pickup Location"}
              </div>
            </Popup>
          </Marker>
        )}

        {destination && (
          <Marker position={[destination.lat, destination.lng]}>
            <Popup>
              <div className="text-xs font-bold text-rose-600">
                Dropoff: {destination.label || "Destination"}
              </div>
            </Popup>
          </Marker>
        )}

        {passengerLocations?.map((p, i) => (
          <Marker key={`pax-${i}`} position={[p.lat, p.lng]}>
            <Popup>
              <div className="text-xs font-bold text-amber-600">
                👤 Passenger: {p.label || `Passenger ${i + 1}`}
              </div>
            </Popup>
          </Marker>
        ))}

        {driverLocation && (
          <Marker position={[driverLocation.lat, driverLocation.lng]}>
            <Popup>
              <div className="text-xs font-bold text-sky-600">
                🚗 Driver Live Location ({driverLocation.label || "Active"})
              </div>
            </Popup>
          </Marker>
        )}

        <BoundsController />
      </MapContainer>
    </div>
  );
}
