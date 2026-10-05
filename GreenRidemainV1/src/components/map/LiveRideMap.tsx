import React, { useEffect, useState, useRef, useCallback } from "react";
import "leaflet/dist/leaflet.css";
import { Navigation, Compass, AlertCircle, RefreshCw, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface LiveRideMapProps {
  source?: { lat: number; lng: number; label?: string };
  destination?: { lat: number; lng: number; label?: string };
  driverLocation?: {
    latitude: number;
    longitude: number;
    speed?: number;
    heading?: number;
    label?: string;
  } | null;
  passengerLocation?: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
  } | null;
  routeCoordinates?: [number, number][]; // [lat, lng]
  isStale?: boolean;
  secondsSinceUpdate?: number;
  trackingActive?: boolean;
  bottomOffsetPx?: number;
  className?: string;
  onRefreshRoute?: () => void;
}

export function LiveRideMap({
  source,
  destination,
  driverLocation,
  passengerLocation,
  routeCoordinates = [],
  isStale = false,
  secondsSinceUpdate,
  trackingActive = true,
  bottomOffsetPx = 280,
  className = "h-full w-full",
  onRefreshRoute,
}: LiveRideMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);
  const [mapError, setMapError] = useState("");

  const mapInstanceRef = useRef<any>(null);
  const [isFollowingDriver, setIsFollowingDriver] = useState(true);

  // Animated driver coordinates
  const [animDriverCoords, setAnimDriverCoords] = useState<[number, number] | null>(
    driverLocation ? [driverLocation.latitude, driverLocation.longitude] : null
  );
  const prevDriverCoordsRef = useRef<[number, number] | null>(
    driverLocation ? [driverLocation.latitude, driverLocation.longitude] : null
  );
  const animFrameRef = useRef<number | null>(null);

  // Initialize Leaflet
  useEffect(() => {
    let live = true;
    Promise.all([import("leaflet"), import("react-leaflet")])
      .then(([leafletModule, reactLeafletModule]) => {
        if (!live) return;
        const L = leafletModule.default;
        delete (L.Icon.Default.prototype as any)._getIconUrl;
        L.Icon.Default.mergeOptions({
          iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
          iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
          shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
        });

        setLInstance(L);
        setReactLeaflet(reactLeafletModule);
        setMounted(true);
      })
      .catch((err) => {
        if (live) setMapError("Map tiles could not load. Live metrics remain active.");
      });

    return () => {
      live = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // Smooth Marker Glide using requestAnimationFrame
  useEffect(() => {
    if (!driverLocation) {
      setAnimDriverCoords(null);
      prevDriverCoordsRef.current = null;
      return;
    }

    const nextCoords: [number, number] = [driverLocation.latitude, driverLocation.longitude];
    const prevCoords = prevDriverCoordsRef.current;

    if (!prevCoords) {
      setAnimDriverCoords(nextCoords);
      prevDriverCoordsRef.current = nextCoords;
      return;
    }

    // If coordinates haven't moved meaningfully, don't animate
    const dist = Math.abs(nextCoords[0] - prevCoords[0]) + Math.abs(nextCoords[1] - prevCoords[1]);
    if (dist < 0.00001) {
      setAnimDriverCoords(nextCoords);
      return;
    }

    const duration = 1200; // 1.2s smooth glide
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const ease = 1 - Math.pow(1 - progress, 3);

      const lat = prevCoords[0] + (nextCoords[0] - prevCoords[0]) * ease;
      const lng = prevCoords[1] + (nextCoords[1] - prevCoords[1]) * ease;

      setAnimDriverCoords([lat, lng]);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        prevDriverCoordsRef.current = nextCoords;
      }
    };

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [driverLocation?.latitude, driverLocation?.longitude]);

  // Recenter helper
  const handleRecenter = useCallback(() => {
    setIsFollowingDriver(true);
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (animDriverCoords) {
      // Offset center upward so bottom sheet doesn't occlude driver
      const targetPoint = map.project(animDriverCoords, map.getZoom());
      const offsetPoint = targetPoint.add([0, bottomOffsetPx / 2.5]);
      const offsetLatLng = map.unproject(offsetPoint, map.getZoom());
      map.flyTo(offsetLatLng, 15, { animate: true, duration: 0.8 });
    } else if (routeCoordinates.length > 1) {
      map.fitBounds(routeCoordinates, {
        paddingTopLeft: [40, 40],
        paddingBottomRight: [40, bottomOffsetPx + 40],
        maxZoom: 16,
      });
    } else if (source && destination) {
      map.fitBounds(
        [
          [source.lat, source.lng],
          [destination.lat, destination.lng],
        ],
        {
          paddingTopLeft: [40, 40],
          paddingBottomRight: [40, bottomOffsetPx + 40],
          maxZoom: 15,
        }
      );
    }
  }, [animDriverCoords, bottomOffsetPx, routeCoordinates, source, destination]);

  // Auto-follow driver when enabled
  useEffect(() => {
    if (!isFollowingDriver || !animDriverCoords || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    try {
      const targetPoint = map.project(animDriverCoords, map.getZoom());
      const offsetPoint = targetPoint.add([0, bottomOffsetPx / 3]);
      const offsetLatLng = map.unproject(offsetPoint, map.getZoom());
      map.panTo(offsetLatLng, { animate: true, duration: 0.5 });
    } catch {
      // Pan safe
    }
  }, [animDriverCoords, isFollowingDriver, bottomOffsetPx]);

  if (!mounted || !LInstance || !ReactLeaflet) {
    return (
      <div className={`${className} flex flex-col items-center justify-center bg-slate-950 text-slate-400 p-6`}>
        <div className="relative flex h-10 w-10 mb-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"></span>
          <span className="relative inline-flex rounded-full h-10 w-10 bg-emerald-500/20 border border-emerald-500/40 items-center justify-center">
            <Navigation className="h-5 w-5 text-emerald-400 animate-spin" />
          </span>
        </div>
        <p className="text-sm font-semibold text-slate-200">Initializing Live Navigation Map…</p>
        <p className="text-xs text-slate-500 mt-1">Connecting road network & driver telemetry</p>
      </div>
    );
  }

  const { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } = ReactLeaflet;

  // Custom DivIcons
  const driverIcon = LInstance.divIcon({
    className: "driver-marker-container",
    html: `
      <div style="position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center;">
        <span style="position: absolute; width: 44px; height: 44px; border-radius: 50%; background: rgba(16, 185, 129, 0.25); animation: pulse-ring 2s infinite;"></span>
        <div style="width: 34px; height: 34px; border-radius: 50%; background: #059669; border: 3px solid #ffffff; box-shadow: 0 4px 14px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; color: white;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/>
            <circle cx="7" cy="17" r="2"/>
            <path d="M9 17h6"/>
            <circle cx="17" cy="17" r="2"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });

  const passengerIcon = LInstance.divIcon({
    className: "passenger-marker-container",
    html: `
      <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
        <span style="position: absolute; width: 32px; height: 32px; border-radius: 50%; background: rgba(37, 99, 235, 0.25); animation: pulse-ring 2.4s infinite;"></span>
        <div style="width: 18px; height: 18px; border-radius: 50%; background: #2563eb; border: 2.5px solid #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.3);"></div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });

  const pickupIcon = LInstance.divIcon({
    className: "pickup-marker-container",
    html: `
      <div style="display: flex; flex-direction: column; align-items: center;">
        <div style="background: #10b981; color: white; padding: 3px 8px; border-radius: 12px; font-size: 11px; font-weight: 700; box-shadow: 0 2px 6px rgba(0,0,0,0.25); white-space: nowrap; margin-bottom: 2px;">
          PICKUP
        </div>
        <div style="width: 12px; height: 12px; border-radius: 50%; background: #10b981; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>
      </div>
    `,
    iconSize: [60, 36],
    iconAnchor: [30, 34],
  });

  const destIcon = LInstance.divIcon({
    className: "dest-marker-container",
    html: `
      <div style="display: flex; flex-direction: column; align-items: center;">
        <div style="background: #ef4444; color: white; padding: 3px 8px; border-radius: 12px; font-size: 11px; font-weight: 700; box-shadow: 0 2px 6px rgba(0,0,0,0.25); white-space: nowrap; margin-bottom: 2px;">
          DROPOFF
        </div>
        <div style="width: 12px; height: 12px; border-radius: 50%; background: #ef4444; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);"></div>
      </div>
    `,
    iconSize: [65, 36],
    iconAnchor: [32, 34],
  });

  const defaultCenter: [number, number] = animDriverCoords
    ? animDriverCoords
    : source
      ? [source.lat, source.lng]
      : [23.0000, 72.5030];

  function MapController() {
    const map = useMap();
    useEffect(() => {
      mapInstanceRef.current = map;

      // Handle user manual dragging to pause follow mode
      const onUserInteraction = () => {
        setIsFollowingDriver(false);
      };
      map.on("dragstart", onUserInteraction);
      map.on("movestart", (e: any) => {
        if (e.originalEvent) onUserInteraction();
      });

      // Initial framing
      try {
        if (routeCoordinates && routeCoordinates.length > 1) {
          map.fitBounds(routeCoordinates, {
            paddingTopLeft: [40, 40],
            paddingBottomRight: [40, bottomOffsetPx + 40],
            maxZoom: 16,
          });
        } else if (source && destination) {
          map.fitBounds(
            [
              [source.lat, source.lng],
              [destination.lat, destination.lng],
            ],
            {
              paddingTopLeft: [40, 40],
              paddingBottomRight: [40, bottomOffsetPx + 40],
              maxZoom: 15,
            }
          );
        }
      } catch {
        // Safe
      }

      // Invalidate size after layout settles
      setTimeout(() => {
        map.invalidateSize();
      }, 200);

      return () => {
        map.off("dragstart", onUserInteraction);
      };
    }, [map]);

    // Re-invalidate size whenever bottom sheet height changes
    useEffect(() => {
      if (map) {
        setTimeout(() => map.invalidateSize(), 150);
      }
    }, [map, bottomOffsetPx]);

    return null;
  }

  return (
    <div className={`${className} relative overflow-hidden bg-slate-900 select-none`}>
      {/* Recenter / Follow Driver Action */}
      {!isFollowingDriver && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[400] animate-in fade-in slide-in-from-top-2 duration-200">
          <Button
            size="sm"
            onClick={handleRecenter}
            className="rounded-full bg-slate-900/90 text-white hover:bg-slate-800 shadow-xl border border-slate-700/60 backdrop-blur-md px-4 py-2 h-9 text-xs font-semibold flex items-center gap-1.5"
          >
            <Navigation className="h-3.5 w-3.5 text-emerald-400" />
            Recenter / Follow Driver
          </Button>
        </div>
      )}

      {/* Floating GPS Freshness Ribbon */}
      <div className="absolute top-4 right-4 z-[400] pointer-events-none">
        <div className="flex items-center gap-2 rounded-full bg-slate-950/85 px-3 py-1.5 text-[11px] font-semibold text-slate-200 shadow-lg border border-slate-800/80 backdrop-blur-md">
          {trackingActive && !isStale ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-emerald-400 font-bold">LIVE GPS</span>
              {secondsSinceUpdate !== undefined && (
                <span className="text-slate-400 font-normal">· {secondsSinceUpdate}s ago</span>
              )}
            </>
          ) : trackingActive && isStale ? (
            <>
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse"></span>
              <span className="text-amber-400 font-bold">SIGNAL STALE</span>
              {secondsSinceUpdate !== undefined && (
                <span className="text-slate-400 font-normal">· {secondsSinceUpdate}s ago</span>
              )}
            </>
          ) : (
            <>
              <span className="h-2 w-2 rounded-full bg-slate-500"></span>
              <span className="text-slate-400">GPS PAUSED</span>
            </>
          )}
        </div>
      </div>

      <MapContainer
        center={defaultCenter}
        zoom={14}
        scrollWheelZoom={true}
        zoomControl={false}
        style={{ height: "100%", width: "100%", zIndex: 1 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {/* Real road route polyline */}
        {routeCoordinates && routeCoordinates.length > 1 && (
          <>
            {/* Outer casing */}
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#065f46",
                weight: 8,
                opacity: 0.6,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
            {/* Inner road route */}
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: "#10b981",
                weight: 5,
                opacity: 0.95,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
          </>
        )}

        {/* Pickup marker */}
        {source && (
          <Marker position={[source.lat, source.lng]} icon={pickupIcon}>
            <Popup>
              <div className="text-xs font-bold text-emerald-600">
                Pickup: {source.label || "Pickup Point"}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Destination marker */}
        {destination && (
          <Marker position={[destination.lat, destination.lng]} icon={destIcon}>
            <Popup>
              <div className="text-xs font-bold text-rose-600">
                Destination: {destination.label || "Dropoff Point"}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Passenger's distinct position */}
        {passengerLocation && (
          <>
            <Marker
              position={[passengerLocation.latitude, passengerLocation.longitude]}
              icon={passengerIcon}
            >
              <Popup>
                <div className="text-xs font-bold text-blue-600">
                  📍 You (Your current phone location)
                </div>
              </Popup>
            </Marker>
            {passengerLocation.accuracyMeters && passengerLocation.accuracyMeters < 100 && (
              <Circle
                center={[passengerLocation.latitude, passengerLocation.longitude]}
                radius={passengerLocation.accuracyMeters}
                pathOptions={{
                  color: "#3b82f6",
                  fillColor: "#60a5fa",
                  fillOpacity: 0.15,
                  weight: 1,
                }}
              />
            )}
          </>
        )}

        {/* Driver Live Marker with Glide Animation */}
        {animDriverCoords && (
          <Marker position={animDriverCoords} icon={driverIcon}>
            <Popup>
              <div className="text-xs font-bold text-slate-800">
                🚗 {driverLocation?.label || "Driver en route"}
                {driverLocation?.speed !== undefined && driverLocation.speed > 0 && (
                  <div className="text-[11px] font-normal text-muted-foreground mt-0.5">
                    Speed: {Math.round(driverLocation.speed)} km/h
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        )}

        <MapController />
      </MapContainer>
    </div>
  );
}
