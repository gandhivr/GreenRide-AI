import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  snapPointToPolyline,
  calculateBearing,
  haversineMeters,
  calculateShortestAngle,
} from "@/components/map/LiveRideMap";
import { OWN_MOVE } from "@/lib/map-moves";

export interface GeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface AvailableDriverMarker {
  rideId: string;
  driverId: string;
  driverName: string;
  driverPhone?: string;
  driverRating?: number;
  vehicleType: "car" | "bike";
  vehicleModel?: string;
  vehicleColor?: string;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  availableSeats: number;
  pricePerSeat?: number;
  distanceToPickupKm?: number;
  etaMinutes?: number;
  source?: { address?: string; coords?: [number, number] };
  destination?: { address?: string; coords?: [number, number] };
  rideStatus?: string;
  isLiveGps?: boolean;
}

export interface GeoMapProps {
  density?: { lat: number; lng: number; count: number }[];
  source?: GeoPoint;
  destination?: GeoPoint;
  driverLocation?: GeoPoint;
  passengerLocations?: GeoPoint[];
  availableDrivers?: AvailableDriverMarker[];
  onSelectDriver?: (driver: AvailableDriverMarker) => void;
  selectedDriverId?: string;
  routeCoordinates?: [number, number][]; // [lat, lng] road polyline points from Geoapify
  className?: string;
  zoom?: number;
  showRecenterButton?: boolean;
  /** Driver popup wording: 'passenger' (default, rating/ETA/pickup) or 'admin' (operational, no booking cues). */
  driverPopupVariant?: "passenger" | "admin";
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createPassengerMarkerIcon(L: any, label?: string) {
  const safeLabel = escapeHtml(label || "Rider");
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
          ${safeLabel}
        </div>
      </div>
    `,
    iconSize: [64, 46],
    iconAnchor: [32, 22],
  });
}

function createUberStyleVehicleIcon(
  L: any,
  driver: AvailableDriverMarker,
  heading: number = 0,
  isSelected: boolean = false,
) {
  const isBike = driver.vehicleType === "bike";
  const roundedHeading = Math.round(heading || driver.heading || 0);

  const carColor =
    driver.vehicleColor && driver.vehicleColor.toLowerCase().includes("white")
      ? "#f8fafc"
      : driver.vehicleColor && driver.vehicleColor.toLowerCase().includes("blue")
        ? "#0284c7"
        : driver.vehicleColor && driver.vehicleColor.toLowerCase().includes("red")
          ? "#dc2626"
          : "#0f172a";

  const carBorder = carColor === "#f8fafc" ? "#94a3b8" : "#020617";
  const carHood = carColor === "#f8fafc" ? "#e2e8f0" : "#1e293b";
  const carRoof = carColor === "#f8fafc" ? "#cbd5e1" : "#090d16";

  const carSvg = `
    <div style="position:relative; width:44px; height:68px; display:flex; align-items:center; justify-content:center;">
      <div style="position:absolute; top:-24px; left:50%; transform:translateX(-50%); width:46px; height:34px; background:radial-gradient(ellipse at 50% 100%, rgba(254, 240, 138, 0.45) 0%, rgba(254, 240, 138, 0.18) 50%, rgba(254, 240, 138, 0) 80%); clip-path:polygon(32% 100%, 68% 100%, 100% 0%, 0% 0%); pointer-events:none;"></div>
      <div style="position:absolute; inset:6px 6px; background:rgba(0,0,0,0.55); filter:blur(4px); border-radius:10px; transform:translateY(3px);"></div>
      <svg width="34" height="56" viewBox="0 0 34 56" fill="none" style="filter: drop-shadow(0 2px 6px rgba(0,0,0,0.45)); position:relative; z-index:2;">
        <rect x="0" y="9" width="3.5" height="9" rx="1.5" fill="#0f172a" />
        <rect x="30.5" y="9" width="3.5" height="9" rx="1.5" fill="#0f172a" />
        <rect x="0" y="38" width="3.5" height="9" rx="1.5" fill="#0f172a" />
        <rect x="30.5" y="38" width="3.5" height="9" rx="1.5" fill="#0f172a" />
        <path d="M4 12C4 6.5 7.5 2 17 2C26.5 2 30 6.5 30 12V44C30 48.5 26.5 52 17 52C7.5 52 4 48.5 4 44V12Z" fill="${carColor}" stroke="${carBorder}" stroke-width="1.2" />
        <path d="M5.5 13.5C5.5 8.5 8.5 4 17 4C25.5 4 28.5 8.5 28.5 13.5V16.5H5.5V13.5Z" fill="${carHood}" />
        <path d="M6.5 17.5C8 15.5 11 14.5 17 14.5C23 14.5 26 15.5 27.5 17.5L26 23.5H8L6.5 17.5Z" fill="#0284c7" />
        <path d="M8.5 18L12 22.5H14L10 18H8.5Z" fill="#bae6fd" opacity="0.65" />
        <rect x="7.5" y="24" width="19" height="14" rx="3" fill="${carRoof}" />
        <rect x="9.5" y="25.5" width="15" height="11" rx="2" fill="#10b981" />
        <circle cx="17" cy="31" r="2.2" fill="#ffffff" />
        <path d="M8 39H26L27 43.5C26 44.5 22.5 45 17 45C11.5 45 8 44.5 7 43.5L8 39Z" fill="#0284c7" opacity="0.9" />
        <path d="M6 45.5C8 48 11.5 50 17 50C22.5 50 26 48 28 45.5V47C27 50 22.5 51 17 51C11.5 51 7 50 6 47V45.5Z" fill="${carHood}" />
        <rect x="0" y="18" width="4" height="5" rx="1.5" fill="${carColor}" stroke="#0f172a" stroke-width="0.8" />
        <rect x="30" y="18" width="4" height="5" rx="1.5" fill="${carColor}" stroke="#0f172a" stroke-width="0.8" />
        <path d="M6.5 4C6.5 4 8 3 11 3V5.5H7.5L6.5 4Z" fill="#fef08a" />
        <path d="M27.5 4C27.5 4 26 3 23 3V5.5H26.5L27.5 4Z" fill="#fef08a" />
        <rect x="6.5" y="49.5" width="4.5" height="2" rx="0.8" fill="#ef4444" />
        <rect x="23" y="49.5" width="4.5" height="2" rx="0.8" fill="#ef4444" />
      </svg>
    </div>
  `;

  const bikeSvg = `
    <div style="position:relative; width:36px; height:58px; display:flex; align-items:center; justify-content:center;">
      <div style="position:absolute; top:-20px; left:50%; transform:translateX(-50%); width:34px; height:28px; background:radial-gradient(ellipse at 50% 100%, rgba(254, 240, 138, 0.5) 0%, rgba(254, 240, 138, 0.2) 50%, rgba(254, 240, 138, 0) 80%); clip-path:polygon(35% 100%, 65% 100%, 100% 0%, 0% 0%); pointer-events:none;"></div>
      <div style="position:absolute; inset:4px 8px; background:rgba(0,0,0,0.5); filter:blur(3.5px); border-radius:8px; transform:translateY(2px);"></div>
      <svg width="28" height="50" viewBox="0 0 28 50" fill="none" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.4)); position:relative; z-index:2;">
        <rect x="12" y="1" width="4" height="11" rx="2" fill="#0f172a" />
        <path d="M3 13C3 11.5 8 10.5 14 10.5C20 10.5 25 11.5 25 13" stroke="#e2e8f0" stroke-width="2.5" stroke-linecap="round" />
        <circle cx="2" cy="13" r="1.8" fill="#0f172a" />
        <circle cx="26" cy="13" r="1.8" fill="#0f172a" />
        <circle cx="14" cy="9.5" r="2.5" fill="#fef08a" />
        <path d="M10 14C10 12 12 11 14 11C16 11 18 12 18 14V20H10V14Z" fill="#0284c7" />
        <ellipse cx="14" cy="24" rx="6.5" ry="7" fill="#f59e0b" stroke="#d97706" stroke-width="1.2" />
        <path d="M9.5 22C10.5 20.5 12 20 14 20C16 20 17.5 20.5 18.5 22" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
        <ellipse cx="14" cy="27" rx="3.5" ry="2" fill="#d97706" />
        <path d="M10 32C10 30 11.5 29 14 29C16.5 29 18 30 18 32V38C18 39.5 16.5 40 14 40C11.5 40 10 39.5 10 38V32Z" fill="#1e293b" />
        <rect x="12" y="38" width="4" height="10" rx="2" fill="#0f172a" />
        <rect x="17.5" y="34" width="2" height="10" rx="1" fill="#94a3b8" />
        <circle cx="14" cy="48" r="1.8" fill="#ef4444" />
      </svg>
    </div>
  `;

  return L.divIcon({
    className: "uber-rapido-vehicle-marker",
    html: `
      <div style="position:relative; width:90px; height:90px; display:flex; flex-direction:column; align-items:center; justify-content:center; cursor:pointer; touch-action:manipulation;">
        <div style="transform: rotate(${roundedHeading}deg); transform-origin: center center; transition: transform 0.25s cubic-bezier(0.2, 0, 0, 1); ${isSelected ? "filter: drop-shadow(0 0 10px rgba(16,185,129,0.9));" : ""}">
          ${isBike ? bikeSvg : carSvg}
        </div>
        <div style="position:absolute; bottom:2px; left:50%; transform:translateX(-50%); background:#0f172a; color:#ffffff; padding:2px 8px; border-radius:9999px; font-size:9.5px; font-weight:800; border:1.5px solid ${isSelected ? "#10b981" : "#334155"}; box-shadow:0 4px 12px rgba(0,0,0,0.6); white-space:nowrap; display:flex; align-items:center; gap:4px; z-index:20; pointer-events:none;">
          <span style="width:6px; height:6px; border-radius:50%; background:#10b981; box-shadow:0 0 6px #10b981; animation:pulse 1.5s infinite;"></span>
          <span style="color:#ffffff;">${Number(driver.availableSeats) || 0} seat${(Number(driver.availableSeats) || 0) > 1 ? "s" : ""}</span>
          ${driver.etaMinutes !== undefined ? `<span style="color:#38bdf8;">• ~${Number(driver.etaMinutes) || 0}m</span>` : ""}
        </div>
      </div>
    `,
    iconSize: [90, 90],
    iconAnchor: [45, 45],
  });
}

function LiveDrivingCorridorVehicleMarker({
  driver,
  routeCoordinates,
  onSelect,
  isSelected,
  LInstance,
  Marker,
  Popup,
  popupVariant = "passenger",
}: {
  driver: AvailableDriverMarker;
  routeCoordinates?: [number, number][];
  onSelect?: (driver: AvailableDriverMarker) => void;
  isSelected: boolean;
  LInstance: any;
  Marker: any;
  Popup: any;
  popupVariant?: "passenger" | "admin";
}) {
  const isAdminPopup = popupVariant === "admin";
  const [currentCoords, setCurrentCoords] = useState<[number, number]>([driver.lat, driver.lng]);
  const [currentHeading, setCurrentHeading] = useState<number>(driver.heading || 0);
  const animFrameRef = useRef<number | null>(null);
  const progressRef = useRef<number>(0);
  const lastRealCoordsRef = useRef<[number, number]>([driver.lat, driver.lng]);

  useEffect(() => {
    if (
      driver.lat !== lastRealCoordsRef.current[0] ||
      driver.lng !== lastRealCoordsRef.current[1]
    ) {
      lastRealCoordsRef.current = [driver.lat, driver.lng];
      if (routeCoordinates && routeCoordinates.length > 2) {
        const snapped = snapPointToPolyline(driver.lat, driver.lng, routeCoordinates, 120);
        if (snapped.isSnapped) {
          const ratio = Math.max(
            0,
            Math.min(1, snapped.segmentIndex / (routeCoordinates.length - 1)),
          );
          progressRef.current = ratio;
        }
      }
    }
  }, [driver.lat, driver.lng, routeCoordinates]);

  // 60 FPS driving animation along the corridor route
  useEffect(() => {
    if (!routeCoordinates || routeCoordinates.length < 2) {
      setCurrentCoords([driver.lat, driver.lng]);
      setCurrentHeading(driver.heading || 0);
      return;
    }

    const snapped = snapPointToPolyline(driver.lat, driver.lng, routeCoordinates, 300);
    let startProgress = 0;
    if (snapped.isSnapped && snapped.segmentIndex >= 0) {
      startProgress = snapped.segmentIndex / (routeCoordinates.length - 1);
    }
    progressRef.current = Math.min(0.95, Math.max(0, startProgress));

    let totalDist = 0;
    const segDistances: number[] = [];
    for (let i = 0; i < routeCoordinates.length - 1; i++) {
      const d = haversineMeters(
        routeCoordinates[i][0],
        routeCoordinates[i][1],
        routeCoordinates[i + 1][0],
        routeCoordinates[i + 1][1],
      );
      segDistances.push(d);
      totalDist += d;
    }

    if (totalDist === 0) return;

    // Realistic vehicle speed: ~35 km/h = ~9.7 m/s
    const speedMps = driver.speed && driver.speed > 5 ? (driver.speed * 1000) / 3600 : 9.7;
    let lastTime = performance.now();

    const driveLoop = (time: number) => {
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      const distanceStep = speedMps * dt;
      const progressStep = distanceStep / totalDist;

      let nextProgress = progressRef.current + progressStep;
      if (nextProgress > 0.98) {
        nextProgress = 0.02; // Smooth loop
      }
      progressRef.current = nextProgress;

      const targetMeters = nextProgress * totalDist;
      let acc = 0;
      let targetLat = routeCoordinates[0][0];
      let targetLng = routeCoordinates[0][1];
      let targetBearing = 0;

      for (let i = 0; i < segDistances.length; i++) {
        if (acc + segDistances[i] >= targetMeters || i === segDistances.length - 1) {
          const segRatio = segDistances[i] === 0 ? 0 : (targetMeters - acc) / segDistances[i];
          const p1 = routeCoordinates[i];
          const p2 = routeCoordinates[i + 1];
          targetLat = p1[0] + (p2[0] - p1[0]) * segRatio;
          targetLng = p1[1] + (p2[1] - p1[1]) * segRatio;
          targetBearing = calculateBearing(p1[0], p1[1], p2[0], p2[1]);
          break;
        }
        acc += segDistances[i];
      }

      setCurrentCoords([targetLat, targetLng]);
      setCurrentHeading((prev) => calculateShortestAngle(prev, targetBearing));

      animFrameRef.current = requestAnimationFrame(driveLoop);
    };

    animFrameRef.current = requestAnimationFrame(driveLoop);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [routeCoordinates, driver.lat, driver.lng, driver.speed]);

  const icon = useMemo(() => {
    return createUberStyleVehicleIcon(LInstance, driver, currentHeading, isSelected);
  }, [LInstance, driver, currentHeading, isSelected]);

  return (
    <Marker
      position={currentCoords}
      icon={icon}
      eventHandlers={{
        click: () => onSelect?.(driver),
      }}
    >
      <Popup>
        <div style={{ minWidth: "170px", padding: "4px" }}>
          <div
            style={{
              fontWeight: 800,
              fontSize: "12.5px",
              color: "#0f172a",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span>{driver.driverName}</span>
            <span style={{ color: "#d97706", fontSize: "11px" }}>
              {isAdminPopup
                ? ""
                : driver.driverRating
                  ? `★ ${driver.driverRating.toFixed(1)}`
                  : "New driver"}
            </span>
          </div>
          <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
            {driver.vehicleModel || (driver.vehicleType === "bike" ? "Campus Bike" : "Campus Car")}
            {driver.vehicleColor ? ` · ${driver.vehicleColor}` : ""}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: "6px",
              fontSize: "11px",
              borderTop: "1px solid #e2e8f0",
              paddingTop: "5px",
            }}
          >
            <span style={{ color: "#059669", fontWeight: 700 }}>
              {driver.availableSeats} {driver.availableSeats === 1 ? "seat" : "seats"} left
            </span>
            <span style={{ color: "#0284c7", fontWeight: 700 }}>
              {driver.speed
                ? `${Math.round(driver.speed)} km/h`
                : isAdminPopup
                  ? ""
                  : "Cruising Live"}
            </span>
          </div>
          {isAdminPopup && driver.rideStatus && (
            <div style={{ fontSize: "10.5px", color: "#64748b", marginTop: "4px" }}>
              {driver.source?.address} → {driver.destination?.address}
            </div>
          )}
          {!isAdminPopup && driver.etaMinutes !== undefined && (
            <div
              style={{ fontSize: "10.5px", color: "#0284c7", fontWeight: 700, marginTop: "4px" }}
            >
              ETA: ~{driver.etaMinutes} min away from your pickup
            </div>
          )}
        </div>
      </Popup>
    </Marker>
  );
}

/**
 * Fits the view once for each ride and each new road route, and only until the person moves the map.
 * Not declared inside GeoMap: it would then start again, and reset the view, on every render.
 */
function BoundsController({
  useMap,
  mapRef,
  movedRef,
  tripKey,
  route,
  fit,
}: {
  useMap: () => LeafletMap;
  mapRef: { current: LeafletMap | null };
  movedRef: { current: boolean };
  /** Names the ride on the map; empty while there is nothing to fit. */
  tripKey: string;
  route?: [number, number][];
  fit: () => void;
}) {
  const map = useMap();
  const tripRef = useRef("");
  const fitRef = useRef(fit);

  useEffect(() => {
    mapRef.current = map;
    // Always the person's own move: see OWN_MOVE.
    const onPersonMove = () => {
      movedRef.current = true;
    };
    map.on("movestart", onPersonMove);
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);
    return () => {
      clearTimeout(timer);
      map.off("movestart", onPersonMove);
    };
  }, [map, mapRef, movedRef]);

  // `fit` is new with every position, which is no reason to fit again.
  useEffect(() => {
    fitRef.current = fit;
  }, [fit]);

  useEffect(() => {
    if (!tripKey) return;
    const anotherRide = tripRef.current !== tripKey;
    tripRef.current = tripKey;
    if (anotherRide || !movedRef.current) fitRef.current();
  }, [movedRef, tripKey, route]);

  return null;
}

export function GeoMap({
  source,
  destination,
  driverLocation,
  passengerLocations,
  availableDrivers,
  onSelectDriver,
  selectedDriverId,
  routeCoordinates,
  density,
  className = "h-64 w-full rounded-2xl",
  zoom = 13,
  showRecenterButton = true,
  driverPopupVariant = "passenger",
}: GeoMapProps) {
  const [mounted, setMounted] = useState(false);
  const [LInstance, setLInstance] = useState<any>(null);
  const [ReactLeaflet, setReactLeaflet] = useState<any>(null);
  const [error, setError] = useState("");
  const mapRef = useRef<any>(null);
  /** The person moved or zoomed the map after it was last fitted. */
  const movedRef = useRef(false);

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
    movedRef.current = false;
    try {
      map.invalidateSize(); // the route preview gets higher when its points are known
      if (routeCoordinates && routeCoordinates.length > 1) {
        map.fitBounds(routeCoordinates, { ...OWN_MOVE, padding: [36, 36], maxZoom: 16 });
      } else {
        const pts: [number, number][] = [];
        if (source) pts.push([source.lat, source.lng]);
        if (destination) pts.push([destination.lat, destination.lng]);
        if (driverLocation) pts.push([driverLocation.lat, driverLocation.lng]);
        if (passengerLocations && passengerLocations.length > 0) {
          passengerLocations.forEach((p) => pts.push([p.lat, p.lng]));
        }
        if (pts.length >= 2) {
          map.fitBounds(pts, { ...OWN_MOVE, padding: [36, 36], maxZoom: 16 });
        } else if (pts.length === 1) {
          map.setView(pts[0], 15, { ...OWN_MOVE });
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

  const hasPoints =
    source ||
    destination ||
    driverLocation ||
    passengerLocations?.length ||
    routeCoordinates?.length;
  const tripKey = hasPoints
    ? [source?.lat, source?.lng, destination?.lat, destination?.lng].join()
    : "";

  const pickupIcon = createPickupMarkerIcon(LInstance);
  const dropoffIcon = createDropoffMarkerIcon(LInstance);
  const driverIcon = createDriverMarkerIcon(LInstance);

  return (
    <div
      className={`${className} overflow-hidden border border-border/60 shadow-sm relative z-0 select-none`}
    >
      {error && (
        <p
          role="status"
          className="absolute left-2 right-2 top-2 z-[500] rounded-xl bg-background/95 backdrop-blur-md p-2 text-xs border border-border"
        >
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

        {/* Uber & Rapido Live Real-Car Driving Along the Corridor */}
        {availableDrivers?.map((driver) => (
          <LiveDrivingCorridorVehicleMarker
            key={driver.rideId}
            driver={driver}
            routeCoordinates={routeCoordinates}
            onSelect={onSelectDriver}
            isSelected={selectedDriverId === driver.rideId}
            LInstance={LInstance}
            Marker={Marker}
            Popup={Popup}
            popupVariant={driverPopupVariant}
          />
        ))}

        <BoundsController
          useMap={useMap}
          mapRef={mapRef}
          movedRef={movedRef}
          tripKey={tripKey}
          route={routeCoordinates}
          fit={fitBoundsToScene}
        />
      </MapContainer>
    </div>
  );
}
