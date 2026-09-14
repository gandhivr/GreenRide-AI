import { useEffect, useState } from "react";
import "leaflet/dist/leaflet.css";

export interface GeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface GeoMapProps {
  source?: GeoPoint;
  destination?: GeoPoint;
  driverLocation?: GeoPoint;
  className?: string;
}

export function GeoMap({ source, destination, driverLocation, className = "h-64 w-full rounded-2xl" }: GeoMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);

  useEffect(() => {
    setMounted(true);
    Promise.all([import("leaflet"), import("react-leaflet")]).then(([leafletModule, reactLeafletModule]) => {
      // Fix default marker icon paths in Leaflet
      delete (leafletModule.default.Icon.Default.prototype as any)._getIconUrl;
      leafletModule.default.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
        iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
        shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
      });

      setLInstance(leafletModule.default);
      setReactLeaflet(reactLeafletModule);
    });
  }, []);

  if (!mounted || !LInstance || !ReactLeaflet) {
    return (
      <div className={`${className} flex items-center justify-center bg-secondary/40 text-xs text-muted-foreground animate-pulse`}>
        Loading Geographic OpenStreetMap…
      </div>
    );
  }

  const { MapContainer, TileLayer, Marker, Popup, useMap } = ReactLeaflet;

  // Determine center point
  const defaultCenter: [number, number] = driverLocation
    ? [driverLocation.lat, driverLocation.lng]
    : source
    ? [source.lat, source.lng]
    : [23.0373, 72.5074]; // Default Ahmedabad SG Highway coordinates

  return (
    <div className={`${className} overflow-hidden border border-border/60 shadow-sm relative z-0`}>
      <MapContainer
        center={defaultCenter}
        zoom={13}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%", zIndex: 1 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {source && (
          <Marker position={[source.lat, source.lng]}>
            <Popup>
              <div className="text-xs font-bold text-emerald-600">Pickup: {source.label || "Source"}</div>
            </Popup>
          </Marker>
        )}

        {destination && (
          <Marker position={[destination.lat, destination.lng]}>
            <Popup>
              <div className="text-xs font-bold text-rose-600">Dropoff: {destination.label || "Destination"}</div>
            </Popup>
          </Marker>
        )}

        {driverLocation && (
          <Marker position={[driverLocation.lat, driverLocation.lng]}>
            <Popup>
              <div className="text-xs font-bold text-sky-600">🚗 Driver Live Location ({driverLocation.label || "Active"})</div>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}
