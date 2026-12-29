import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Navigation,
  Compass,
  AlertCircle,
  RefreshCw,
  Eye,
  MapPin,
  Footprints,
  Gauge,
  Phone,
  Radio,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { OWN_MOVE } from "@/lib/map-moves";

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
  vehicleModel?: string;
  driverName?: string;
  rideStatus?:
    | "pending"
    | "scheduled"
    | "confirmed"
    | "ongoing"
    | "in_progress"
    | "completed"
    | "cancelled"
    | string;
  onCallDriver?: () => void;
  onSOS?: () => void;
  onBack?: () => void;
  onShare?: () => void;
  onRefresh?: () => void;
  boardingPin?: string;
  mapSkin?: "voyager" | "dark" | "positron";
  className?: string;
  onRefreshRoute?: () => void;
  /** Road-route distance/ETA to the drop that the page also shows (N48: one set of numbers per screen). */
  roadEstimate?: { distanceKm: number; minutes: number } | null;
  /** Header texts while there is no live driver position to show. */
  statusHeadline?: string;
  statusText?: string;
  /** The ride is over for this student: no live controls. */
  ended?: boolean;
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
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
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
 * Total cumulative distance along an array of polyline vertices [lat, lng]
 */
export function calculatePolylineDistanceMeters(polyline: [number, number][]): number {
  if (!polyline || polyline.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < polyline.length - 1; i++) {
    total += haversineMeters(
      polyline[i][0],
      polyline[i][1],
      polyline[i + 1][0],
      polyline[i + 1][1],
    );
  }
  return total;
}

export interface SnappedLocation {
  lat: number;
  lng: number;
  segmentIndex: number;
  segmentBearing: number;
  distanceToRoadMeters: number;
  isSnapped: boolean;
}

/**
 * High-Performance Vector Road Snapping (Uber/Rapido Map-Matching)
 * Orthogonally projects raw GPS onto the nearest street segment within 55m.
 */
export function snapPointToPolyline(
  lat: number,
  lng: number,
  polyline: [number, number][],
  maxSnapDistanceMeters: number = 55,
): SnappedLocation {
  if (!polyline || polyline.length < 2) {
    return {
      lat,
      lng,
      segmentIndex: 0,
      segmentBearing: 0,
      distanceToRoadMeters: 0,
      isSnapped: false,
    };
  }

  let minDistance = Infinity;
  let bestPoint: [number, number] = [lat, lng];
  let bestBearing = 0;
  let bestIndex = 0;

  const latFactor = 111320;
  const lngFactor = 111320 * Math.cos((lat * Math.PI) / 180);
  const px = lng * lngFactor;
  const py = lat * latFactor;

  for (let i = 0; i < polyline.length - 1; i++) {
    const p1 = polyline[i];
    const p2 = polyline[i + 1];

    const x1 = p1[1] * lngFactor;
    const y1 = p1[0] * latFactor;
    const x2 = p2[1] * lngFactor;
    const y2 = p2[0] * latFactor;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;

    let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));

    const projLng = (x1 + t * dx) / lngFactor;
    const projLat = (y1 + t * dy) / latFactor;

    const dist = haversineMeters(lat, lng, projLat, projLng);
    if (dist < minDistance) {
      minDistance = dist;
      bestPoint = [projLat, projLng];
      bestBearing = calculateBearing(p1[0], p1[1], p2[0], p2[1]);
      bestIndex = i;
    }
  }

  const isSnapped = minDistance <= maxSnapDistanceMeters;
  return {
    lat: isSnapped ? bestPoint[0] : lat,
    lng: isSnapped ? bestPoint[1] : lng,
    segmentIndex: bestIndex,
    segmentBearing: bestBearing,
    distanceToRoadMeters: minDistance,
    isSnapped,
  };
}

/**
 * Interpolates smooth position and heading along multiple polyline waypoints
 */
