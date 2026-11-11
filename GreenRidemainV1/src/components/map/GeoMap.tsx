import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import "leaflet/dist/leaflet.css";
import { Navigation, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { snapPointToPolyline } from "@/components/map/LiveRideMap";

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
  showRecenterButton?: boolean;
}

function createPickupMarkerIcon(L: any) {
  return L.divIcon({
    className: "custom-pickup-pin",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;user-select:none;pointer-events:none;">
        <div style="background:#059669;color:#ffffff;padding:3px 8px;border-radius:9999px;font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;display:flex;align-items:center;gap:4px;box-shadow:0 4px 12px rgba(5,150,105,0.45);border:1.5px solid #ffffff;white-space:nowrap;">
          <span style="width:6px;height:6px;border-radius:50%;background:#6ee7b7;display:inline-block;"></span>
          PICKUP
        </div>
        <div style="width:10px;height:10px;border-radius:50%;background:#059669;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);margin-top:-2px;"></div>
        <div style="width:2px;height:6px;background:#059669;"></div>
      </div>
    `,
    iconSize: [80, 42],
    iconAnchor: [40, 40],
  });
}

function createDropoffMarkerIcon(L: any) {
  return L.divIcon({
    className: "custom-dropoff-pin",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;user-select:none;pointer-events:none;">
        <div style="background:#e11d48;color:#ffffff;padding:3px 8px;border-radius:9999px;font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;display:flex;align-items:center;gap:4px;box-shadow:0 4px 12px rgba(225,29,72,0.45);border:1.5px solid #ffffff;white-space:nowrap;">
          <span style="width:6px;height:6px;border-radius:50%;background:#fda4af;display:inline-block;"></span>
          DROPOFF
        </div>
        <div style="width:10px;height:10px;border-radius:50%;background:#e11d48;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);margin-top:-2px;"></div>
        <div style="width:2px;height:6px;background:#e11d48;"></div>
      </div>
    `,
    iconSize: [84, 42],
    iconAnchor: [42, 40],
  });
}

