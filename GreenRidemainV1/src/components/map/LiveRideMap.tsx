import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import "leaflet/dist/leaflet.css";
import { Navigation, Compass, AlertCircle, RefreshCw, Eye, MapPin, Footprints } from "lucide-react";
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
  vehicleType?: "bike" | "car";
  mapSkin?: "voyager" | "dark" | "positron";
  className?: string;
  onRefreshRoute?: () => void;
}

/**
 * Shortest-Angle Rotation (Prevents 360° reverse backflips)
 */
export function calculateShortestAngle(current: number, target: number): number {
  const diff = ((target - current + 180) % 360) - 180;
  return current + (diff < -180 ? diff + 360 : diff);
}

/**
 * Displacement Bearing calculation when compass heading is absent
 */
export function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

/**
 * Haversine distance in meters
 */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * 60 FPS requestAnimationFrame Glide Hook
 * Smoothly interpolates coordinates and rotation between GPS updates.
 */
export function useSmoothVehicleMarker(
  targetLat: number | undefined,
  targetLng: number | undefined,
  targetHeading: number | undefined,
  updateIntervalMs: number = 1500
) {
  const [coords, setCoords] = useState<[number, number] | null>(
    targetLat !== undefined && targetLng !== undefined ? [targetLat, targetLng] : null
  );
  const [heading, setHeading] = useState<number>(targetHeading || 0);

  const prevCoordsRef = useRef<[number, number] | null>(
    targetLat !== undefined && targetLng !== undefined ? [targetLat, targetLng] : null
  );
  const currentInterpolatedCoordsRef = useRef<[number, number] | null>(
    targetLat !== undefined && targetLng !== undefined ? [targetLat, targetLng] : null
  );
  const currentInterpolatedHeadingRef = useRef<number>(targetHeading || 0);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (targetLat === undefined || targetLng === undefined) {
      setCoords(null);
      prevCoordsRef.current = null;
      currentInterpolatedCoordsRef.current = null;
      return;
    }

    const endCoords: [number, number] = [targetLat, targetLng];

    // First coordinate sample: mount immediately
    if (!currentInterpolatedCoordsRef.current) {
      setCoords(endCoords);
      setHeading(targetHeading || 0);
      prevCoordsRef.current = endCoords;
      currentInterpolatedCoordsRef.current = endCoords;
      currentInterpolatedHeadingRef.current = targetHeading || 0;
      return;
    }

    const startCoords = currentInterpolatedCoordsRef.current;
    const startHeading = currentInterpolatedHeadingRef.current;

    // Calculate heading: if reported heading is 0/undefined, compute displacement bearing if moved > 1.5m
    let rawEndHeading = targetHeading;
    const distanceMoved = haversineMeters(startCoords[0], startCoords[1], endCoords[0], endCoords[1]);
    if ((!rawEndHeading || rawEndHeading === 0) && distanceMoved > 1.5) {
      rawEndHeading = calculateBearing(startCoords[0], startCoords[1], endCoords[0], endCoords[1]);
    } else if (rawEndHeading === undefined) {
      rawEndHeading = startHeading;
    }

    const endHeading = calculateShortestAngle(startHeading, rawEndHeading);

    // Filter sub-meter jitter
    if (distanceMoved < 0.35 && Math.abs(endHeading - startHeading) < 1.0) {
      return;
    }

    const startTime = performance.now();
    const duration = updateIntervalMs;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Smooth ease-out cubic
      const ease = 1 - Math.pow(1 - progress, 3);

      const curLat = startCoords[0] + (endCoords[0] - startCoords[0]) * ease;
      const curLng = startCoords[1] + (endCoords[1] - startCoords[1]) * ease;
      const curHead = startHeading + (endHeading - startHeading) * ease;

      currentInterpolatedCoordsRef.current = [curLat, curLng];
      currentInterpolatedHeadingRef.current = curHead;

      setCoords([curLat, curLng]);
      setHeading(curHead);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        prevCoordsRef.current = endCoords;
        currentInterpolatedCoordsRef.current = endCoords;
        currentInterpolatedHeadingRef.current = endHeading % 360;
      }
    };

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [targetLat, targetLng, targetHeading, updateIntervalMs]);

  return { coords, heading };
}