function interpolateAlongWaypoints(
  waypoints: [number, number][],
  progress: number,
): { coord: [number, number]; heading: number } {
  if (waypoints.length === 1) return { coord: waypoints[0], heading: 0 };
  const dists: number[] = [];
  let totalDist = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = haversineMeters(
      waypoints[i][0],
      waypoints[i][1],
      waypoints[i + 1][0],
      waypoints[i + 1][1],
    );
    dists.push(d);
    totalDist += d;
  }
  if (totalDist === 0) return { coord: waypoints[0], heading: 0 };
  const targetDist = progress * totalDist;
  let accumulated = 0;
  for (let i = 0; i < dists.length; i++) {
    if (accumulated + dists[i] >= targetDist || i === dists.length - 1) {
      const segRatio = dists[i] === 0 ? 0 : (targetDist - accumulated) / dists[i];
      const lat = waypoints[i][0] + (waypoints[i + 1][0] - waypoints[i][0]) * segRatio;
      const lng = waypoints[i][1] + (waypoints[i + 1][1] - waypoints[i][1]) * segRatio;
      const heading = calculateBearing(
        waypoints[i][0],
        waypoints[i][1],
        waypoints[i + 1][0],
        waypoints[i + 1][1],
      );
      return { coord: [lat, lng], heading };
    }
    accumulated += dists[i];
  }
  return { coord: waypoints[waypoints.length - 1], heading: 0 };
}

/**
 * 60 FPS requestAnimationFrame Glide Hook with Vector Road Snapping & Curve Navigation
 * Smoothly interpolates coordinates and rotation along the true road polyline.
 */
