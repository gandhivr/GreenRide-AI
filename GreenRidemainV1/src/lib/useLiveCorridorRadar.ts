import { useState, useEffect, useRef, useCallback } from "react";
import { apiRequest, API_BASE_URL } from "./ride-api";
import { io, Socket } from "socket.io-client";
import { currentToken, retryWhenRefused } from "./live/live-socket";
import type { AvailableDriverMarker } from "@/components/map/GeoMap";

export interface UseLiveCorridorRadarOptions {
  pickupLat?: string | number;
  pickupLng?: string | number;
  destLat?: string | number;
  destLng?: string | number;
  radiusMeters?: number;
  enabled?: boolean;
}

export function useLiveCorridorRadar({
  pickupLat,
  pickupLng,
  destLat,
  destLng,
  radiusMeters = 15000,
  enabled = true,
}: UseLiveCorridorRadarOptions = {}) {
  const [drivers, setDrivers] = useState<AvailableDriverMarker[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<AvailableDriverMarker | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const fetchLiveDrivers = useCallback(async () => {
    if (!enabled) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (pickupLat) params.append("pickupLat", String(pickupLat));
      if (pickupLng) params.append("pickupLng", String(pickupLng));
      if (destLat) params.append("destLat", String(destLat));
      if (destLng) params.append("destLng", String(destLng));
      if (radiusMeters) params.append("radius", String(radiusMeters));

      const queryStr = params.toString() ? `?${params.toString()}` : "";
      const res = await apiRequest<{ drivers: AvailableDriverMarker[]; total: number }>(
        `/rides/live-available${queryStr}`
      );

      if (res && Array.isArray(res.drivers)) {
        setDrivers(res.drivers);
      }
    } catch {
      // Non-blocking failover
    } finally {
      setLoading(false);
    }
  }, [pickupLat, pickupLng, destLat, destLng, radiusMeters, enabled]);

  // Initial and coordinate-dependent fetch
  useEffect(() => {
    fetchLiveDrivers();
  }, [fetchLiveDrivers]);

  // Real-time socket updates for moving drivers (Uber/Rapido style)
  useEffect(() => {
    if (!enabled) return;
    const token = localStorage.getItem("accessToken") || localStorage.getItem("token");
    if (!token) return;

    let socket: Socket | null = null;
    let stopRetry = () => {};
    try {
      const socketUrl = API_BASE_URL.replace(/\/api\/?$/, "");
      socket = io(socketUrl, {
        auth: currentToken,
        transports: ["websocket", "polling"],
      });
      stopRetry = retryWhenRefused(socket);
      socketRef.current = socket;

      socket.on("connect", () => {
        socket?.emit("join_corridor_radar");
      });

      socket.on("live_driver_moved", (data: any) => {
        if (!data || !data.rideId) return;

        setDrivers((prev) => {
          const idx = prev.findIndex((d) => d.rideId === data.rideId);
          if (idx >= 0) {
            // Update existing moving driver coordinates smoothly
            const updated = [...prev];
            updated[idx] = {
              ...updated[idx],
              lat: data.latitude ?? updated[idx].lat,
              lng: data.longitude ?? updated[idx].lng,
              heading: data.heading ?? updated[idx].heading,
              speed: data.speed ?? updated[idx].speed,
              availableSeats: data.availableSeats ?? updated[idx].availableSeats,
              pricePerSeat: data.pricePerSeat ?? updated[idx].pricePerSeat,
              isLiveGps: true,
            };
            return updated;
          } else {
            // New driver came online on corridor
            const newDriver: AvailableDriverMarker = {
              rideId: data.rideId,
              driverId: data.driverId || "",
              driverName: data.driverName || "Campus Driver",
              driverPhone: data.driverPhone,
              vehicleType: data.vehicleType || "car",
              vehicleModel: data.vehicleModel,
              lat: data.latitude,
              lng: data.longitude,
              heading: data.heading ?? 0,
              speed: data.speed ?? 0,
              availableSeats: data.availableSeats ?? 1,
              pricePerSeat: data.pricePerSeat,
              isLiveGps: true,
            };
            return [newDriver, ...prev];
          }
        });
      });
    } catch {
      // Non-blocking failover
    }

    return () => {
      stopRetry();
      if (socket) {
        socket.emit("leave_corridor_radar");
        socket.disconnect();
      }
    };
  }, [enabled]);

  return {
    drivers,
    loading,
    selectedDriver,
    setSelectedDriver,
    refreshDrivers: fetchLiveDrivers,
  };
}