/**
 * 3D Vehicle Icon Generator (Uber Car / Rapido Bike)
 */
export function createVehicleIcon(L: any, heading: number = 0, vehicleType: "bike" | "car" = "bike") {
  const roundedHeading = Math.round(heading);
  return L.divIcon({
    className: "vehicle-marker-wrapper",
    html: `
      <div style="transform: rotate(${roundedHeading}deg); transform-origin: center center; transition: transform 0.25s cubic-bezier(0.2, 0, 0, 1);" 
           class="relative flex items-center justify-center w-12 h-12 select-none pointer-events-none">
        <!-- Ground Drop Shadow -->
        <div class="absolute w-8 h-8 bg-black/40 rounded-full blur-[3px] translate-y-1"></div>
        
        <!-- Vehicle 3D Top-Down Graphic -->
        <div class="relative w-10 h-10 rounded-full bg-emerald-600 border-2 border-white shadow-xl flex items-center justify-center text-white ring-2 ring-emerald-400/40">
          ${
            vehicleType === "bike"
              ? `<svg class="w-5 h-5 fill-current" viewBox="0 0 24 24">
                   <!-- Top-down motorcycle vector -->
                   <path d="M12 2a2 2 0 0 1 2 2v2.5l2 1.5V10h-8V8l2-1.5V4a2 2 0 0 1 2-2zM8 12h8v5a4 4 0 0 1-8 0v-5z"/>
                 </svg>`
              : `<svg class="w-5 h-5 fill-current" viewBox="0 0 24 24">
                   <!-- Top-down car vector -->
                   <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
                 </svg>`
          }
        </div>

        <!-- Heading Direction Indicator Pip -->
        <div class="absolute -top-1 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-b-[6px] border-b-emerald-300 drop-shadow-sm"></div>
      </div>
    `,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });
}

/**
 * Passenger Pin Generator (Pulsing Radar + Accuracy Core)
 */