export function useSmoothVehicleMarker(
  targetLat: number | undefined,
  targetLng: number | undefined,
  targetHeading: number | undefined,
  routeCoordinates?: [number, number][],
  targetSpeed?: number,
  updateIntervalMs: number = 1500,
) {
  const [coords, setCoords] = useState<[number, number] | null>(
    targetLat !== undefined && targetLng !== undefined ? [targetLat, targetLng] : null,
  );
  const [heading, setHeading] = useState<number>(targetHeading || 0);

  const prevCoordsRef = useRef<[number, number] | null>(
    targetLat !== undefined && targetLng !== undefined ? [targetLat, targetLng] : null,
  );
  const currentInterpolatedCoordsRef = useRef<[number, number] | null>(
    targetLat !== undefined && targetLng !== undefined ? [targetLat, targetLng] : null,
  );
  const currentInterpolatedHeadingRef = useRef<number>(targetHeading || 0);
  const prevSnappedIndexRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (targetLat === undefined || targetLng === undefined) {
      setCoords(null);
      prevCoordsRef.current = null;
      currentInterpolatedCoordsRef.current = null;
      return;
    }

    // Road snap projection
    const snapped = snapPointToPolyline(targetLat, targetLng, routeCoordinates || [], 55);
    const endCoords: [number, number] = [snapped.lat, snapped.lng];

    // First coordinate sample: mount immediately
    if (!currentInterpolatedCoordsRef.current) {
      setCoords(endCoords);
      const initHeading = snapped.isSnapped ? snapped.segmentBearing : targetHeading || 0;
      setHeading(initHeading);
      prevCoordsRef.current = endCoords;
      currentInterpolatedCoordsRef.current = endCoords;
      currentInterpolatedHeadingRef.current = initHeading;
      prevSnappedIndexRef.current = snapped.segmentIndex;
      return;
    }

    const startCoords = currentInterpolatedCoordsRef.current;
    const startHeading = currentInterpolatedHeadingRef.current;

    // Calculate heading: if snapped, derive from road direction; blend with GPS heading if moving fast
    let rawEndHeading = snapped.isSnapped ? snapped.segmentBearing : targetHeading;
    const distanceMoved = haversineMeters(
      startCoords[0],
      startCoords[1],
      endCoords[0],
      endCoords[1],
    );

    if (snapped.isSnapped) {
      if (
        targetHeading !== undefined &&
        targetHeading > 0 &&
        targetSpeed !== undefined &&
        targetSpeed > 15
      ) {
        // Blend 75% road lane vector + 25% compass
        const shortest = calculateShortestAngle(snapped.segmentBearing, targetHeading);
        rawEndHeading = (snapped.segmentBearing * 0.75 + shortest * 0.25) % 360;
      } else {
        rawEndHeading = snapped.segmentBearing;
      }
    } else {
      if ((!rawEndHeading || rawEndHeading === 0) && distanceMoved > 1.5) {
        rawEndHeading = calculateBearing(
          startCoords[0],
          startCoords[1],
          endCoords[0],
          endCoords[1],
        );
      } else if (rawEndHeading === undefined) {
        rawEndHeading = startHeading;
      }
    }

    const endHeading = calculateShortestAngle(startHeading, rawEndHeading);

    // Filter sub-meter jitter
    if (distanceMoved < 0.35 && Math.abs(endHeading - startHeading) < 1.0) {
      return;
    }

    // Build waypoint chain for polyline traversal around road curves
    let waypoints: [number, number][] = [startCoords];
    if (
      snapped.isSnapped &&
      routeCoordinates &&
      routeCoordinates.length > 2 &&
      snapped.segmentIndex >= prevSnappedIndexRef.current &&
      snapped.segmentIndex - prevSnappedIndexRef.current <= 6
    ) {
      for (let i = prevSnappedIndexRef.current + 1; i <= snapped.segmentIndex; i++) {
        if (routeCoordinates[i]) {
          waypoints.push(routeCoordinates[i]);
        }
      }
    }
    waypoints.push(endCoords);

    const startTime = performance.now();
    const duration = updateIntervalMs;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Smooth ease-out cubic
      const ease = 1 - Math.pow(1 - progress, 3);

      const interpolated = interpolateAlongWaypoints(waypoints, ease);
      const curHead = startHeading + (endHeading - startHeading) * ease;

      currentInterpolatedCoordsRef.current = interpolated.coord;
      currentInterpolatedHeadingRef.current = curHead;

      setCoords(interpolated.coord);
      setHeading(curHead);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        prevCoordsRef.current = endCoords;
        currentInterpolatedCoordsRef.current = endCoords;
        currentInterpolatedHeadingRef.current = endHeading % 360;
        prevSnappedIndexRef.current = snapped.segmentIndex;
      }
    };

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [targetLat, targetLng, targetHeading, routeCoordinates, targetSpeed, updateIntervalMs]);

  return { coords, heading };
}

/**
 * 3D Vehicle Icon Generator (Uber Car / Rapido Bike)
 */