function createDriverMarkerIcon(L: any) {
  return L.divIcon({
    className: "custom-driver-pin",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;user-select:none;pointer-events:none;">
        <div style="position:relative;width:38px;height:38px;border-radius:50%;background:#0284c7;border:2.5px solid #ffffff;box-shadow:0 4px 14px rgba(2,132,199,0.5);display:flex;align-items:center;justify-content:center;color:#ffffff;">
          <svg style="width:20px;height:20px;fill:#ffffff;" viewBox="0 0 24 24">
            <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
          </svg>
          <span style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:50%;background:#22c55e;border:2px solid #ffffff;"></span>
        </div>
        <div style="background:rgba(15,23,42,0.9);color:#ffffff;padding:2px 7px;border-radius:6px;font-size:9px;font-weight:800;letter-spacing:0.04em;margin-top:2px;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;">
          DRIVER
        </div>
      </div>
    `,
    iconSize: [60, 56],
    iconAnchor: [30, 26],
  });
}

function createPassengerMarkerIcon(L: any, label?: string) {
  return L.divIcon({
    className: "custom-passenger-pin",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;user-select:none;pointer-events:none;">
        <div style="width:28px;height:28px;border-radius:50%;background:#d97706;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(217,119,6,0.45);display:flex;align-items:center;justify-content:center;color:#ffffff;">
          <svg style="width:14px;height:14px;fill:currentColor;" viewBox="0 0 24 24">
            <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
          </svg>
        </div>
        <div style="background:rgba(15,23,42,0.9);color:#fde68a;padding:1px 6px;border-radius:5px;font-size:9px;font-weight:700;margin-top:2px;box-shadow:0 2px 4px rgba(0,0,0,0.25);max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          ${label || "Rider"}
        </div>
      </div>
    `,
    iconSize: [64, 46],
    iconAnchor: [32, 22],
  });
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
  showRecenterButton = true,
}: GeoMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);
  const [error, setError] = useState("");
  const mapRef = useRef<any>(null);

  useEffect(() => {
    let live = true;
    setMounted(true);
    Promise.all([import("leaflet"), import("react-leaflet")])
      .then(([leafletModule, reactLeafletModule]) => {
        if (!live) return;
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

  const fitBoundsToScene = useCallback(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    try {
      if (routeCoordinates && routeCoordinates.length > 1) {
        map.fitBounds(routeCoordinates, { padding: [36, 36], maxZoom: 16 });
      } else {
        const pts: [number, number][] = [];
        if (source) pts.push([source.lat, source.lng]);
        if (destination) pts.push([destination.lat, destination.lng]);
        if (driverLocation) pts.push([driverLocation.lat, driverLocation.lng]);
        if (passengerLocations && passengerLocations.length > 0) {
          passengerLocations.forEach((p) => pts.push([p.lat, p.lng]));
        }
        if (pts.length >= 2) {
          map.fitBounds(pts, { padding: [36, 36], maxZoom: 16 });
        } else if (pts.length === 1) {
          map.setView(pts[0], 15);
        }
      }
    } catch {
      // Safe fitBounds
    }
  }, [routeCoordinates, source, destination, driverLocation, passengerLocations]);

  // Dynamic Road-Snapped Driver Coordinate (must be called unconditionally before any early returns)
  const snappedDriver = useMemo(() => {
    if (!driverLocation) return null;
    if (!routeCoordinates || routeCoordinates.length < 2) return driverLocation;
    const snap = snapPointToPolyline(driverLocation.lat, driverLocation.lng, routeCoordinates, 55);
    return {
      lat: snap.lat,
      lng: snap.lng,
      label: driverLocation.label,
    };
  }, [driverLocation, routeCoordinates]);

  if (!mounted || !LInstance || !ReactLeaflet) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-secondary/40 text-xs text-muted-foreground animate-pulse`}
      >
        {error || "Loading Geographic Road Map…"}
      </div>
    );
  }

  const { MapContainer, TileLayer, Marker, Popup, CircleMarker, Polyline, useMap } = ReactLeaflet;

  // Determine default center point (LJ University campus as center anchor)
  const defaultCenter: [number, number] = driverLocation
    ? [driverLocation.lat, driverLocation.lng]
    : source
      ? [source.lat, source.lng]
      : destination
        ? [destination.lat, destination.lng]
        : density?.length
          ? [density[0].lat, density[0].lng]
          : [22.9975, 72.4888];

  function BoundsController() {
    const map = useMap();
    useEffect(() => {
      mapRef.current = map;
      fitBoundsToScene();
      const timer = setTimeout(() => {
        map.invalidateSize();
      }, 250);
      return () => clearTimeout(timer);
    }, [map, fitBoundsToScene]);
    return null;
  }

  const pickupIcon = createPickupMarkerIcon(LInstance);
  const dropoffIcon = createDropoffMarkerIcon(LInstance);
  const driverIcon = createDriverMarkerIcon(LInstance);

  return (
    <div className={`${className} overflow-hidden border border-border/60 shadow-sm relative z-0 select-none`}>
      {error && (
        <p role="status" className="absolute left-2 right-2 top-2 z-[500] rounded-xl bg-background/95 backdrop-blur-md p-2 text-xs border border-border">
          {error}
        </p>
      )}

      {/* Floating Recenter Button for Mobile */}
      {showRecenterButton && (
        <button
          type="button"
          onClick={fitBoundsToScene}
          aria-label="Recenter map on route"
          className="absolute bottom-3 right-3 z-[400] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-background/90 hover:bg-background text-foreground text-xs font-bold shadow-lg border border-border/80 backdrop-blur-md active:scale-95 transition-all"
        >
          <RotateCcw className="h-3 w-3 text-primary" />
          <span>Fit Route</span>
        </button>
      )}

      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%", zIndex: 1 }}
      >
        {/* OpenStreetMap Humanitarian Free High-Visibility Tiles (No API Key Required) */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {/* Dual-layer glowing road polyline */}
        {routeCoordinates && routeCoordinates.length > 1 && (
          <>
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#0f172a",
                weight: 8,
                opacity: 0.75,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#10b981",
                weight: 5,
                opacity: 1,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          </>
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
          <Marker position={[source.lat, source.lng]} icon={pickupIcon}>
            <Popup>
              <div className="text-xs font-bold text-emerald-600">
                Pickup: {source.label || "Pickup Location"}
              </div>
            </Popup>
          </Marker>
        )}

        {destination && (
          <Marker position={[destination.lat, destination.lng]} icon={dropoffIcon}>
            <Popup>
              <div className="text-xs font-bold text-rose-600">
                Dropoff: {destination.label || "Destination"}
              </div>
            </Popup>
          </Marker>
        )}

        {passengerLocations?.map((p, i) => (
          <Marker
            key={`pax-${i}`}
            position={[p.lat, p.lng]}
            icon={createPassengerMarkerIcon(LInstance, p.label)}
          >
            <Popup>
              <div className="text-xs font-bold text-amber-600">
                Passenger: {p.label || `Passenger ${i + 1}`}
              </div>
            </Popup>
          </Marker>
        ))}

        {snappedDriver && (
          <Marker position={[snappedDriver.lat, snappedDriver.lng]} icon={driverIcon}>
            <Popup>
              <div className="text-xs font-bold text-sky-600">
                Driver Location ({snappedDriver.label || "Active"})
              </div>
            </Popup>
          </Marker>
        )}

        <BoundsController />
      </MapContainer>
    </div>
  );
}