export function createPassengerIcon(L: any) {
  return L.divIcon({
    className: "passenger-location-pulse",
    html: `
      <div class="relative flex items-center justify-center w-8 h-8 select-none pointer-events-none">
        <!-- Expanding Radar Wave -->
        <span class="absolute w-8 h-8 rounded-full bg-blue-500/35 animate-ping"></span>
        <span class="absolute w-6 h-6 rounded-full bg-blue-500/20"></span>
        <!-- Accuracy Dot Core -->
        <div class="relative w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-lg flex items-center justify-center ring-2 ring-blue-400/50">
          <div class="w-1.5 h-1.5 rounded-full bg-white"></div>
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

/**
 * Pickup Point Pin
 */
export function createPickupIcon(L: any) {
  return L.divIcon({
    className: "pickup-marker-container",
    html: `
      <div class="flex flex-col items-center select-none">
        <div class="bg-emerald-600 text-white px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-lg tracking-wider uppercase flex items-center gap-1 border border-white/90">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-200"></span>
          PICKUP
        </div>
        <div class="w-3 h-3 rounded-full bg-emerald-600 border-2 border-white shadow-md -mt-0.5"></div>
        <div class="w-0.5 h-2 bg-emerald-600"></div>
      </div>
    `,
    iconSize: [70, 36],
    iconAnchor: [35, 34],
  });
}

/**
 * Destination Point Pin
 */
export function createDropoffIcon(L: any) {
  return L.divIcon({
    className: "dest-marker-container",
    html: `
      <div class="flex flex-col items-center select-none">
        <div class="bg-rose-600 text-white px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-lg tracking-wider uppercase flex items-center gap-1 border border-white/90">
          <span class="w-1.5 h-1.5 rounded-full bg-rose-200"></span>
          DROPOFF
        </div>
        <div class="w-3 h-3 rounded-full bg-rose-600 border-2 border-white shadow-md -mt-0.5"></div>
        <div class="w-0.5 h-2 bg-rose-600"></div>
      </div>
    `,
    iconSize: [75, 36],
    iconAnchor: [37.5, 34],
  });
}

/**
 * Camera Offset Math: Shift center downward in Leaflet pixel space
 * This pushes the vehicle upward so it stays dead-center in the visible top portion of mobile screen.
 */
function offsetCenter(map: any, latLng: [number, number], bottomSheetHeightPx: number = 300) {
  const targetPoint = map.project(latLng, map.getZoom());
  const offsetPoint = targetPoint.add([0, bottomSheetHeightPx / 2.2]);
  return map.unproject(offsetPoint, map.getZoom());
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
  vehicleType = "bike",
  mapSkin = "voyager",
  className = "h-full w-full",
  onRefreshRoute,
}: LiveRideMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);
  const [mapError, setMapError] = useState("");

  const mapInstanceRef = useRef<any>(null);
  const [isFollowingDriver, setIsFollowingDriver] = useState(true);

  // 60fps RequestAnimationFrame marker glide & shortest-path heading
  const { coords: animDriverCoords, heading: animHeading } = useSmoothVehicleMarker(
    driverLocation?.latitude,
    driverLocation?.longitude,
    driverLocation?.heading,
    1500
  );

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
      .catch(() => {
        if (live) setMapError("Map tiles could not load. Live telemetry remains active.");
      });

    return () => {
      live = false;
    };
  }, []);

  // Dynamic Route Carving: As driver moves, split route into traveled and remaining
  const { traveledRoute, remainingRoute } = useMemo(() => {
    if (!routeCoordinates || routeCoordinates.length < 2 || !animDriverCoords) {
      return { traveledRoute: [], remainingRoute: routeCoordinates || [] };
    }

    // Find closest index in route to animated driver coords
    let closestIndex = -1;
    let minDistance = Infinity;

    for (let i = 0; i < routeCoordinates.length; i++) {
      const dist = haversineMeters(
        animDriverCoords[0],
        animDriverCoords[1],
        routeCoordinates[i][0],
        routeCoordinates[i][1]
      );
      if (dist < minDistance) {
        minDistance = dist;
        closestIndex = i;
      }
    }

    // If driver is within 400m of route, carve traveled portion
    if (closestIndex > 0 && minDistance < 400) {
      const traveled = routeCoordinates.slice(0, closestIndex + 1);
      const remaining: [number, number][] = [
        [animDriverCoords[0], animDriverCoords[1]],
        ...routeCoordinates.slice(closestIndex + 1),
      ];
      return { traveledRoute: traveled, remainingRoute: remaining };
    }

    return { traveledRoute: [], remainingRoute: routeCoordinates };
  }, [routeCoordinates, animDriverCoords]);

  // Passenger walking distance to pickup point (Rapido feature)
  const walkingToPickupDistance = useMemo(() => {
    if (!passengerLocation || !source) return null;
    const dist = haversineMeters(
      passengerLocation.latitude,
      passengerLocation.longitude,
      source.lat,
      source.lng
    );
    return dist;
  }, [passengerLocation, source]);

  // Recenter handler
  const handleRecenter = useCallback(() => {
    setIsFollowingDriver(true);
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (animDriverCoords) {
      const target = offsetCenter(map, animDriverCoords, bottomOffsetPx);
      map.flyTo(target, Math.max(map.getZoom(), 16), { animate: true, duration: 0.8 });
    } else if (remainingRoute.length > 1) {
      map.fitBounds(remainingRoute, {
        paddingTopLeft: [60, 40],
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
          paddingTopLeft: [60, 40],
          paddingBottomRight: [40, bottomOffsetPx + 40],
          maxZoom: 15,
        }
      );
    }
  }, [animDriverCoords, bottomOffsetPx, remainingRoute, source, destination]);

  // Auto-follow driver smoothly
  useEffect(() => {
    if (!isFollowingDriver || !animDriverCoords || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    try {
      const target = offsetCenter(map, animDriverCoords, bottomOffsetPx);
      map.panTo(target, { animate: true, duration: 0.6 });
    } catch {
      // Safe pan
    }
  }, [animDriverCoords, isFollowingDriver, bottomOffsetPx]);

  if (!mounted || !LInstance || !ReactLeaflet) {
    return (
      <div className={`${className} flex flex-col items-center justify-center bg-slate-950 text-slate-400 p-6`}>
        <div className="relative flex h-12 w-12 mb-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"></span>
          <span className="relative inline-flex rounded-full h-12 w-12 bg-emerald-500/20 border border-emerald-500/40 items-center justify-center">
            <Navigation className="h-6 w-6 text-emerald-400 animate-spin" />
          </span>
        </div>
        <p className="text-sm font-semibold text-slate-200">Loading High-Precision Live Map…</p>
        <p className="text-xs text-slate-500 mt-1">Establishing 60fps vector stream</p>
      </div>
    );
  }

  const { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } = ReactLeaflet;

  // Icons
  const vehicleIcon = animDriverCoords
    ? createVehicleIcon(LInstance, animHeading, vehicleType)
    : null;
  const passengerIcon = createPassengerIcon(LInstance);
  const pickupIcon = createPickupIcon(LInstance);
  const dropoffIcon = createDropoffIcon(LInstance);

  const defaultCenter: [number, number] = animDriverCoords
    ? animDriverCoords
    : source
      ? [source.lat, source.lng]
      : [22.9975, 72.4888];

  function MapController() {
    const map = useMap();
    useEffect(() => {
      mapInstanceRef.current = map;

      // Handle user manual gesture to pause auto-follow
      const onUserInteraction = () => {
        setIsFollowingDriver(false);
      };

      map.on("dragstart", onUserInteraction);
      map.on("movestart", (e: any) => {
        if (e.originalEvent) onUserInteraction();
      });

      // Initial Framing
      try {
        if (passengerLocation && animDriverCoords) {
          // Frame both passenger and driver before pickup
          map.fitBounds(
            [
              [passengerLocation.latitude, passengerLocation.longitude],
              [animDriverCoords[0], animDriverCoords[1]],
            ],
            {
              paddingTopLeft: [70, 40],
              paddingBottomRight: [40, bottomOffsetPx + 40],
              maxZoom: 16,
            }
          );
        } else if (routeCoordinates && routeCoordinates.length > 1) {
          map.fitBounds(routeCoordinates, {
            paddingTopLeft: [60, 40],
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
              paddingTopLeft: [60, 40],
              paddingBottomRight: [40, bottomOffsetPx + 40],
              maxZoom: 15,
            }
          );
        }
      } catch {
        // Safe
      }

      const timer = setTimeout(() => {
        map.invalidateSize();
      }, 250);

      return () => {
        clearTimeout(timer);
        map.off("dragstart", onUserInteraction);
      };
    }, [map]);

    // Re-invalidate size whenever mobile bottom sheet height changes
    useEffect(() => {
      if (map) {
        const timer = setTimeout(() => map.invalidateSize(), 150);
        return () => clearTimeout(timer);
      }
    }, [map, bottomOffsetPx]);

    return null;
  }

  // High-visibility OpenStreetMap Humanitarian tile layer (100% Free, Zero Key, No Watermark)
  const tileUrl = "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png";

  return (
    <div className={`${className} relative overflow-hidden bg-slate-950 select-none`}>
      {/* Recenter on Captain / Follow Floating Action Pill */}
      {!isFollowingDriver && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[400] animate-in fade-in slide-in-from-top-2 duration-200">
          <Button
            size="sm"
            onClick={handleRecenter}
            className="rounded-full bg-slate-950/95 text-white hover:bg-slate-900 shadow-2xl border border-emerald-500/50 backdrop-blur-md px-4 py-2 h-9 text-xs font-bold flex items-center gap-2 ring-2 ring-emerald-500/20"
          >
            <Navigation className="h-3.5 w-3.5 text-emerald-400" />
            Recenter on Captain
          </Button>
        </div>
      )}

      {/* Floating GPS Freshness Ribbon */}
      <div className="absolute top-4 right-4 z-[400] pointer-events-none">
        <div className="flex items-center gap-2 rounded-full bg-slate-950/90 px-3 py-1.5 text-[11px] font-semibold text-slate-200 shadow-xl border border-slate-800/80 backdrop-blur-md">
          {trackingActive && !isStale ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-emerald-400 font-extrabold tracking-wide">LIVE GPS</span>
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
        zoom={15}
        scrollWheelZoom={true}
        zoomControl={false}
        style={{ height: "100%", width: "100%", zIndex: 1 }}
      >
        {/* OpenStreetMap Humanitarian Free High-Visibility Tiles (No API Key Required) */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url={tileUrl}
          maxZoom={19}
        />

        {/* Dynamic Route Carving: Traveled road carved/dimmed */}
        {traveledRoute && traveledRoute.length > 1 && (
          <Polyline
            positions={traveledRoute}
            pathOptions={{
              color: "#64748b",
              weight: 4,
              opacity: 0.35,
              dashArray: "4, 6",
              lineCap: "round",
              lineJoin: "round",
            }}
          />
        )}

        {/* Dual-Layer Glowing Polyline: Remaining active road */}
        {remainingRoute && remainingRoute.length > 1 && (
          <>
            {/* Outer Glow / Deep Casing */}
            <Polyline
              positions={remainingRoute}
              pathOptions={{
                color: "#0f172a",
                weight: 9,
                opacity: 0.75,
                lineCap: "round",
                lineJoin: "round",
              }}
            />
            {/* Inner Vibrant Active Line (Rapido Emerald / Uber Cyan) */}
            <Polyline
              positions={remainingRoute}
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

        {/* Rapido Feature: Walking Dash Line from Passenger GPS to Pickup Point */}
        {passengerLocation &&
          source &&
          walkingToPickupDistance !== null &&
          walkingToPickupDistance > 15 &&
          walkingToPickupDistance < 2000 && (
            <Polyline
              positions={[
                [passengerLocation.latitude, passengerLocation.longitude],
                [source.lat, source.lng],
              ]}
              pathOptions={{
                color: "#3b82f6",
                weight: 3,
                dashArray: "6, 8",
                opacity: 0.85,
                lineCap: "round",
              }}
            />
          )}

        {/* Pickup Marker */}
        {source && (
          <Marker position={[source.lat, source.lng]} icon={pickupIcon}>
            <Popup>
              <div className="text-xs font-bold text-emerald-700">
                Pickup Point: {source.label || "Campus Pickup"}
                {walkingToPickupDistance !== null && walkingToPickupDistance > 15 && (
                  <div className="text-[11px] font-normal text-slate-600 mt-0.5 flex items-center gap-1">
                    <Footprints className="h-3 w-3 text-blue-500" />
                    ~{Math.round(walkingToPickupDistance)}m walk from your location
                  </div>
                )}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Destination Marker */}
        {destination && (
          <Marker position={[destination.lat, destination.lng]} icon={dropoffIcon}>
            <Popup>
              <div className="text-xs font-bold text-rose-700">
                Dropoff: {destination.label || "Destination"}
              </div>
            </Popup>
          </Marker>
        )}

        {/* Passenger Halo Pin with Pulsing Radar + Accuracy Circle */}
        {passengerLocation && (
          <>
            <Marker
              position={[passengerLocation.latitude, passengerLocation.longitude]}
              icon={passengerIcon}
            >
              <Popup>
                <div className="text-xs font-bold text-blue-600">
                  📍 You (Current Device GPS)
                  {walkingToPickupDistance !== null && walkingToPickupDistance > 15 && (
                    <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                      {Math.round(walkingToPickupDistance)}m away from pickup
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
            {passengerLocation.accuracyMeters && passengerLocation.accuracyMeters < 150 && (
              <Circle
                center={[passengerLocation.latitude, passengerLocation.longitude]}
                radius={passengerLocation.accuracyMeters}
                pathOptions={{
                  color: "#3b82f6",
                  fillColor: "#60a5fa",
                  fillOpacity: 0.12,
                  weight: 1,
                }}
              />
            )}
          </>
        )}

        {/* Driver 3D Vehicle Marker with 60fps Gliding & Shortest-Path Heading */}
        {animDriverCoords && vehicleIcon && (
          <Marker position={animDriverCoords} icon={vehicleIcon}>
            <Popup>
              <div className="text-xs font-bold text-slate-900">
                {vehicleType === "bike" ? "🏍️ Captain on Bike" : "🚗 Driver en route"}
                {driverLocation?.label && (
                  <div className="text-emerald-700 font-semibold">{driverLocation.label}</div>
                )}
                {driverLocation?.speed !== undefined && driverLocation.speed > 0 && (
                  <div className="text-[11px] font-normal text-slate-500 mt-0.5">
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