export function createVehicleIcon(
  L: any,
  heading: number = 0,
  vehicleType: "bike" | "car" = "bike",
) {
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
function offsetCenter(
  map: any,
  latLng: [number, number],
  bottomSheetHeightPx: number = 300,
  zoom: number = map.getZoom(),
) {
  const targetPoint = map.project(latLng, zoom);
  const offsetPoint = targetPoint.add([0, bottomSheetHeightPx / 2.2]);
  return map.unproject(offsetPoint, zoom);
}

/**
 * Frames the map once for each stage of what is known, and only until the person moves it.
 * Not declared inside LiveRideMap: it would then start again, and reset the view, on every render.
 */
function MapController({
  useMap,
  mapRef,
  stage,
  frame,
  following,
  onPersonMove,
  bottomOffsetPx,
}: {
  useMap: () => LeafletMap;
  mapRef: { current: LeafletMap | null };
  stage: number;
  frame: () => void;
  following: boolean;
  onPersonMove: () => void;
  bottomOffsetPx: number;
}) {
  const map = useMap();
  const framedStageRef = useRef(0);

  useEffect(() => {
    mapRef.current = map;
    map.on("movestart", onPersonMove);
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      clearTimeout(timer);
      map.off("movestart", onPersonMove);
    };
  }, [map, mapRef, onPersonMove]);

  useEffect(() => {
    const framed = framedStageRef.current;
    if (stage <= framed) return;
    framedStageRef.current = stage;
    // The first points always show, also when the person moved the still empty map.
    if (following || framed === 0) frame();
  }, [stage, frame, following]);

  // Re-invalidate size whenever mobile bottom sheet height changes
  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(timer);
  }, [map, bottomOffsetPx]);

  return null;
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
  vehicleModel,
  driverName,
  rideStatus = "scheduled",
  onCallDriver,
  onSOS,
  onBack,
  onShare,
  onRefresh,
  boardingPin,
  mapSkin = "voyager",
  className = "h-full w-full",
  onRefreshRoute,
  roadEstimate = null,
  statusHeadline = "Waiting for driver location",
  statusText = "The driver hasn't shared a live location yet.",
  ended = false,
}: LiveRideMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);
  const [mapError, setMapError] = useState("");

  const mapInstanceRef = useRef<any>(null);
  const [isFollowingDriver, setIsFollowingDriver] = useState(true);

  // 60fps RequestAnimationFrame marker glide with vector road snapping & curve navigation
  const { coords: animDriverCoords, heading: animHeading } = useSmoothVehicleMarker(
    driverLocation?.latitude,
    driverLocation?.longitude,
    driverLocation?.heading,
    routeCoordinates,
    driverLocation?.speed,
    1500,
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
          iconRetinaUrl:
            "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
          iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
          shadowUrl:
            "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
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
        routeCoordinates[i][1],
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

  const currentSpeed = driverLocation?.speed ?? 0;
  const isTripOngoing = rideStatus === "ongoing" || rideStatus === "in_progress";

  // Uber-Grade Dynamic Live ETA & Progress Telemetry
  const etaInfo = useMemo(() => {
    const target = isTripOngoing ? destination : source || destination;

    if (!animDriverCoords) {
      return {
        headline: statusHeadline,
        distanceText: null,
        subtext: statusText,
        progressPercent: 0,
        isArrived: false,
      };
    }

    let remMeters = 0;
    if (remainingRoute && remainingRoute.length > 1) {
      remMeters = calculatePolylineDistanceMeters(remainingRoute);
    } else if (target) {
      remMeters =
        haversineMeters(animDriverCoords[0], animDriverCoords[1], target.lat, target.lng) * 1.35;
    }

    let totalMeters = 0;
    if (routeCoordinates && routeCoordinates.length > 1) {
      totalMeters = calculatePolylineDistanceMeters(routeCoordinates);
    }
    if (totalMeters === 0) totalMeters = Math.max(remMeters, 1000);

    const progressPercent = Math.max(
      5,
      Math.min(100, Math.round(((totalMeters - remMeters) / totalMeters) * 100)),
    );

    const effectiveSpeedKmH = currentSpeed > 8 ? Math.max(currentSpeed, 15) : 24;
    const metersPerMinute = (effectiveSpeedKmH * 1000) / 60;
    // N48: during the trip, use the page's road-route estimate (the same numbers as its trip card) so the
    // rider never sees two different distances or ETAs on one screen.
    const useRoad =
      isTripOngoing &&
      !!roadEstimate &&
      Number.isFinite(roadEstimate.distanceKm) &&
      Number.isFinite(roadEstimate.minutes);
    if (useRoad) remMeters = roadEstimate!.distanceKm * 1000;
    const minutes = useRoad
      ? Math.max(1, Math.round(roadEstimate!.minutes))
      : Math.max(1, Math.round(remMeters / metersPerMinute));

    let headline = "";
    if (remMeters < 75) {
      headline = isTripOngoing ? "Arrived at Dropoff" : "Arrived at Pickup";
    } else {
      headline = minutes <= 1 ? "Arriving in 1 min" : `Arriving in ${minutes} min`;
    }

    const distanceText =
      remMeters < 1000 ? `${Math.round(remMeters)} m` : `${(remMeters / 1000).toFixed(1)} km`;

    const subtext = isTripOngoing
      ? `En route to ${destination?.label || "Campus Destination"}`
      : `${driverName ? `${driverName} is approaching` : "Approaching"} ${source?.label || "Pickup Point"}`;

    return {
      headline,
      distanceText,
      subtext,
      progressPercent,
      remainingMeters: remMeters,
      minutes,
      isArrived: remMeters < 75,
    };
  }, [
    statusHeadline,
    statusText,
    isTripOngoing,
    destination,
    source,
    animDriverCoords,
    remainingRoute,
    routeCoordinates,
    currentSpeed,
    driverName,
    roadEstimate,
  ]);

  const trafficText = useMemo(() => {
    if (currentSpeed >= 28) return "Clear Traffic Flow";
    if (currentSpeed >= 12) return "Moderate Flow";
    if (currentSpeed > 0) return "Slow Moving / Signals";
    return "Stationary / Waiting";
  }, [currentSpeed]);

  // Passenger walking distance to pickup point (Rapido feature)
  const walkingToPickupDistance = useMemo(() => {
    if (!passengerLocation || !source) return null;
    const dist = haversineMeters(
      passengerLocation.latitude,
      passengerLocation.longitude,
      source.lat,
      source.lng,
    );
    return dist;
  }, [passengerLocation, source]);

  // What there is to frame: 1 = pickup and drop, 2 = the road route, 3 = the student and the driver
  const frameStage =
    passengerLocation && animDriverCoords
      ? 3
      : routeCoordinates.length > 1
        ? 2
        : source && destination
          ? 1
          : 0;

  const frameTrip = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const view = { ...OWN_MOVE, paddingBottomRight: [40, bottomOffsetPx + 40] };
    try {
      if (passengerLocation && animDriverCoords) {
        // Frame both passenger and driver before pickup
        map.fitBounds(
          [[passengerLocation.latitude, passengerLocation.longitude], animDriverCoords],
          { ...view, paddingTopLeft: [70, 40], maxZoom: 16 },
        );
      } else if (routeCoordinates.length > 1) {
        map.fitBounds(routeCoordinates, { ...view, paddingTopLeft: [60, 40], maxZoom: 16 });
      } else if (source && destination) {
        map.fitBounds(
          [
            [source.lat, source.lng],
            [destination.lat, destination.lng],
          ],
          { ...view, paddingTopLeft: [60, 40], maxZoom: 15 },
        );
      }
    } catch {
      // Safe
    }
  }, [animDriverCoords, bottomOffsetPx, destination, passengerLocation, routeCoordinates, source]);

  const pauseFollowing = useCallback(() => setIsFollowingDriver(false), []);

  // Recenter handler
  const handleRecenter = useCallback(() => {
    setIsFollowingDriver(true);
    const map = mapInstanceRef.current;
    if (map && animDriverCoords) {
      const zoom = Math.max(map.getZoom(), 16);
      map.setView(offsetCenter(map, animDriverCoords, bottomOffsetPx, zoom), zoom, { ...OWN_MOVE });
    } else {
      frameTrip();
    }
  }, [animDriverCoords, bottomOffsetPx, frameTrip]);

  // Auto-follow driver smoothly
  useEffect(() => {
    if (!isFollowingDriver || !animDriverCoords || !mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    try {
      const target = offsetCenter(map, animDriverCoords, bottomOffsetPx);
      map.panTo(target, { animate: true, duration: 0.6, ...OWN_MOVE.pan });
    } catch {
      // Safe pan
    }
  }, [animDriverCoords, isFollowingDriver, bottomOffsetPx]);

  if (!mounted || !LInstance || !ReactLeaflet) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-slate-950 text-slate-400 p-6`}
      >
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

  // High-visibility OpenStreetMap Humanitarian tile layer (100% Free, Zero Key, No Watermark)
  const tileUrl = "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png";

  return (
    <div className={`${className} relative overflow-hidden bg-slate-950 select-none`}>
      {/* Flagship Uber-Grade Floating Live ETA Pill & Telemetry HUD */}
      <div className="absolute top-[calc(var(--sat,0px)+0.75rem)] left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-[400] pointer-events-auto transition-all duration-300">
        <div className="rounded-2xl border border-white/20 bg-slate-950/95 shadow-2xl p-3 text-white ring-1 ring-black/50">
          <div className="flex items-center justify-between gap-2">
            {/* Left: Back button (if onBack) + Animated Status Pulse & ETA Headline */}
            <div className="flex flex-1 items-center gap-2 min-w-0">
              {onBack && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={onBack}
                  className="h-11 w-11 min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white shrink-0 -ml-1 active:scale-95 touch-manipulation"
                  aria-label="Back"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              )}
              <div className="relative flex h-3 w-3 shrink-0">
                {trackingActive && !isStale && animDriverCoords ? (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border border-white/60"></span>
                  </>
                ) : ended ? (
                  <span className="h-3 w-3 rounded-full bg-slate-500 border border-white/40"></span>
                ) : (
                  <span className="h-3 w-3 rounded-full bg-amber-500 animate-pulse border border-white/40"></span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5 flex-nowrap">
                  <span className="min-w-0 truncate text-sm font-black tracking-tight text-white leading-tight">
                    {etaInfo.headline}
                  </span>
                  {etaInfo.distanceText && (
                    <span className="text-xs font-bold text-emerald-400 shrink-0">
                      ({etaInfo.distanceText})
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-300 truncate mt-1 font-medium">
                  {etaInfo.subtext}
                </p>
              </div>
            </div>

            {/* Right: Actions & Recenter / Quick Action */}
            <div className="flex items-center gap-1.5 shrink-0">
              {ended ? null : !isFollowingDriver ? (
                <Button
                  size="sm"
                  onClick={handleRecenter}
                  className="h-8 px-2.5 text-[11px] font-bold rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-md active:scale-95 transition-all flex items-center gap-1"
                >
                  <Navigation className="h-3 w-3 fill-slate-950" />
                  Recenter
                </Button>
              ) : (
                <div className="flex items-center gap-1">
                  {onCallDriver && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={onCallDriver}
                      className="h-8 w-8 rounded-xl text-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95"
                      title="Call Driver"
                    >
                      <Phone className="h-4 w-4" />
                    </Button>
                  )}
                  {onShare && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={onShare}
                      className="h-8 w-8 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 active:scale-95"
                      title="Share Tracking"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Speed and trip progress: only while a driver position is shown */}
          {animDriverCoords && (
            <>
              <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-3 w-3 text-emerald-400" />
                  <span className="text-slate-300 font-semibold">{trafficText}</span>
                  {currentSpeed > 0 && <span>· {Math.round(currentSpeed)} km/h</span>}
                </span>

                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  {isStale ? "Location not updated recently" : "Live location"}
                </span>
              </div>

              {/* Uber-Style Hairline Gradient Trip Progress Bar */}
              <div className="mt-2 w-full bg-slate-800/80 rounded-full h-1 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 h-full rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${Math.min(100, Math.max(5, etaInfo.progressPercent))}%` }}
                />
              </div>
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
                    <Footprints className="h-3 w-3 text-blue-500" />~
                    {Math.round(walkingToPickupDistance)}m walk from your location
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
                  Your Location (Live GPS)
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
                {vehicleType === "bike" ? "Two-Wheeler En Route" : "Driver En Route"}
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

        <MapController
          useMap={useMap}
          mapRef={mapInstanceRef}
          stage={frameStage}
          frame={frameTrip}
          following={isFollowingDriver}
          onPersonMove={pauseFollowing}
          bottomOffsetPx={bottomOffsetPx}
        />
      </MapContainer>
    </div>
  );
}
